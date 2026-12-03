import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth-guard";
import {
  ApiError,
  apiSuccess,
  handleApiError,
} from "@/lib/api-response";
import { logAudit } from "@/lib/audit";
import { idSchema, upsertScheduleSchema } from "@/lib/validations";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function summarizeSchedules(
  schedules: Array<{
    dayOfWeek: number;
    startTime: string;
    endTime: string;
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
    const durationMins = Math.max(
      timeToMinutes(s.endTime) - timeToMinutes(s.startTime),
      0,
    );
    totalWeeklyMinutes += durationMins;
    const slotsByTime =
      avgConsultMins > 0 ? Math.floor(durationMins / avgConsultMins) : 0;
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
            isActive: item.isActive,
          },
          update: {
            startTime: item.startTime,
            endTime: item.endTime,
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

      return { branch, updatedSchedules };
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
