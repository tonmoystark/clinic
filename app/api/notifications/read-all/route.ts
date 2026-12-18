import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth-guard";
import { apiSuccess, handleApiError } from "@/lib/api-response";

export async function PATCH(req: NextRequest) {
  try {
    const authResult = await withAuth(req);
    if (!authResult.ok) return authResult.response;

    const readAt = new Date();
    const result = await prisma.notification.updateMany({
      where: {
        recipientUserId: authResult.user.id,
        isRead: false,
      },
      data: {
        isRead: true,
        readAt,
      },
    });

    return apiSuccess(
      { markedReadCount: result.count },
      {
        meta: {
          unreadCount: 0,
        },
      },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
