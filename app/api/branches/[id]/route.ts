import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth-guard";
import {
  ApiError,
  apiSuccess,
  handleApiError,
} from "@/lib/api-response";
import { logAudit } from "@/lib/audit";
import {
  getDhakaDayOfWeek,
  normalizeAppointmentDate,
  toAppointmentDateString,
} from "@/lib/date";
import {
  dateStringSchema,
  idSchema,
  updateBranchSchema,
} from "@/lib/validations";
import type {
  EmployeeStatus,
  TokenStatus,
} from "@/lib/generated/prisma/client";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(req: NextRequest, { params }: RouteContext) {
  try {
    const authResult = await withAuth(req);
    if (!authResult.ok) return authResult.response;

    const { id } = await params;
    const branchId = idSchema.parse(id);

    const isAdmin = authResult.user.role === "DOCTOR_ADMIN";
    const isStaff = isAdmin || authResult.user.role === "EMPLOYEE";

    const dateParam = req.nextUrl.searchParams.get("date");
    const parsedDateStr = dateParam ? dateStringSchema.parse(dateParam) : undefined;
    const appointmentDate = normalizeAppointmentDate(parsedDateStr);
    const dateStr = toAppointmentDateString(appointmentDate);
    const dayOfWeek = getDhakaDayOfWeek(appointmentDate);

    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      include: {
        schedules: {
          orderBy: { dayOfWeek: "asc" },
        },
      },
    });

    if (!branch || (!branch.isActive && !isAdmin)) {
      throw new ApiError("NOT_FOUND", "Branch not found.", 404);
    }

    const [
      tokenStatusGroups,
      tokenDailyAgg,
      employeeStatusGroups,
      lifetimeTokenCount,
      lifetimePrescriptionCount,
    ] = await Promise.all([
      prisma.token.groupBy({
        by: ["status"],
        where: { branchId, appointmentDate },
        _count: { _all: true },
      }),
      prisma.token.aggregate({
        where: { branchId, appointmentDate },
        _max: { tokenNumber: true },
        _count: { _all: true },
      }),
      isStaff
        ? prisma.employeeProfile.groupBy({
            by: ["status"],
            where: { branchId },
            _count: { _all: true },
          })
        : Promise.resolve([]),
      isStaff
        ? prisma.token.count({ where: { branchId } })
        : Promise.resolve(0),
      isStaff
        ? prisma.prescription.count({ where: { branchId } })
        : Promise.resolve(0),
    ]);

    const tokenCounts: Record<TokenStatus, number> = {
      UPCOMING: 0,
      IN_ROOM: 0,
      CHECKED: 0,
      ABSENT: 0,
      FAILED: 0,
    };
    for (const row of tokenStatusGroups) {
      tokenCounts[row.status] = row._count._all;
    }

    const bookedCount =
      tokenCounts.UPCOMING +
      tokenCounts.IN_ROOM +
      tokenCounts.CHECKED +
      tokenCounts.ABSENT;
    const remainingTokens = Math.max(branch.dailyTokenLimit - bookedCount, 0);

    const scheduleForDate =
      branch.schedules.find((s) => s.dayOfWeek === dayOfWeek) ?? null;
    const isOpenOnDate = Boolean(branch.isActive && scheduleForDate?.isActive);

    const base = {
      ...branch,
      scheduleForDate,
      isOpenOnDate,
      dailyStats: {
        date: dateStr,
        dailyTokenLimit: branch.dailyTokenLimit,
        bookedCount,
        remainingTokens,
        lastIssuedTokenNumber: tokenDailyAgg._max.tokenNumber ?? 0,
        totalIssuedForDate: tokenDailyAgg._count._all,
        upcomingCount: tokenCounts.UPCOMING,
        inRoomCount: tokenCounts.IN_ROOM,
        checkedCount: tokenCounts.CHECKED,
        absentCount: tokenCounts.ABSENT,
        failedCount: tokenCounts.FAILED,
      },
    };

    if (!isStaff) {
      return apiSuccess(base);
    }

    const empCounts: Record<EmployeeStatus, number> = {
      PENDING: 0,
      ACTIVE: 0,
      SUSPENDED: 0,
    };
    for (const row of employeeStatusGroups) {
      empCounts[row.status] = row._count._all;
    }

    return apiSuccess({
      ...base,
      employeeStats: {
        active: empCounts.ACTIVE,
        pending: empCounts.PENDING,
        suspended: empCounts.SUSPENDED,
        total: empCounts.ACTIVE + empCounts.PENDING + empCounts.SUSPENDED,
      },
      lifetimeStats: {
        totalTokens: lifetimeTokenCount,
        totalPrescriptions: lifetimePrescriptionCount,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN"]);
    if (!authResult.ok) return authResult.response;

    const { id } = await params;
    const branchId = idSchema.parse(id);

    const body: unknown = await req.json();
    const input = updateBranchSchema.parse(body);

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.branch.findUnique({
        where: { id: branchId },
      });

      if (!existing) {
        throw new ApiError("NOT_FOUND", "Branch not found.", 404);
      }

      const branch = await tx.branch.update({
        where: { id: branchId },
        data: input,
        include: {
          schedules: {
            orderBy: { dayOfWeek: "asc" },
          },
        },
      });

      await logAudit(tx, {
        actorId: authResult.user.id,
        actorRole: authResult.user.role,
        action: "BRANCH_UPDATED",
        entityType: "Branch",
        entityId: branch.id,
        beforeState: existing,
        afterState: branch,
        ipAddress: authResult.ipAddress,
      });

      return branch;
    });

    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
