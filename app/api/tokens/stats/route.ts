import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth-guard";
import {
  ApiError,
  apiSuccess,
  handleApiError,
} from "@/lib/api-response";
import {
  getDhakaDayOfWeek,
  normalizeAppointmentDate,
  toAppointmentDateString,
} from "@/lib/date";
import { tokenStatsQuerySchema } from "@/lib/validations";
import type {
  BookingSource,
  TokenStatus,
  VisitType,
} from "@/lib/generated/prisma/client";

export async function GET(req: NextRequest) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN", "EMPLOYEE"]);
    if (!authResult.ok) return authResult.response;

    const sp = req.nextUrl.searchParams;
    const query = tokenStatsQuerySchema.parse({
      branchId: sp.get("branchId") ?? undefined,
      date: sp.get("date") ?? undefined,
    });

    const appointmentDate = normalizeAppointmentDate(query.date);
    const dateStr = toAppointmentDateString(appointmentDate);
    const dayOfWeek = getDhakaDayOfWeek(appointmentDate);

    let dailyTokenLimit = 0;
    let branchInfo: { id: string; name: string; city: string } | null = null;

    if (query.branchId) {
      const branch = await prisma.branch.findUnique({
        where: { id: query.branchId },
        select: {
          id: true,
          name: true,
          city: true,
          dailyTokenLimit: true,
        },
      });

      if (!branch) {
        throw new ApiError("NOT_FOUND", "Branch not found.", 404);
      }

      dailyTokenLimit = branch.dailyTokenLimit;
      branchInfo = { id: branch.id, name: branch.name, city: branch.city };
    } else {
      const branchAgg = await prisma.branch.aggregate({
        where: { isActive: true },
        _sum: { dailyTokenLimit: true },
      });
      dailyTokenLimit = branchAgg._sum.dailyTokenLimit ?? 0;
    }

    const baseWhere = {
      appointmentDate,
      ...(query.branchId ? { branchId: query.branchId } : {}),
    };

    const activeWhere = {
      ...baseWhere,
      status: { not: "FAILED" as const },
    };

    const [
      statusGroups,
      visitTypeGroups,
      sourceGroups,
      tokenNumberAgg,
      prescriptionsIssued,
      inRoomToken,
      pendingEditRequestCount,
      pendingEmployeeCount,
      checkedWithoutPrescriptionCount,
    ] = await Promise.all([
      prisma.token.groupBy({
        by: ["status"],
        where: baseWhere,
        _count: { _all: true },
      }),
      prisma.token.groupBy({
        by: ["visitType"],
        where: activeWhere,
        _count: { _all: true },
      }),
      prisma.token.groupBy({
        by: ["source"],
        where: activeWhere,
        _count: { _all: true },
      }),
      prisma.token.aggregate({
        where: baseWhere,
        _max: { tokenNumber: true },
        _count: { _all: true },
      }),
      prisma.prescription.count({
        where: {
          token: baseWhere,
        },
      }),
      query.branchId
        ? prisma.token.findFirst({
            where: {
              branchId: query.branchId,
              appointmentDate,
              status: "IN_ROOM",
            },
            select: { tokenNumber: true },
          })
        : Promise.resolve(null),
      prisma.patientEditRequest.count({
        where: { status: "PENDING" },
      }),
      prisma.employeeProfile.count({
        where: {
          status: "PENDING",
          ...(query.branchId ? { branchId: query.branchId } : {}),
        },
      }),
      prisma.token.count({
        where: {
          ...baseWhere,
          status: "CHECKED",
          prescription: null,
        },
      }),
    ]);

    const statusCounts: Record<TokenStatus, number> = {
      UPCOMING: 0,
      IN_ROOM: 0,
      CHECKED: 0,
      ABSENT: 0,
      FAILED: 0,
    };
    for (const row of statusGroups) {
      statusCounts[row.status] = row._count._all;
    }

    const visitCounts: Record<VisitType, number> = {
      NEW: 0,
      OLD: 0,
    };
    for (const row of visitTypeGroups) {
      visitCounts[row.visitType] = row._count._all;
    }

    const sourceCounts: Record<BookingSource, number> = {
      ONLINE: 0,
      WALK_IN: 0,
    };
    for (const row of sourceGroups) {
      sourceCounts[row.source] = row._count._all;
    }

    const booked =
      statusCounts.UPCOMING +
      statusCounts.IN_ROOM +
      statusCounts.CHECKED +
      statusCounts.ABSENT;
    const remaining = Math.max(dailyTokenLimit - booked, 0);
    const utilizationPercent =
      dailyTokenLimit > 0
        ? Math.min(Math.round((booked / dailyTokenLimit) * 100), 100)
        : 0;

    return apiSuccess({
      date: dateStr,
      dayOfWeek,
      branch: branchInfo,
      dailyTokenLimit,
      total: tokenNumberAgg._count._all,
      booked,
      remaining,
      utilizationPercent,
      lastIssuedTokenNumber: tokenNumberAgg._max.tokenNumber ?? 0,
      currentlyServingTokenNumber: inRoomToken?.tokenNumber ?? null,
      upcoming: statusCounts.UPCOMING,
      inRoom: statusCounts.IN_ROOM,
      checked: statusCounts.CHECKED,
      absent: statusCounts.ABSENT,
      failed: statusCounts.FAILED,
      newCount: visitCounts.NEW,
      oldCount: visitCounts.OLD,
      onlineCount: sourceCounts.ONLINE,
      walkInCount: sourceCounts.WALK_IN,
      prescriptionsIssued,
      pendingEditRequestCount,
      pendingEmployeeCount,
      checkedWithoutPrescriptionCount,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
