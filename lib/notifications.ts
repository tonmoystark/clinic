import { Prisma, type NotificationType } from "@/lib/generated/prisma/client";
import { broadcastNotificationEvent } from "@/lib/pusher-server";

interface PatientNotificationParams {
  patientId: string;
  type: NotificationType;
  title: string;
  message: string;
  entityType?: string;
  entityId?: string;
  payload?: Record<string, unknown>;
  deduplicationKey?: string;
}

interface EmployeeNotificationParams {
  employeeUserId: string;
  type: NotificationType;
  title: string;
  message: string;
  entityType?: string;
  entityId?: string;
  payload?: Record<string, unknown>;
  deduplicationKey?: string;
}

export async function createPatientNotification(
  tx: Prisma.TransactionClient,
  params: PatientNotificationParams,
) {
  const patient = await tx.patientProfile.findUnique({
    where: { id: params.patientId },
    select: {
      userId: true,
    },
  });

  if (!patient?.userId) return null;

  try {
    return await tx.notification.create({
      data: {
        recipientUserId: patient.userId,
        recipientRole: "PATIENT",
        type: params.type,
        title: params.title,
        message: params.message,
        entityType: params.entityType ?? null,
        entityId: params.entityId ?? null,
        payload:
          params.payload === undefined
            ? undefined
            : (params.payload as Prisma.InputJsonValue),
        deduplicationKey: params.deduplicationKey ?? null,
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return null;
    }
    throw error;
  }
}

export async function createEmployeeNotification(
  tx: Prisma.TransactionClient,
  params: EmployeeNotificationParams,
) {
  try {
    return await tx.notification.create({
      data: {
        recipientUserId: params.employeeUserId,
        recipientRole: "EMPLOYEE",
        type: params.type,
        title: params.title,
        message: params.message,
        entityType: params.entityType ?? null,
        entityId: params.entityId ?? null,
        payload:
          params.payload === undefined
            ? undefined
            : (params.payload as Prisma.InputJsonValue),
        deduplicationKey: params.deduplicationKey ?? null,
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return null;
    }
    throw error;
  }
}

export async function deliverNotificationRealtime(
  notification: {
    id: string;
    recipientUserId: string;
    type: NotificationType;
    title: string;
    message: string;
    entityType: string | null;
    entityId: string | null;
    payload: unknown;
    createdAt: Date;
  } | null,
) {
  if (!notification) return false;

  return broadcastNotificationEvent(notification.recipientUserId, {
    notificationId: notification.id,
    type: notification.type,
    title: notification.title,
    message: notification.message,
    entityType: notification.entityType,
    entityId: notification.entityId,
    payload: notification.payload,
    createdAt: notification.createdAt.toISOString(),
  });
}
