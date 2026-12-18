import type { NextRequest } from "next/server";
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
  isPastDhakaDate,
  normalizeAppointmentDate,
} from "@/lib/date";
import {
  MAX_RX_RETRY_ATTEMPTS,
  PRESCRIPTION_AUTO_LOCK_MS,
  generateNextPrescriptionCode,
  getPrescriptionLockInfo,
  isPrescriptionCodeUniqueConflict,
  prescriptionDetailSelect,
} from "@/lib/prescription-helpers";
import {
  createPrescriptionSchema,
  prescriptionQuerySchema,
} from "@/lib/validations";
import { Prisma } from "@/lib/generated/prisma/client";
import { createPatientNotification, deliverNotificationRealtime } from "@/lib/notifications";
import { after } from "next/server";

export async function GET(req: NextRequest) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN", "PATIENT"]);
    if (!authResult.ok) return authResult.response;

    const { user } = authResult;
    const sp = req.nextUrl.searchParams;
    const query = prescriptionQuerySchema.parse({
      patientId: sp.get("patientId") ?? undefined,
      branchId: sp.get("branchId") ?? undefined,
      search: sp.get("search") ?? undefined,
      page: sp.get("page") ?? undefined,
      limit: sp.get("limit") ?? undefined,
    });

    let scopedPatientId = query.patientId;

    if (user.role === "PATIENT") {
      if (!user.patientProfile) {
        return apiSuccess([], {
          meta: {
            page: query.page,
            limit: query.limit,
            total: 0,
            totalPages: 1,
            summary: {
              lockedCount: 0,
              editableCount: 0,
            },
          },
        });
      }

      if (query.patientId && query.patientId !== user.patientProfile.id) {
        throw new ApiError(
          "FORBIDDEN",
          "Patients can only view their own prescriptions.",
          403,
        );
      }

      scopedPatientId = user.patientProfile.id;
    }

    const where: Prisma.PrescriptionWhereInput = {
      ...(scopedPatientId ? { patientId: scopedPatientId } : {}),
      ...(query.branchId ? { branchId: query.branchId } : {}),
      ...(query.search
        ? {
            OR: [
              {
                prescriptionCode: {
                  contains: query.search,
                  mode: "insensitive",
                },
              },
              {
                diagnosis: {
                  contains: query.search,
                  mode: "insensitive",
                },
              },
              {
                patient: {
                  fullName: {
                    contains: query.search,
                    mode: "insensitive",
                  },
                },
              },
              {
                patient: {
                  patientCode: {
                    contains: query.search,
                    mode: "insensitive",
                  },
                },
              },
            ],
          }
        : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const autoLockCutoff = new Date(Date.now() - PRESCRIPTION_AUTO_LOCK_MS);

    const [prescriptions, total, lockedCount] = await Promise.all([
      prisma.prescription.findMany({
        where,
        select: prescriptionDetailSelect,
        orderBy: { createdAt: "desc" },
        skip,
        take: query.limit,
      }),
      prisma.prescription.count({ where }),
      prisma.prescription.count({
        where: {
          ...where,
          OR: [
            { isLocked: true },
            { createdAt: { lte: autoLockCutoff } },
          ],
        },
      }),
    ]);

    const data = prescriptions.map((rx) => ({
      ...rx,
      ...getPrescriptionLockInfo(rx),
    }));

    const totalPages = Math.max(Math.ceil(total / query.limit), 1);

    return apiSuccess(data, {
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        summary: {
          lockedCount,
          editableCount: Math.max(total - lockedCount, 0),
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

    const { user, ipAddress } = authResult;
    const body: unknown = await req.json();
    const input = createPrescriptionSchema.parse(body);

    const followUpDate = input.followUpDate
      ? normalizeAppointmentDate(input.followUpDate)
      : null;

    if (followUpDate && isPastDhakaDate(followUpDate)) {
      throw new ApiError(
        "BAD_REQUEST",
        "Follow-up date cannot be in the past.",
        400,
      );
    }

    for (let attempt = 1; attempt <= MAX_RX_RETRY_ATTEMPTS; attempt++) {
      try {
        const created = await prisma.$transaction(async (tx) => {
          const token = await tx.token.findUnique({
            where: { id: input.tokenId },
            select: {
              id: true,
              patientId: true,
              branchId: true,
              status: true,
              prescription: {
                select: {
                  id: true,
                  prescriptionCode: true,
                },
              },
            },
          });

          if (!token) {
            throw new ApiError("NOT_FOUND", "Token not found.", 404);
          }

          if (token.prescription) {
            throw new ApiError(
              "CONFLICT",
              `A prescription (${token.prescription.prescriptionCode}) already exists for this token.`,
              409,
            );
          }

          if (token.status === "FAILED" || token.status === "ABSENT") {
            throw new ApiError(
              "CONFLICT",
              `Cannot create a prescription for a token with status ${token.status}.`,
              409,
            );
          }

          const prescriptionCode = await generateNextPrescriptionCode(tx);

          const rx = await tx.prescription.create({
            data: {
              prescriptionCode,
              tokenId: token.id,
              patientId: token.patientId,
              branchId: token.branchId,
              vitals:
                input.vitals === undefined
                  ? undefined
                  : input.vitals === null
                    ? Prisma.JsonNull
                    : (input.vitals as Prisma.InputJsonValue),
              symptoms: input.symptoms ?? null,
              diagnosis: input.diagnosis,
              advice: input.advice ?? null,
              recommendedTests: input.recommendedTests,
              followUpDate,
              isLocked: input.isLocked,
              medicines:
                input.medicines.length > 0
                  ? {
                      create: input.medicines.map((med, idx) => ({
                        medicineName: med.medicineName,
                        dosage: med.dosage,
                        mealRelation: med.mealRelation,
                        duration: med.duration,
                        notes: med.notes ?? null,
                        sortOrder: med.sortOrder ?? idx,
                      })),
                    }
                  : undefined,
            },
            select: prescriptionDetailSelect,
          });

          await logAudit(tx, {
            actorId: user.id,
            actorRole: user.role,
            action: "PRESCRIPTION_CREATED",
            entityType: "Prescription",
            entityId: rx.id,
            afterState: rx,
            ipAddress,
          });

          const notification = await createPatientNotification(tx, {
            patientId: token.patientId,
            type: "PRESCRIPTION_CREATED",
            title: "Prescription created",
            message: `A prescription (${rx.prescriptionCode}) was created for you.`,
            entityType: "Prescription",
            entityId: rx.id,
            payload: {
              prescriptionId: rx.id,
              prescriptionCode: rx.prescriptionCode,
              tokenId: token.id,
              branchId: token.branchId,
            },
            deduplicationKey: `PRESCRIPTION_CREATED:${rx.id}`,
          });

          return { prescription: rx, notification };
        });

        after(async () => {
          await deliverNotificationRealtime(created.notification);
        });

        return apiCreated({
          ...created.prescription,
          ...getPrescriptionLockInfo(created.prescription),
        });
      } catch (error) {
        if (
          isPrescriptionCodeUniqueConflict(error) &&
          attempt < MAX_RX_RETRY_ATTEMPTS
        ) {
          continue;
        }
        throw error;
      }
    }

    throw new ApiError(
      "CONFLICT",
      "Could not generate a unique prescription code. Please retry.",
      409,
    );
  } catch (error) {
    return handleApiError(error);
  }
}
