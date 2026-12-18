import { after, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth-guard";
import {
  ApiError,
  apiSuccess,
  handleApiError,
} from "@/lib/api-response";
import { logAudit } from "@/lib/audit";
import { idSchema, updateEmployeeStatusSchema } from "@/lib/validations";
import { createEmployeeNotification, deliverNotificationRealtime } from "@/lib/notifications";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const employeeSelect = {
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
} as const;

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN"]);
    if (!authResult.ok) return authResult.response;

    const { id } = await params;
    const employeeId = idSchema.parse(id);

    const body: unknown = await req.json();
    const input = updateEmployeeStatusSchema.parse(body);

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.employeeProfile.findUnique({
        where: { id: employeeId },
        select: employeeSelect,
      });

      if (!existing) {
        throw new ApiError("NOT_FOUND", "Employee profile not found.", 404);
      }

      if (existing.user.role === "DOCTOR_ADMIN") {
        throw new ApiError(
          "FORBIDDEN",
          "Cannot modify status of a DOCTOR_ADMIN account.",
          403,
        );
      }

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

      const now = new Date();
      const isSuspending = input.status === "SUSPENDED";
      let revokedSessionsCount = 0;

      if (isSuspending) {
        await tx.user.update({
          where: { id: existing.userId },
          data: {
            banned: true,
            banReason: input.banReason ?? "Suspended by administrator",
          },
        });

        const deletedSessions = await tx.session.deleteMany({
          where: { userId: existing.userId },
        });
        revokedSessionsCount = deletedSessions.count;
      } else {
        await tx.user.update({
          where: { id: existing.userId },
          data: {
            banned: false,
            banReason: null,
            role: "EMPLOYEE",
          },
        });
      }

      const updated = await tx.employeeProfile.update({
        where: { id: employeeId },
        data: {
          status: input.status,
          ...(input.branchId !== undefined ? { branchId: input.branchId } : {}),
          ...(input.designation !== undefined
            ? { designation: input.designation }
            : {}),
          ...(isSuspending
            ? { suspendedAt: now }
            : {
                approvedAt: existing.approvedAt ?? now,
                suspendedAt: null,
              }),
        },
        select: employeeSelect,
      });

      await logAudit(tx, {
        actorId: authResult.user.id,
        actorRole: authResult.user.role,
        action: isSuspending ? "EMPLOYEE_SUSPENDED" : "EMPLOYEE_APPROVED",
        entityType: "EmployeeProfile",
        entityId: updated.id,
        beforeState: existing,
        afterState: updated,
        ipAddress: authResult.ipAddress,
      });

      const notification = await createEmployeeNotification(tx, {
        employeeUserId: existing.userId,
        type: isSuspending ? "EMPLOYEE_SUSPENDED" : "EMPLOYEE_APPROVED",
        title: isSuspending ? "Employee account suspended" : "Employee account approved",
        message: isSuspending
          ? "Your employee account has been suspended."
          : "Your employee account has been approved and activated.",
        entityType: "EmployeeProfile",
        entityId: updated.id,
        payload: {
          status: input.status,
          branchId: updated.branchId,
          designation: updated.designation,
        },
        deduplicationKey: `EMPLOYEE_${isSuspending ? "SUSPENDED" : "APPROVED"}:${updated.id}:${updated.updatedAt.toISOString()}`,
      });

      return {
        employee: updated,
        previousStatus: existing.status,
        revokedSessionsCount,
        notification,
      };
    });

    after(async () => {
      await deliverNotificationRealtime(result.notification);
    });

    return apiSuccess(result.employee, {
      meta: {
        previousStatus: result.previousStatus,
        newStatus: result.employee.status,
        revokedSessionsCount: result.revokedSessionsCount,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
