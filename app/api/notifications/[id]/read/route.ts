import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth-guard";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { notificationParamsSchema } from "@/lib/validations";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    const authResult = await withAuth(req);
    if (!authResult.ok) return authResult.response;

    const { id } = await params;
    const { id: notificationId } = notificationParamsSchema.parse({ id });

    const existing = await prisma.notification.findFirst({
      where: {
        id: notificationId,
        recipientUserId: authResult.user.id,
      },
    });

    if (!existing) {
      throw new ApiError(
        "NOT_FOUND",
        "Notification not found.",
        404,
      );
    }

    const readAt = existing.readAt ?? new Date();
    const notification = existing.isRead
      ? existing
      : await prisma.notification.update({
          where: { id: notificationId },
          data: {
            isRead: true,
            readAt,
          },
        });

    const unreadCount = await prisma.notification.count({
      where: {
        recipientUserId: authResult.user.id,
        isRead: false,
      },
    });

    return apiSuccess(notification, {
      meta: {
        unreadCount,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
