import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth-guard";
import {
  ApiError,
  apiCreated,
  handleApiError,
} from "@/lib/api-response";
import { logAudit } from "@/lib/audit";
import {
  isPastDhakaDate,
  normalizeAppointmentDate,
} from "@/lib/date";
import { broadcastBranchEvent } from "@/lib/pusher-server";
import {
  MAX_TOKEN_RETRY_ATTEMPTS,
  isTokenNumberUniqueConflict,
  issueTokenInTx,
} from "@/lib/token-helpers";
import { createTokenSchema } from "@/lib/validations";
import type { BookingSource } from "@/lib/generated/prisma/client";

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

          return issued;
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
