import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth-guard";
import {
  ApiError,
  apiSuccess,
  handleApiError,
} from "@/lib/api-response";
import { logAudit } from "@/lib/audit";
import {
  idSchema,
  reviewEditRequestSchema,
  updatePatientSchema,
} from "@/lib/validations";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const patientSnapshotSelect = {
  id: true,
  userId: true,
  patientCode: true,
  fullName: true,
  phone: true,
  age: true,
  gender: true,
  bloodGroup: true,
  address: true,
  chronicNotes: true,
  updatedAt: true,
} as const;

const reviewSelect = {
  id: true,
  patientId: true,
  requestedById: true,
  reviewedById: true,
  proposedData: true,
  reason: true,
  status: true,
  reviewedAt: true,
  createdAt: true,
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

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN"]);
    if (!authResult.ok) return authResult.response;

    const { id } = await params;
    const requestId = idSchema.parse(id);

    const body: unknown = await req.json();
    const { decision, reviewNote } = reviewEditRequestSchema.parse(body);

    const result = await prisma.$transaction(async (tx) => {
      const existingRequest = await tx.patientEditRequest.findUnique({
        where: { id: requestId },
        select: {
          ...reviewSelect,
          patient: {
            select: patientSnapshotSelect,
          },
        },
      });

      if (!existingRequest) {
        throw new ApiError("NOT_FOUND", "Edit request not found.", 404);
      }

      if (existingRequest.status !== "PENDING") {
        throw new ApiError(
          "CONFLICT",
          `This edit request has already been ${existingRequest.status.toLowerCase()}.`,
          409,
        );
      }

      const now = new Date();
      const beforePatient = existingRequest.patient;

      if (decision === "REJECTED") {
        const updatedRequest = await tx.patientEditRequest.update({
          where: { id: requestId },
          data: {
            status: "REJECTED",
            reviewedById: authResult.user.id,
            reviewedAt: now,
          },
          select: reviewSelect,
        });

        await logAudit(tx, {
          actorId: authResult.user.id,
          actorRole: authResult.user.role,
          action: "PATIENT_DATA_REJECTED_EDIT",
          entityType: "PatientEditRequest",
          entityId: updatedRequest.id,
          beforeState: {
            status: existingRequest.status,
            proposedData: existingRequest.proposedData,
          },
          afterState: {
            status: updatedRequest.status,
            reviewedAt: updatedRequest.reviewedAt,
            reviewNote: reviewNote ?? null,
          },
          ipAddress: authResult.ipAddress,
        });

        return {
          editRequest: updatedRequest,
          patient: beforePatient,
        };
      }

      // APPROVED: re-validate stored JSON diff strictly before merging into PatientProfile
      const proposedChanges = updatePatientSchema.parse(
        existingRequest.proposedData,
      );

      if (
        proposedChanges.phone &&
        proposedChanges.phone !== beforePatient.phone
      ) {
        const phoneOwner = await tx.patientProfile.findUnique({
          where: { phone: proposedChanges.phone },
          select: { id: true, patientCode: true },
        });

        if (phoneOwner && phoneOwner.id !== beforePatient.id) {
          throw new ApiError(
            "CONFLICT",
            `Cannot approve: phone number is already used by patient ${phoneOwner.patientCode}.`,
            409,
          );
        }

        if (beforePatient.userId) {
          const userPhoneOwner = await tx.user.findUnique({
            where: { phone: proposedChanges.phone },
            select: { id: true },
          });

          if (userPhoneOwner && userPhoneOwner.id !== beforePatient.userId) {
            throw new ApiError(
              "CONFLICT",
              "Cannot approve: phone number is already used by another user account.",
              409,
            );
          }
        }
      }

      const updatedPatient = await tx.patientProfile.update({
        where: { id: beforePatient.id },
        data: proposedChanges,
        select: patientSnapshotSelect,
      });

      if (
        beforePatient.userId &&
        (proposedChanges.fullName !== undefined ||
          proposedChanges.phone !== undefined)
      ) {
        await tx.user.update({
          where: { id: beforePatient.userId },
          data: {
            ...(proposedChanges.fullName !== undefined
              ? { name: proposedChanges.fullName }
              : {}),
            ...(proposedChanges.phone !== undefined
              ? { phone: proposedChanges.phone }
              : {}),
          },
        });
      }

      const updatedRequest = await tx.patientEditRequest.update({
        where: { id: requestId },
        data: {
          status: "APPROVED",
          reviewedById: authResult.user.id,
          reviewedAt: now,
        },
        select: reviewSelect,
      });

      await logAudit(tx, {
        actorId: authResult.user.id,
        actorRole: authResult.user.role,
        action: "PATIENT_DATA_APPROVED_EDIT",
        entityType: "PatientProfile",
        entityId: updatedPatient.id,
        beforeState: beforePatient,
        afterState: {
          patient: updatedPatient,
          editRequestId: updatedRequest.id,
          requestedById: updatedRequest.requestedById,
          reviewNote: reviewNote ?? null,
        },
        ipAddress: authResult.ipAddress,
      });

      return {
        editRequest: updatedRequest,
        patient: updatedPatient,
      };
    });

    return apiSuccess(result, {
      meta: {
        decision,
        reviewedAt: result.editRequest.reviewedAt,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
