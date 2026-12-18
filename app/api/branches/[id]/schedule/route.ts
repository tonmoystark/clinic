import { after, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth-guard";
import {
  ApiError,
  apiSuccess,
  handleApiError,
} from "@/lib/api-response";
import { logAudit } from "@/lib/audit";
import {
  getActiveChamberMinutes,
  parseTime24hToMinutes,
} from "@/lib/date";
import { idSchema, upsertScheduleSchema } from "@/lib/validations";
import { createEmployeeNotification, deliverNotificationRealtime } from "@/lib/notifications";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function countDaySlots(
  schedule: {
    startTime: string;
    endTime: string;
    lunchStartTime?: string | null;
    lunchEndTime?: string | null;
  },
  avgConsultMins: number,
): number {
  if (avgConsultMins <= 0) return 0;

  const startMins = parseTime24hToMinutes(schedule.startTime, "startTime");
  const endMins = parseTime24hToMinutes(schedule.endTime, "endTime");
  if (endMins <= startMins) return 0;

  const lunchStart = schedule.lunchStartTime?.trim();
  const lunchEnd = schedule.lunchEndTime?.trim();

  if (lunchStart && lunchEnd) {
    const lunchStartMins = parseTime24hToMinutes(lunchStart, "lunchStartTime");
    const lunchEndMins = parseTime24hToMinutes(lunchEnd, "lunchEndTime");
    if (lunchEndMins > lunchStartMins && lunchStartMins > startMins && lunchEndMins < endMins) {
      const preLunchSlots = Math.floor((lunchStartMins - startMins) / avgConsultMins);
      const postLunchSlots = Math.floor((endMins - lunchEndMins) / avgConsultMins);
      return preLunchSlots + postLunchSlots;
    }
  }

  return Math.floor((endMins - startMins) / avgConsultMins);
}

function summarizeSchedules(
  schedules: Array<{
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    lunchStartTime?: string | null;
    lunchEndTime?: string | null;
    isActive: boolean;
  }>,
  avgConsultMins: number,
  dailyTokenLimit: number,
) {
  let activeDaysCount = 0;
  let totalWeeklyMinutes = 0;
  let estimatedWeeklyCapacity = 0;

  for (const s of schedules) {
    if (!s.isActive) continue;
    activeDaysCount += 1;
    const durationMins = getActiveChamberMinutes(s);
    totalWeeklyMinutes += durationMins;
    const slotsByTime = countDaySlots(s, avgConsultMins);
    estimatedWeeklyCapacity += Math.min(slotsByTime, dailyTokenLimit);
  }

  return {
    totalDaysConfigured: schedules.length,
    activeDaysCount,
    inactiveDaysCount: schedules.length - activeDaysCount,
    totalWeeklyMinutes,
    estimatedWeeklyCapacity,
  };
}

export async function GET(req: NextRequest, { params }: RouteContext) {
  try {
    const authResult = await withAuth(req);
    if (!authResult.ok) return authResult.response;

    const { id } = await params;
    const branchId = idSchema.parse(id);
    const isAdmin = authResult.user.role === "DOCTOR_ADMIN";

    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      select: {
        id: true,
        name: true,
        isActive: true,
        avgConsultMins: true,
        dailyTokenLimit: true,
        schedules: {
          orderBy: { dayOfWeek: "asc" },
        },
      },
    });

    if (!branch || (!branch.isActive && !isAdmin)) {
      throw new ApiError("NOT_FOUND", "Branch not found.", 404);
    }

    const summary = summarizeSchedules(
      branch.schedules,
      branch.avgConsultMins,
      branch.dailyTokenLimit,
    );

    return apiSuccess(branch.schedules, {
      meta: {
        branchId: branch.id,
        branchName: branch.name,
        avgConsultMins: branch.avgConsultMins,
        dailyTokenLimit: branch.dailyTokenLimit,
        ...summary,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: NextRequest, { params }: RouteContext) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN"]);
    if (!authResult.ok) return authResult.response;

    const { id } = await params;
    const branchId = idSchema.parse(id);

    const body: unknown = await req.json();
    const { schedules } = upsertScheduleSchema.parse(body);

    const result = await prisma.$transaction(async (tx) => {
      const branch = await tx.branch.findUnique({
        where: { id: branchId },
        select: {
          id: true,
          name: true,
          avgConsultMins: true,
          dailyTokenLimit: true,
        },
      });

      if (!branch) {
        throw new ApiError("NOT_FOUND", "Branch not found.", 404);
      }

      const beforeSchedules = await tx.branchSchedule.findMany({
        where: { branchId },
        orderBy: { dayOfWeek: "asc" },
      });

      for (const item of schedules) {
        await tx.branchSchedule.upsert({
          where: {
            branchId_dayOfWeek: {
              branchId,
              dayOfWeek: item.dayOfWeek,
            },
          },
          create: {
            branchId,
            dayOfWeek: item.dayOfWeek,
            startTime: item.startTime,
            endTime: item.endTime,
            lunchStartTime: item.lunchStartTime ?? null,
            lunchEndTime: item.lunchEndTime ?? null,
            isActive: item.isActive,
          },
          update: {
            startTime: item.startTime,
            endTime: item.endTime,
            lunchStartTime: item.lunchStartTime ?? null,
            lunchEndTime: item.lunchEndTime ?? null,
            isActive: item.isActive,
          },
        });
      }

      const updatedSchedules = await tx.branchSchedule.findMany({
        where: { branchId },
        orderBy: { dayOfWeek: "asc" },
      });

      await logAudit(tx, {
        actorId: authResult.user.id,
        actorRole: authResult.user.role,
        action: "BRANCH_SCHEDULE_UPDATED",
        entityType: "BranchSchedule",
        entityId: branchId,
        beforeState: beforeSchedules,
        afterState: updatedSchedules,
        ipAddress: authResult.ipAddress,
      });

      const assignedEmployees = await tx.employeeProfile.findMany({
        where: {
          branchId,
          status: "ACTIVE",
        },
        select: {
          id: true,
          userId: true,
        },
      });

      const notifications = [];
      for (const employee of assignedEmployees) {
        const notification = await createEmployeeNotification(tx, {
          employeeUserId: employee.userId,
          type: "BRANCH_SCHEDULE_CHANGED",
          title: "Branch schedule changed",
          message: `The schedule for ${branch.name} was updated.`,
          entityType: "BranchSchedule",
          entityId: branchId,
          payload: {
            branchId,
            branchName: branch.name,
            schedules: updatedSchedules,
          },
          deduplicationKey: `BRANCH_SCHEDULE_CHANGED:${branchId}:${updatedSchedules.map((item) => `${item.dayOfWeek}:${item.startTime}-${item.endTime}`).join("|")}`,
        });
        if (notification) notifications.push(notification);
      }

      return { branch, updatedSchedules, notifications };
    });

    after(async () => {
      await Promise.all(
        result.notifications.map((notification) =>
          deliverNotificationRealtime(notification),
        ),
      );
    });

    const summary = summarizeSchedules(
      result.updatedSchedules,
      result.branch.avgConsultMins,
      result.branch.dailyTokenLimit,
    );

    return apiSuccess(result.updatedSchedules, {
      meta: {
        branchId: result.branch.id,
        branchName: result.branch.name,
        ...summary,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
