import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth-guard";
import { apiSuccess, handleApiError } from "@/lib/api-response";

export async function GET(req: NextRequest) {
  try {
    const authResult = await withAuth(req);
    if (!authResult.ok) return authResult.response;

    const unreadCount = await prisma.notification.count({
      where: {
        recipientUserId: authResult.user.id,
        isRead: false,
      },
    });

    return apiSuccess(
      { unreadCount },
      {
        meta: {
          unreadCount,
        },
      },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
