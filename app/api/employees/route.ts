import type { NextRequest } from "next/server";
import { hashPassword } from "better-auth/crypto";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth-guard";
import {
  ApiError,
  apiCreated,
  apiSuccess,
  handleApiError,
} from "@/lib/api-response";
import { logAudit } from "@/lib/audit";
import {
  createEmployeeSchema,
  employeeQuerySchema,
} from "@/lib/validations";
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

export async function POST(req: NextRequest) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN"]);
    if (!authResult.ok) return authResult.response;

    const body: unknown = await req.json();
    const input = createEmployeeSchema.parse(body);

    // Hash before opening the DB transaction so CPU-bound scrypt doesn't hold a DB connection.
    const hashedPassword = await hashPassword(input.password);

    const employee = await prisma.$transaction(async (tx) => {
      if (input.branchId) {
        const branch = await tx.branch.findUnique({
          where: { id: input.branchId },
          select: { id: true, isActive: true },
        });

        if (!branch) {
          throw new ApiError("NOT_FOUND", "Assigned branch not found.", 404);
        }

        if (!branch.isActive) {
          throw new ApiError(
            "BRANCH_INACTIVE",
            "Cannot assign an employee to an inactive branch.",
            400,
          );
        }
      }

      const existingByEmail = await tx.user.findUnique({
        where: { email: input.email },
        select: { id: true },
      });

      if (existingByEmail) {
        throw new ApiError(
          "CONFLICT",
          "An account with this email already exists.",
          409,
        );
      }

      if (input.phone) {
        const existingByPhone = await tx.user.findUnique({
          where: { phone: input.phone },
          select: { id: true },
        });

        if (existingByPhone) {
          throw new ApiError(
            "CONFLICT",
            "An account with this phone number already exists.",
            409,
          );
        }
      }

      const createdUser = await tx.user.create({
        data: {
          name: input.name,
          email: input.email,
          emailVerified: true,
          phone: input.phone ?? null,
          role: "EMPLOYEE",
          banned: false,
        },
        select: { id: true },
      });

      await tx.account.create({
        data: {
          userId: createdUser.id,
          providerId: "credential",
          accountId: createdUser.id,
          password: hashedPassword,
        },
      });

      const createdEmployee = await tx.employeeProfile.create({
        data: {
          userId: createdUser.id,
          branchId: input.branchId ?? null,
          designation: input.designation,
          status: input.status,
          approvedAt: input.status === "ACTIVE" ? new Date() : null,
        },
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
      });

      await logAudit(tx, {
        actorId: authResult.user.id,
        actorRole: authResult.user.role,
        action: "EMPLOYEE_CREATED",
        entityType: "EmployeeProfile",
        entityId: createdEmployee.id,
        afterState: createdEmployee,
        ipAddress: authResult.ipAddress,
      });

      return createdEmployee;
    });

    return apiCreated(employee);
  } catch (error) {
    return handleApiError(error);
  }
}
