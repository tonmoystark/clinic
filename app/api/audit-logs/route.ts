import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth-guard";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import { auditLogQuerySchema } from "@/lib/validations";
import type { Prisma, UserRole } from "@/lib/generated/prisma/client";

const DAY_MS = 24 * 60 * 60 * 1000;

function dhakaStartOfDayUtc(dateStr: string): Date {
  // Asia/Dhaka has a fixed UTC+06:00 offset (no daylight saving time).
  return new Date(`${dateStr}T00:00:00.000+06:00`);
}

export async function GET(req: NextRequest) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN"]);
    if (!authResult.ok) return authResult.response;

    const sp = req.nextUrl.searchParams;
    const query = auditLogQuerySchema.parse({
      actorId: sp.get("actorId") ?? undefined,
      actorRole: sp.get("actorRole") ?? undefined,
      entityType: sp.get("entityType") ?? undefined,
      entityId: sp.get("entityId") ?? undefined,
      action: sp.get("action") ?? undefined,
      date: sp.get("date") ?? undefined,
      fromDate: sp.get("fromDate") ?? undefined,
      toDate: sp.get("toDate") ?? undefined,
      page: sp.get("page") ?? undefined,
      limit: sp.get("limit") ?? undefined,
    });

    let createdAtFilter: Prisma.DateTimeFilter | undefined;

    if (query.date) {
      const start = dhakaStartOfDayUtc(query.date);
      createdAtFilter = {
        gte: start,
        lt: new Date(start.getTime() + DAY_MS),
      };
    } else if (query.fromDate || query.toDate) {
      createdAtFilter = {
        ...(query.fromDate
          ? { gte: dhakaStartOfDayUtc(query.fromDate) }
          : {}),
        ...(query.toDate
          ? { lt: new Date(dhakaStartOfDayUtc(query.toDate).getTime() + DAY_MS) }
          : {}),
      };
    }

    const where: Prisma.AuditLogWhereInput = {
      ...(query.actorId ? { actorId: query.actorId } : {}),
      ...(query.actorRole ? { actorRole: query.actorRole } : {}),
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.entityId ? { entityId: query.entityId } : {}),
      ...(query.action ? { action: query.action } : {}),
      ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
    };

    const skip = (query.page - 1) * query.limit;

    const [logs, total, byEntityTypeGroups, byRoleGroups, byActionGroups] =
      await Promise.all([
        prisma.auditLog.findMany({
          where,
          select: {
            id: true,
            actorId: true,
            actorRole: true,
            action: true,
            entityType: true,
            entityId: true,
            beforeState: true,
            afterState: true,
            ipAddress: true,
            createdAt: true,
            actor: {
              select: {
                id: true,
                name: true,
                email: true,
                role: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
          skip,
          take: query.limit,
        }),
        prisma.auditLog.count({ where }),
        prisma.auditLog.groupBy({
          by: ["entityType"],
          where,
          _count: { _all: true },
        }),
        prisma.auditLog.groupBy({
          by: ["actorRole"],
          where,
          _count: { _all: true },
        }),
        prisma.auditLog.groupBy({
          by: ["action"],
          where,
          _count: { _all: true },
          orderBy: {
            _count: {
              action: "desc",
            },
          },
          take: 10,
        }),
      ]);

    const byEntityType: Record<string, number> = {};
    for (const row of byEntityTypeGroups) {
      byEntityType[row.entityType] = row._count._all;
    }

    const byActorRole: Record<UserRole, number> = {
      DOCTOR_ADMIN: 0,
      EMPLOYEE: 0,
      PATIENT: 0,
    };
    for (const row of byRoleGroups) {
      byActorRole[row.actorRole] = row._count._all;
    }

    const topActions = byActionGroups.map((row) => ({
      action: row.action,
      count: row._count._all,
    }));

    const totalPages = Math.max(Math.ceil(total / query.limit), 1);

    return apiSuccess(logs, {
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        summary: {
          byEntityType,
          byActorRole,
          topActions,
        },
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
