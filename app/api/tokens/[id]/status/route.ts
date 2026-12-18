import { after, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth-guard";
import {
  ApiError,
  apiSuccess,
  handleApiError,
} from "@/lib/api-response";
import { logAudit } from "@/lib/audit";
import { toAppointmentDateString } from "@/lib/date";
import { broadcastBranchEvent } from "@/lib/pusher-server";
import { tokenDetailSelect } from "@/lib/token-helpers";
import { idSchema, updateTokenStatusSchema } from "@/lib/validations";
import { createPatientNotification, deliverNotificationRealtime } from "@/lib/notifications";
import { createDoctorNotifications } from "@/lib/notifications";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN", "EMPLOYEE"]);
    if (!authResult.ok) return authResult.response;

    const { id } = await params;
    const tokenId = idSchema.parse(id);

    const body: unknown = await req.json();
    const input = updateTokenStatusSchema.parse(body);

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.token.findUnique({
        where: { id: tokenId },
        select: {
          ...tokenDetailSelect,
          prescription: {
            select: { id: true },
          },
        },
      });

      if (!existing) {
        throw new ApiError("NOT_FOUND", "Token not found.", 404);
      }

      const dateStr = toAppointmentDateString(existing.appointmentDate);

      if (existing.status === input.status) {
        return {
          token: existing,
          previousStatus: existing.status,
          dateStr,
          changed: false,
          notifications: [],
        };
      }

      if (
        existing.prescription &&
        (input.status === "FAILED" || input.status === "ABSENT")
      ) {
        throw new ApiError(
          "CONFLICT",
          "Cannot mark a token with an issued prescription as FAILED or ABSENT.",
          409,
        );
      }

      if (input.status === "IN_ROOM") {
        const currentInRoom = await tx.token.findFirst({
          where: {
            branchId: existing.branchId,
            appointmentDate: existing.appointmentDate,
            status: "IN_ROOM",
            id: { not: existing.id },
          },
          select: { id: true, tokenNumber: true },
        });

        if (currentInRoom) {
          throw new ApiError(
            "CONFLICT",
            `Token #${currentInRoom.tokenNumber} is currently in room. Please mark it CHECKED or ABSENT first.`,
            409,
          );
        }
      }

      const now = new Date();
      let checkedInAt = existing.checkedInAt;
      let completedAt = existing.completedAt;

      if (input.status === "IN_ROOM") {
        checkedInAt = existing.checkedInAt ?? now;
        completedAt = null;
      } else if (input.status === "CHECKED") {
        checkedInAt = existing.checkedInAt ?? now;
        completedAt = now;
      } else if (input.status === "UPCOMING") {
        completedAt = null;
      }

      const [updatedScalars] = await Promise.all([
        tx.token.update({
          where: { id: tokenId },
          data: {
            status: input.status,
            checkedInAt,
            completedAt,
          },
          select: {
            status: true,
            checkedInAt: true,
            completedAt: true,
            updatedAt: true,
          },
        }),
        logAudit(tx, {
          actorId: authResult.user.id,
          actorRole: authResult.user.role,
          action: "TOKEN_STATUS_CHANGED",
          entityType: "Token",
          entityId: existing.id,
          beforeState: {
            status: existing.status,
            checkedInAt: existing.checkedInAt,
            completedAt: existing.completedAt,
          },
          afterState: {
            status: input.status,
            checkedInAt,
            completedAt,
            reason: input.reason ?? null,
          },
          ipAddress: authResult.ipAddress,
        }),
      ]);

      const { prescription: _unusedPrescription, ...existingToken } = existing;
      void _unusedPrescription;

      const updated = {
        ...existingToken,
        status: updatedScalars.status,
        checkedInAt: updatedScalars.checkedInAt,
        completedAt: updatedScalars.completedAt,
        updatedAt: updatedScalars.updatedAt,
      };

      const notifications = [];

      if (
        input.status === "IN_ROOM" ||
        input.status === "CHECKED" ||
        input.status === "ABSENT" ||
        input.status === "FAILED"
      ) {
        const type =
          input.status === "IN_ROOM"
            ? ("TOKEN_IN_ROOM" as const)
            : input.status === "CHECKED"
              ? ("TOKEN_CHECKED" as const)
              : input.status === "ABSENT"
                ? ("TOKEN_ABSENT" as const)
                : ("TOKEN_FAILED" as const);

        const title =
          input.status === "IN_ROOM"
            ? "You are now in room"
            : input.status === "CHECKED"
              ? "Consultation completed"
              : `Token marked ${input.status}`;

        const statusNotification = await createPatientNotification(tx, {
          patientId: existing.patientId,
          type,
          title,
          message:
            input.status === "IN_ROOM"
              ? `Token #${existing.tokenNumber} is now IN_ROOM.`
              : input.status === "CHECKED"
                ? `Token #${existing.tokenNumber} has been CHECKED.`
                : `Token #${existing.tokenNumber} was marked ${input.status}.`,
          entityType: "Token",
          entityId: existing.id,
          payload: {
            tokenId: existing.id,
            tokenNumber: existing.tokenNumber,
            status: input.status,
          },
          deduplicationKey: `${type}:${existing.id}:${dateStr}`,
        });

        if (statusNotification) notifications.push(statusNotification);
      }

      if (input.status === "IN_ROOM" || input.status === "CHECKED") {
        const upcomingAhead = await tx.token.findMany({
          where: {
            branchId: existing.branchId,
            appointmentDate: existing.appointmentDate,
            status: "UPCOMING",
            tokenNumber: { gt: existing.tokenNumber },
          },
          orderBy: { tokenNumber: "asc" },
          take: 3,
          select: {
            id: true,
            patientId: true,
            tokenNumber: true,
          },
        });

        const target = upcomingAhead[2];
        if (target) {
          const proximityNotification = await createPatientNotification(tx, {
            patientId: target.patientId,
            type: "TOKEN_THREE_AHEAD",
            title: "You are three tokens ahead",
            message: `Token #${target.tokenNumber} is now three active tokens ahead of the current queue position.`,
            entityType: "Token",
            entityId: target.id,
            payload: {
              tokenId: target.id,
              tokenNumber: target.tokenNumber,
              branchId: existing.branchId,
              appointmentDate: dateStr,
              triggeredByTokenId: existing.id,
            },
            deduplicationKey: `TOKEN_THREE_AHEAD:${target.id}:${dateStr}`,
          });

          if (proximityNotification) notifications.push(proximityNotification);
        }
      }

      if (input.status === "ABSENT" || input.status === "FAILED") {
        const adminNotifications = await createDoctorNotifications(tx, {
          type: input.status === "ABSENT" ? "TOKEN_ABSENT" : "TOKEN_FAILED",
          title: `Token marked ${input.status}`,
          message: `Token #${existing.tokenNumber} was marked ${input.status}.`,
          entityType: "Token",
          entityId: existing.id,
          payload: {
            tokenId: existing.id,
            tokenNumber: existing.tokenNumber,
            patientId: existing.patientId,
            status: input.status,
            branchId: existing.branchId,
            appointmentDate: dateStr,
          },
          deduplicationKey: `TOKEN_${input.status}:${existing.id}:${dateStr}`,
        });
        notifications.push(...adminNotifications);
      }

      return {
        token: updated,
        previousStatus: existing.status,
        dateStr,
        changed: true,
        notifications,
      };
    });

    if (result.changed) {
      after(async () => {
        await broadcastBranchEvent(
          result.token.branchId,
          result.dateStr,
          "token:updated",
          {
            tokenId: result.token.id,
            tokenNumber: result.token.tokenNumber,
            previousStatus: result.previousStatus,
            newStatus: result.token.status,
          },
        );

        await Promise.all(
          result.notifications.map((notification) =>
            deliverNotificationRealtime(notification),
          ),
        );
      });
    }

    return apiSuccess(result.token, {
      meta: {
        changed: result.changed,
        previousStatus: result.previousStatus,
        newStatus: result.token.status,
        date: result.dateStr,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
