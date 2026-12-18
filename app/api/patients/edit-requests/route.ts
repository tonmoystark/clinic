import { after, type NextRequest } from "next/server";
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
  createEditRequestSchema,
  editRequestQuerySchema,
} from "@/lib/validations";
import type { Prisma, RequestStatus } from "@/lib/generated/prisma/client";
import { createDoctorNotifications, deliverNotificationRealtime } from "@/lib/notifications";

const editRequestSelect = {
  id: true,
  patientId: true,
  requestedById: true,
  reviewedById: true,
  proposedData: true,
  reason: true,
  status: true,
  reviewedAt: true,
  createdAt: true,
  patient: {
    select: {
      id: true,
      patientCode: true,
      fullName: true,
      phone: true,
      age: true,
      gender: true,
      bloodGroup: true,
      address: true,
      chronicNotes: true,
    },
  },
  requestedBy: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
  reviewedBy: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
} as const;

export async function GET(req: NextRequest) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN", "EMPLOYEE"]);
    if (!authResult.ok) return authResult.response;

    const sp = req.nextUrl.searchParams;
    const query = editRequestQuerySchema.parse({
      status: sp.get("status") ?? undefined,
      patientId: sp.get("patientId") ?? undefined,
      page: sp.get("page") ?? undefined,
      limit: sp.get("limit") ?? undefined,
    });

    const baseWhere: Prisma.PatientEditRequestWhereInput = {
      ...(authResult.user.role === "EMPLOYEE"
        ? { requestedById: authResult.user.id }
        : {}),
      ...(query.patientId ? { patientId: query.patientId } : {}),
    };

    const where: Prisma.PatientEditRequestWhereInput = {
      ...baseWhere,
      ...(query.status ? { status: query.status } : {}),
    };

    const skip = (query.page - 1) * query.limit;

    const [requests, total, statusGroups] = await Promise.all([
      prisma.patientEditRequest.findMany({
        where,
        select: editRequestSelect,
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        skip,
        take: query.limit,
      }),
      prisma.patientEditRequest.count({ where }),
      prisma.patientEditRequest.groupBy({
        by: ["status"],
        where: baseWhere,
        _count: { _all: true },
      }),
    ]);

    const statusCounts: Record<RequestStatus, number> = {
      PENDING: 0,
      APPROVED: 0,
      REJECTED: 0,
    };
    for (const row of statusGroups) {
      statusCounts[row.status] = row._count._all;
    }

    const totalPages = Math.max(Math.ceil(total / query.limit), 1);

    return apiSuccess(requests, {
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        counts: {
          pending: statusCounts.PENDING,
          approved: statusCounts.APPROVED,
          rejected: statusCounts.REJECTED,
          all:
            statusCounts.PENDING +
            statusCounts.APPROVED +
            statusCounts.REJECTED,
        },
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await withAuth(req, ["EMPLOYEE"]);
    if (!authResult.ok) return authResult.response;

    const body: unknown = await req.json();
    const input = createEditRequestSchema.parse(body);

    const created = await prisma.$transaction(async (tx) => {
      const patient = await tx.patientProfile.findUnique({
        where: { id: input.patientId },
        select: {
          id: true,
          patientCode: true,
          fullName: true,
          phone: true,
          age: true,
          gender: true,
          bloodGroup: true,
          address: true,
          chronicNotes: true,
        },
      });

      if (!patient) {
        throw new ApiError("NOT_FOUND", "Patient profile not found.", 404);
      }

      if (input.proposedData.phone && input.proposedData.phone !== patient.phone) {
        const phoneOwner = await tx.patientProfile.findUnique({
          where: { phone: input.proposedData.phone },
          select: { id: true, patientCode: true },
        });

        if (phoneOwner && phoneOwner.id !== patient.id) {
          throw new ApiError(
            "CONFLICT",
            `The proposed phone number is already used by patient ${phoneOwner.patientCode}.`,
            409,
          );
        }
      }

      const hasActualChange = Object.entries(input.proposedData).some(
        ([key, value]) =>
          patient[key as keyof typeof patient] !== value,
      );

      if (!hasActualChange) {
        throw new ApiError(
          "BAD_REQUEST",
          "Proposed changes match the patient's current profile data.",
          400,
        );
      }

      const editRequest = await tx.patientEditRequest.create({
        data: {
          patientId: patient.id,
          requestedById: authResult.user.id,
          proposedData: input.proposedData as Prisma.InputJsonValue,
          reason: input.reason,
          status: "PENDING",
        },
        select: editRequestSelect,
      });

      await logAudit(tx, {
        actorId: authResult.user.id,
        actorRole: authResult.user.role,
        action: "PATIENT_EDIT_REQUESTED",
        entityType: "PatientEditRequest",
        entityId: editRequest.id,
        beforeState: patient,
        afterState: editRequest,
        ipAddress: authResult.ipAddress,
      });

      const notifications = await createDoctorNotifications(tx, {
        type: "EDIT_REQUEST_SUBMITTED",
        title: "New patient edit request",
        message: `${authResult.user.name} submitted an edit request for ${patient.fullName}.`,
        entityType: "PatientEditRequest",
        entityId: editRequest.id,
        payload: {
          editRequestId: editRequest.id,
          patientId: patient.id,
          patientCode: patient.patientCode,
          patientName: patient.fullName,
          requestedById: authResult.user.id,
        },
        deduplicationKey: `EDIT_REQUEST_SUBMITTED:${editRequest.id}`,
      });

      return { editRequest, notifications };
    });

    after(async () => {
      await Promise.all(
        created.notifications.map((notification) =>
          deliverNotificationRealtime(notification),
        ),
      );
    });

    return apiCreated(created.editRequest);
  } catch (error) {
    return handleApiError(error);
  }
}
