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
  isPastDhakaDate,
  normalizeAppointmentDate,
} from "@/lib/date";
import {
  getPrescriptionLockInfo,
  prescriptionDetailSelect,
} from "@/lib/prescription-helpers";
import { idSchema, updatePrescriptionSchema } from "@/lib/validations";
import { Prisma } from "@/lib/generated/prisma/client";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(req: NextRequest, { params }: RouteContext) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN", "PATIENT"]);
    if (!authResult.ok) return authResult.response;

    const { user } = authResult;
    const { id } = await params;
    const prescriptionId = idSchema.parse(id);

    const prescription = await prisma.prescription.findUnique({
      where: { id: prescriptionId },
      select: prescriptionDetailSelect,
    });

    if (!prescription) {
      throw new ApiError("NOT_FOUND", "Prescription not found.", 404);
    }

    if (
      user.role === "PATIENT" &&
      prescription.patientId !== user.patientProfile?.id
    ) {
      throw new ApiError(
        "FORBIDDEN",
        "You do not have permission to view this prescription.",
        403,
      );
    }

    const lockInfo = getPrescriptionLockInfo(prescription);

    return apiSuccess(
      {
        ...prescription,
        ...lockInfo,
      },
      {
        meta: {
          medicineCount: prescription.medicines.length,
          recommendedTestsCount: prescription.recommendedTests.length,
        },
      },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN"]);
    if (!authResult.ok) return authResult.response;

    const { user, ipAddress } = authResult;
    const { id } = await params;
    const prescriptionId = idSchema.parse(id);

    const body: unknown = await req.json();
    const input = updatePrescriptionSchema.parse(body);

    const normalizedFollowUpDate =
      input.followUpDate === undefined
        ? undefined
        : input.followUpDate === null
          ? null
          : normalizeAppointmentDate(input.followUpDate);

    if (normalizedFollowUpDate && isPastDhakaDate(normalizedFollowUpDate)) {
      throw new ApiError(
        "BAD_REQUEST",
        "Follow-up date cannot be in the past.",
        400,
      );
    }

    const hasClinicalEdits =
      input.vitals !== undefined ||
      input.symptoms !== undefined ||
      input.diagnosis !== undefined ||
      input.advice !== undefined ||
      input.recommendedTests !== undefined ||
      input.followUpDate !== undefined ||
      input.medicines !== undefined;

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.prescription.findUnique({
        where: { id: prescriptionId },
        select: prescriptionDetailSelect,
      });

      if (!existing) {
        throw new ApiError("NOT_FOUND", "Prescription not found.", 404);
      }

      const lockInfo = getPrescriptionLockInfo(existing);
      const isAutoLocked = Date.now() >= lockInfo.autoLockAt.getTime();

      if (isAutoLocked) {
        throw new ApiError(
          "PRESCRIPTION_LOCKED",
          "This prescription was automatically locked 24 hours after creation and cannot be modified.",
          409,
        );
      }

      if (existing.isLocked) {
        const isPureUnlockToggle = !hasClinicalEdits && input.isLocked === false;
        if (!isPureUnlockToggle) {
          throw new ApiError(
            "PRESCRIPTION_LOCKED",
            "This prescription is locked. Unlock it first before editing clinical fields.",
            409,
          );
        }
      }

      if (input.medicines !== undefined) {
        await tx.prescriptionMedicine.deleteMany({
          where: { prescriptionId },
        });
      }

      const saved = await tx.prescription.update({
        where: { id: prescriptionId },
        data: {
          ...(input.vitals !== undefined
            ? {
                vitals:
                  input.vitals === null
                    ? Prisma.JsonNull
                    : (input.vitals as Prisma.InputJsonValue),
              }
            : {}),
          ...(input.symptoms !== undefined ? { symptoms: input.symptoms } : {}),
          ...(input.diagnosis !== undefined
            ? { diagnosis: input.diagnosis }
            : {}),
          ...(input.advice !== undefined ? { advice: input.advice } : {}),
          ...(input.recommendedTests !== undefined
            ? { recommendedTests: input.recommendedTests }
            : {}),
          ...(normalizedFollowUpDate !== undefined
            ? { followUpDate: normalizedFollowUpDate }
            : {}),
          ...(input.isLocked !== undefined ? { isLocked: input.isLocked } : {}),
          ...(input.medicines !== undefined && input.medicines.length > 0
            ? {
                medicines: {
                  create: input.medicines.map((med, idx) => ({
                    medicineName: med.medicineName,
                    dosage: med.dosage,
                    mealRelation: med.mealRelation,
                    duration: med.duration,
                    notes: med.notes ?? null,
                    sortOrder: med.sortOrder ?? idx,
                  })),
                },
              }
            : {}),
        },
        select: prescriptionDetailSelect,
      });

      const action =
        !existing.isLocked && saved.isLocked
          ? "PRESCRIPTION_LOCKED"
          : "PRESCRIPTION_UPDATED";

      await logAudit(tx, {
        actorId: user.id,
        actorRole: user.role,
        action,
        entityType: "Prescription",
        entityId: saved.id,
        beforeState: existing,
        afterState: saved,
        ipAddress,
      });

      return saved;
    });

    const lockInfo = getPrescriptionLockInfo(updated);

    return apiSuccess(
      {
        ...updated,
        ...lockInfo,
      },
      {
        meta: {
          medicineCount: updated.medicines.length,
          recommendedTestsCount: updated.recommendedTests.length,
        },
      },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
