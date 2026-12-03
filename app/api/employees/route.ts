import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth-guard";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import { employeeQuerySchema } from "@/lib/validations";
import type {
  EmployeeStatus,
  Prisma,
} from "@/lib/generated/prisma/client";

export async function GET(req: NextRequest) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN"]);
    if (!authResult.ok) return authResult.response;

    const sp = req.nextUrl.searchParams;
    const query = employeeQuerySchema.parse({
      status: sp.get("status") ?? undefined,
      branchId: sp.get("branchId") ?? undefined,
      search: sp.get("search") ?? undefined,
      page: sp.get("page") ?? undefined,
      limit: sp.get("limit") ?? undefined,
    });

    const baseWhere: Prisma.EmployeeProfileWhereInput = {
      ...(query.branchId ? { branchId: query.branchId } : {}),
      ...(query.search
        ? {
            OR: [
              {
                designation: {
                  contains: query.search,
                  mode: "insensitive",
                },
              },
              {
                user: {
                  name: { contains: query.search, mode: "insensitive" },
                },
              },
              {
                user: {
                  email: { contains: query.search, mode: "insensitive" },
                },
              },
              {
                user: {
                  phone: { contains: query.search, mode: "insensitive" },
                },
              },
            ],
          }
        : {}),
    };

    const where: Prisma.EmployeeProfileWhereInput = {
      ...baseWhere,
      ...(query.status ? { status: query.status } : {}),
    };

    const skip = (query.page - 1) * query.limit;

    const [employees, total, statusGroups] = await Promise.all([
      prisma.employeeProfile.findMany({
        where,
        select: {
          id: true,
          userId: true,
          branchId: true,
          designation: true,
          status: true,
          approvedAt: true,
          suspendedAt: true,
          createdAt: true,
          updatedAt: true,
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              emailVerified: true,
              phone: true,
              image: true,
              role: true,
              banned: true,
              banReason: true,
              createdAt: true,
              _count: {
                select: {
                  createdTokens: true,
                  requestedEdits: true,
                },
              },
            },
          },
          branch: {
            select: {
              id: true,
              name: true,
              city: true,
              isActive: true,
            },
          },
        },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        skip,
        take: query.limit,
      }),
      prisma.employeeProfile.count({ where }),
      prisma.employeeProfile.groupBy({
        by: ["status"],
        where: baseWhere,
        _count: { _all: true },
      }),
    ]);

    const statusCounts: Record<EmployeeStatus, number> = {
      PENDING: 0,
      ACTIVE: 0,
      SUSPENDED: 0,
    };
    for (const row of statusGroups) {
      statusCounts[row.status] = row._count._all;
    }

    const totalPages = Math.max(Math.ceil(total / query.limit), 1);

    return apiSuccess(employees, {
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        counts: {
          pending: statusCounts.PENDING,
          active: statusCounts.ACTIVE,
          suspended: statusCounts.SUSPENDED,
          all:
            statusCounts.PENDING +
            statusCounts.ACTIVE +
            statusCounts.SUSPENDED,
        },
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
