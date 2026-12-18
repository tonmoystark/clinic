import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth-guard";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import { notificationQuerySchema } from "@/lib/validations";
import type { Prisma } from "@/lib/generated/prisma/client";

export async function GET(req: NextRequest) {
  try {
    const authResult = await withAuth(req);
    if (!authResult.ok) return authResult.response;

    const sp = req.nextUrl.searchParams;
    const query = notificationQuerySchema.parse({
      isRead: sp.get("isRead") ?? undefined,
      type: sp.get("type") ?? undefined,
      entityType: sp.get("entityType") ?? undefined,
      entityId: sp.get("entityId") ?? undefined,
      page: sp.get("page") ?? undefined,
      limit: sp.get("limit") ?? undefined,
    });

    const where: Prisma.NotificationWhereInput = {
      recipientUserId: authResult.user.id,
      ...(query.isRead !== undefined ? { isRead: query.isRead } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.entityId ? { entityId: query.entityId } : {}),
    };

    const skip = (query.page - 1) * query.limit;

    const [notifications, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: query.limit,
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({
        where: {
          recipientUserId: authResult.user.id,
          isRead: false,
        },
      }),
    ]);

    const totalPages = Math.max(Math.ceil(total / query.limit), 1);

    return apiSuccess(notifications, {
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        unreadCount,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
