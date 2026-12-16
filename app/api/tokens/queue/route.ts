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
import { tokenQuerySchema } from "@/lib/validations";
import type { TokenStatus } from "@/lib/generated/prisma/client";

/**
 * Privacy-masked live waiting room queue (FR-4.3).
 * Never exposes patient PII (fullName, phone, chiefComplaint, patientCode, etc.).
 */
export async function GET(req: NextRequest) {
  try {
    const authResult = await withAuth(req);
    if (!authResult.ok) return authResult.response;

    const { user } = authResult;
    const isAdmin = user.role === "DOCTOR_ADMIN";

    const sp = req.nextUrl.searchParams;
    const query = tokenQuerySchema.parse({
      branchId: sp.get("branchId") ?? undefined,
      date: sp.get("date") ?? undefined,
      status: sp.get("status") ?? undefined,
    });

    const appointmentDate = normalizeAppointmentDate(query.date);
    const dateStr = toAppointmentDateString(appointmentDate);
    const dayOfWeek = getDhakaDayOfWeek(appointmentDate);

    const branch = await prisma.branch.findUnique({
      where: { id: query.branchId },
      select: {
        id: true,
        name: true,
        city: true,
        address: true,
        isActive: true,
        dailyTokenLimit: true,
        avgConsultMins: true,
        schedules: {
          where: { dayOfWeek },
          take: 1,
          select: {
            dayOfWeek: true,
            startTime: true,
            endTime: true,
            lunchStartTime: true,
            lunchEndTime: true,
            isActive: true,
          },
        },
      },
    });

    if (!branch || (!branch.isActive && !isAdmin)) {
      throw new ApiError("NOT_FOUND", "Branch not found.", 404);
    }

    const baseWhere = {
      branchId: query.branchId,
      appointmentDate,
    };

    const [rawTokens, statusGroups] = await Promise.all([
      prisma.token.findMany({
        where: {
          ...baseWhere,
          ...(query.status ? { status: query.status } : {}),
        },
        select: {
          id: true,
          tokenNumber: true,
          status: true,
          scheduledTime: true,
          patientId: true, // Used internally to compute isMine; stripped before response
        },
        orderBy: { tokenNumber: "asc" },
      }),
      prisma.token.groupBy({
        by: ["status"],
        where: baseWhere,
        _count: { _all: true },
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

    const bookedCount =
      statusCounts.UPCOMING +
      statusCounts.IN_ROOM +
      statusCounts.CHECKED +
      statusCounts.ABSENT;
    const remainingTokensCount = Math.max(
      branch.dailyTokenLimit - bookedCount,
      0,
    );

    const myPatientId = user.patientProfile?.id ?? null;

    // Strip patientId completely so zero PII or foreign IDs leave the server.
    const maskedQueue = rawTokens.map((token) => ({
      id: token.id,
      tokenNumber: token.tokenNumber,
      status: token.status,
      scheduledTime: token.scheduledTime,
      ...(myPatientId ? { isMine: token.patientId === myPatientId } : {}),
    }));

    const currentlyServing =
      rawTokens.find((t) => t.status === "IN_ROOM")?.tokenNumber ?? null;

    let myTokenSummary: {
      id: string;
      tokenNumber: number;
      status: TokenStatus;
      scheduledTime: string | null;
      tokensAheadOfMe: number;
    } | null = null;

    if (myPatientId) {
      const myToken =
        rawTokens.find(
          (t) =>
            t.patientId === myPatientId &&
            (t.status === "UPCOMING" || t.status === "IN_ROOM"),
        ) ??
        rawTokens.find((t) => t.patientId === myPatientId) ??
        null;

      if (myToken) {
        const tokensAheadOfMe =
          myToken.status === "UPCOMING"
            ? rawTokens.filter(
                (t) =>
                  (t.status === "UPCOMING" || t.status === "IN_ROOM") &&
                  t.tokenNumber < myToken.tokenNumber,
              ).length
            : 0;

        myTokenSummary = {
          id: myToken.id,
          tokenNumber: myToken.tokenNumber,
          status: myToken.status,
          scheduledTime: myToken.scheduledTime,
          tokensAheadOfMe,
        };
      }
    }

    const scheduleForDate = branch.schedules[0] ?? null;

    return apiSuccess(maskedQueue, {
      meta: {
        date: dateStr,
        dayOfWeek,
        branch: {
          id: branch.id,
          name: branch.name,
          city: branch.city,
          address: branch.address,
          dailyTokenLimit: branch.dailyTokenLimit,
          avgConsultMins: branch.avgConsultMins,
        },
        scheduleForDate,
        isOpenOnDate: Boolean(branch.isActive && scheduleForDate?.isActive),
        currentlyServingTokenNumber: currentlyServing,
        bookedCount,
        remainingTokensCount,
        upcomingCount: statusCounts.UPCOMING,
        checkedCount: statusCounts.CHECKED,
        myToken: myTokenSummary,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
