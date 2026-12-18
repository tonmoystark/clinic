import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth-guard";
import {
  ApiError,
  apiCreated,
  apiSuccess,
  handleApiError,
} from "@/lib/api-response";
import { logAudit } from "@/lib/audit";
import {
  getDhakaDayOfWeek,
  isPastDhakaDate,
  normalizeAppointmentDate,
  toAppointmentDateString,
} from "@/lib/date";
import { broadcastBranchEvent } from "@/lib/pusher-server";
import {
  MAX_TOKEN_RETRY_ATTEMPTS,
  isTokenNumberUniqueConflict,
  issueTokenInTx,
  tokenDetailSelect,
} from "@/lib/token-helpers";
import { createTokenSchema, tokenQuerySchema } from "@/lib/validations";
import { createDoctorNotifications, createPatientNotification, deliverNotificationRealtime } from "@/lib/notifications";
import { after } from "next/server";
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
        isActive: true,
        dailyTokenLimit: true,
        avgConsultMins: true,
        schedules: {
          where: { dayOfWeek },
          take: 1,
        },
      },
    });

    if (!branch) {
      throw new ApiError("NOT_FOUND", "Branch not found.", 404);
    }

    const baseWhere = {
      branchId: query.branchId,
      appointmentDate,
    };

    const [tokens, statusGroups, visitTypeGroups] = await Promise.all([
      prisma.token.findMany({
        where: {
          ...baseWhere,
          ...(query.status ? { status: query.status } : {}),
        },
        select: {
          ...tokenDetailSelect,
          prescription: {
            select: {
              id: true,
              prescriptionCode: true,
              isLocked: true,
            },
          },
        },
        orderBy: { tokenNumber: "asc" },
      }),
      prisma.token.groupBy({
        by: ["status"],
        where: baseWhere,
        _count: { _all: true },
      }),
      prisma.token.groupBy({
        by: ["visitType"],
        where: {
          ...baseWhere,
          status: { not: "FAILED" },
        },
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

    const visitCounts: Record<VisitType, number> = {
      NEW: 0,
      OLD: 0,
    };
    for (const row of visitTypeGroups) {
      visitCounts[row.visitType] = row._count._all;
    }

    const bookedCount =
      statusCounts.UPCOMING +
      statusCounts.IN_ROOM +
      statusCounts.CHECKED +
      statusCounts.ABSENT;
    const remainingTokens = Math.max(branch.dailyTokenLimit - bookedCount, 0);
    const inRoomToken = tokens.find((t) => t.status === "IN_ROOM") ?? null;

    const responseTokens =
      authResult.user.role === "EMPLOYEE"
        ? tokens.map((token) => ({
            ...token,
            chiefComplaint: null,
            patient: {
              ...token.patient,
              bloodGroup: null,
            },
            prescription: null,
          }))
        : tokens;

    return apiSuccess(responseTokens, {
      meta: {
        branchId: branch.id,
        branchName: branch.name,
        date: dateStr,
        dayOfWeek,
        scheduleForDate: branch.schedules[0] ?? null,
        dailyTokenLimit: branch.dailyTokenLimit,
        bookedCount,
        remainingTokens,
        currentlyServingTokenNumber: inRoomToken?.tokenNumber ?? null,
        counts: {
          upcoming: statusCounts.UPCOMING,
          inRoom: statusCounts.IN_ROOM,
          checked: statusCounts.CHECKED,
          absent: statusCounts.ABSENT,
          failed: statusCounts.FAILED,
          newCount: visitCounts.NEW,
          oldCount: visitCounts.OLD,
        },
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await withAuth(req);
    if (!authResult.ok) return authResult.response;

    const { user, ipAddress } = authResult;
    const body: unknown = await req.json();
    const input = createTokenSchema.parse(body);

    const appointmentDate = normalizeAppointmentDate(input.appointmentDate);
    if (isPastDhakaDate(appointmentDate)) {
      throw new ApiError(
        "BAD_REQUEST",
        "Cannot book a token for a past date.",
        400,
      );
    }

    let resolvedPatientId: string;
    let resolvedSource: BookingSource;

    if (user.role === "PATIENT") {
      if (!user.patientProfile) {
        throw new ApiError(
          "BAD_REQUEST",
          "Please complete your patient profile before booking a token.",
          400,
        );
      }

      if (input.patientId && input.patientId !== user.patientProfile.id) {
        throw new ApiError(
          "FORBIDDEN",
          "Patients can only book tokens for themselves.",
          403,
        );
      }

      resolvedPatientId = user.patientProfile.id;
      resolvedSource = "ONLINE";
    } else {
      if (!input.patientId) {
        throw new ApiError(
          "BAD_REQUEST",
          "patientId is required when issuing a token as staff.",
          400,
        );
      }

      resolvedPatientId = input.patientId;
      resolvedSource = input.source ?? "WALK_IN";
    }

    for (let attempt = 1; attempt <= MAX_TOKEN_RETRY_ATTEMPTS; attempt++) {
      try {
        const result = await prisma.$transaction(async (tx) => {
          const issued = await issueTokenInTx(tx, {
            branchId: input.branchId,
            patientId: resolvedPatientId,
            appointmentDate,
            source: resolvedSource,
            chiefComplaint: input.chiefComplaint ?? null,
            createdById: user.id,
          });

          await logAudit(tx, {
            actorId: user.id,
            actorRole: user.role,
            action: "TOKEN_CREATED",
            entityType: "Token",
            entityId: issued.token.id,
            afterState: {
              id: issued.token.id,
              tokenNumber: issued.token.tokenNumber,
              branchId: issued.token.branchId,
              patientId: issued.token.patientId,
              appointmentDate: issued.dateStr,
              scheduledTime: issued.token.scheduledTime,
              status: issued.token.status,
              visitType: issued.token.visitType,
              source: issued.token.source,
            },
            ipAddress,
          });

          const notification = await createPatientNotification(tx, {
            patientId: resolvedPatientId,
            type: "TOKEN_BOOKED",
            title: "Token booked",
            message: `Token #${issued.token.tokenNumber} was booked for ${issued.dateStr} at ${issued.token.branchId}.`,
            entityType: "Token",
            entityId: issued.token.id,
            payload: {
              tokenId: issued.token.id,
              tokenNumber: issued.token.tokenNumber,
              branchId: issued.token.branchId,
              appointmentDate: issued.dateStr,
              scheduledTime: issued.token.scheduledTime,
            },
            deduplicationKey: `TOKEN_BOOKED:${issued.token.id}`,
          });

          const capacityNotifications =
            issued.remainingTokens === 0
              ? await createDoctorNotifications(tx, {
                  type: "DAILY_CAPACITY_REACHED",
                  title: "Daily token capacity reached",
                  message: `The daily token capacity has been reached for ${issued.dateStr}.`,
                  entityType: "Branch",
                  entityId: issued.token.branchId,
                  payload: {
                    branchId: issued.token.branchId,
                    appointmentDate: issued.dateStr,
                    dailyTokenLimit: issued.dailyTokenLimit,
                    bookedCount: issued.bookedCount,
                  },
                  deduplicationKey: `DAILY_CAPACITY_REACHED:${issued.token.branchId}:${issued.dateStr}`,
                })
              : [];

          return { ...issued, notification, capacityNotifications };
        });

        await broadcastBranchEvent(
          result.token.branchId,
          result.dateStr,
          "token:created",
          {
            tokenId: result.token.id,
            tokenNumber: result.token.tokenNumber,
            status: result.token.status,
            visitType: result.token.visitType,
          },
        );
        after(async () => {
          await deliverNotificationRealtime(result.notification);
          await Promise.all(
            result.capacityNotifications.map((notification) =>
              deliverNotificationRealtime(notification),
            ),
          );
        });

        return apiCreated(result.token, {
          date: result.dateStr,
          dailyTokenLimit: result.dailyTokenLimit,
          bookedCount: result.bookedCount,
          remainingTokens: result.remainingTokens,
        });
      } catch (error) {
        if (
          isTokenNumberUniqueConflict(error) &&
          attempt < MAX_TOKEN_RETRY_ATTEMPTS
        ) {
          continue;
        }
        throw error;
      }
    }

    throw new ApiError(
      "CONFLICT",
      "Could not assign a token number due to high concurrency. Please retry.",
      409,
    );
  } catch (error) {
    return handleApiError(error);
  }
}
