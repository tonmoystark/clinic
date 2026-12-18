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
import { idSchema, shiftBranchSchema } from "@/lib/validations";
import { createPatientNotification, deliverNotificationRealtime } from "@/lib/notifications";
import { createEmployeeNotification } from "@/lib/notifications";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN", "EMPLOYEE"]);
    if (!authResult.ok) return authResult.response;

    const { user, ipAddress } = authResult;
    const { id } = await params;
    const sourceTokenId = idSchema.parse(id);

    const body: unknown = await req.json();
    const input = shiftBranchSchema.parse(body);

    const requestedTargetDate = input.appointmentDate
      ? normalizeAppointmentDate(input.appointmentDate)
      : null;

    if (requestedTargetDate && isPastDhakaDate(requestedTargetDate)) {
      throw new ApiError(
        "BAD_REQUEST",
        "Cannot shift a token to a past date.",
        400,
      );
    }

    for (let attempt = 1; attempt <= MAX_TOKEN_RETRY_ATTEMPTS; attempt++) {
      try {
        const result = await prisma.$transaction(async (tx) => {
          const sourceToken = await tx.token.findUnique({
            where: { id: sourceTokenId },
            select: tokenDetailSelect,
          });

          if (!sourceToken) {
            throw new ApiError("NOT_FOUND", "Source token not found.", 404);
          }

          if (sourceToken.status !== "UPCOMING") {
            throw new ApiError(
              "CONFLICT",
              `Only UPCOMING tokens can be shifted to another branch (current status: ${sourceToken.status}).`,
              409,
            );
          }

          const fromDateStr = toAppointmentDateString(
            sourceToken.appointmentDate,
          );
          const targetDate = requestedTargetDate ?? sourceToken.appointmentDate;
          const toDateStr = toAppointmentDateString(targetDate);

          if (isPastDhakaDate(targetDate)) {
            throw new ApiError(
              "BAD_REQUEST",
              "Cannot shift a token to a past date.",
              400,
            );
          }

          if (
            sourceToken.branchId === input.targetBranchId &&
            fromDateStr === toDateStr
          ) {
            throw new ApiError(
              "BAD_REQUEST",
              "Token is already scheduled at this branch for the selected date.",
              400,
            );
          }

          const failedSourceToken = await tx.token.update({
            where: { id: sourceToken.id },
            data: { status: "FAILED" },
            select: tokenDetailSelect,
          });

          const issued = await issueTokenInTx(tx, {
            branchId: input.targetBranchId,
            patientId: sourceToken.patientId,
            appointmentDate: targetDate,
            source: sourceToken.source,
            chiefComplaint: sourceToken.chiefComplaint,
            createdById: user.id,
            excludeTokenId: sourceToken.id,
          });

          await logAudit(tx, {
            actorId: user.id,
            actorRole: user.role,
            action: "PATIENT_BRANCH_SHIFTED",
            entityType: "Token",
            entityId: issued.token.id,
            beforeState: {
              sourceTokenId: sourceToken.id,
              fromBranchId: sourceToken.branchId,
              oldTokenNumber: sourceToken.tokenNumber,
              oldDate: fromDateStr,
              oldStatus: sourceToken.status,
            },
            afterState: {
              newTokenId: issued.token.id,
              toBranchId: issued.token.branchId,
              newTokenNumber: issued.token.tokenNumber,
              newDate: toDateStr,
              scheduledTime: issued.token.scheduledTime,
              reason: input.reason ?? null,
            },
            ipAddress,
          });

          const notification = await createPatientNotification(tx, {
            patientId: sourceToken.patientId,
            type: "TOKEN_SHIFTED",
            title: "Token shifted",
            message: `Token #${sourceToken.tokenNumber} was shifted to a different branch and is now token #${issued.token.tokenNumber}.`,
            entityType: "Token",
            entityId: issued.token.id,
            payload: {
              sourceTokenId: sourceToken.id,
              newTokenId: issued.token.id,
              fromBranchId: sourceToken.branchId,
              toBranchId: issued.token.branchId,
              oldTokenNumber: sourceToken.tokenNumber,
              newTokenNumber: issued.token.tokenNumber,
              appointmentDate: toDateStr,
            },
            deduplicationKey: `TOKEN_SHIFTED:${sourceToken.id}:${issued.token.id}`,
          });

          const targetEmployees = await tx.employeeProfile.findMany({
            where: {
              branchId: issued.token.branchId,
              status: "ACTIVE",
            },
            select: {
              id: true,
              userId: true,
            },
          });

          const employeeNotifications = [];
          for (const employee of targetEmployees) {
            const employeeNotification = await createEmployeeNotification(tx, {
              employeeUserId: employee.userId,
              type: "TOKEN_SHIFTED_INTO_BRANCH",
              title: "Token shifted into your branch",
              message: `Token #${issued.token.tokenNumber} was shifted into ${issued.token.branchId}.`,
              entityType: "Token",
              entityId: issued.token.id,
              payload: {
                sourceTokenId: sourceToken.id,
                newTokenId: issued.token.id,
                fromBranchId: sourceToken.branchId,
                toBranchId: issued.token.branchId,
                newTokenNumber: issued.token.tokenNumber,
                appointmentDate: toDateStr,
              },
              deduplicationKey: `TOKEN_SHIFTED_INTO_BRANCH:${issued.token.id}`,
            });
            if (employeeNotification) {
              employeeNotifications.push(employeeNotification);
            }
          }

          return {
            previousToken: failedSourceToken,
            newToken: issued.token,
            notification,
            employeeNotifications,
            fromBranchId: sourceToken.branchId,
            toBranchId: issued.token.branchId,
            fromDateStr,
            toDateStr,
            dailyTokenLimit: issued.dailyTokenLimit,
            bookedCount: issued.bookedCount,
            remainingTokens: issued.remainingTokens,
          };
        });

        const shiftPayload = {
          tokenId: result.newToken.id,
          fromBranchId: result.fromBranchId,
          toBranchId: result.toBranchId,
          newTokenNumber: result.newToken.tokenNumber,
        };

        // Broadcast to both source and target branch/date channels in parallel.
        const broadcasts: Array<Promise<boolean>> = [
          broadcastBranchEvent(
            result.fromBranchId,
            result.fromDateStr,
            "token:shifted",
            shiftPayload,
          ),
        ];

        if (
          result.toBranchId !== result.fromBranchId ||
          result.toDateStr !== result.fromDateStr
        ) {
          broadcasts.push(
            broadcastBranchEvent(
              result.toBranchId,
              result.toDateStr,
              "token:shifted",
              shiftPayload,
            ),
          );
        }

        await Promise.all(broadcasts);
        after(async () => {
          await deliverNotificationRealtime(result.notification);
          await Promise.all(
            result.employeeNotifications.map((employeeNotification) =>
              deliverNotificationRealtime(employeeNotification),
            ),
          );
        });

        return apiSuccess(
          {
            previousToken: result.previousToken,
            newToken: result.newToken,
          },
          {
            meta: {
              fromBranchId: result.fromBranchId,
              toBranchId: result.toBranchId,
              fromDate: result.fromDateStr,
              toDate: result.toDateStr,
              dailyTokenLimit: result.dailyTokenLimit,
              bookedCount: result.bookedCount,
              remainingTokens: result.remainingTokens,
            },
          },
        );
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
      "Could not assign a new token number at the target branch due to high concurrency. Please retry.",
      409,
    );
  } catch (error) {
    return handleApiError(error);
  }
}
