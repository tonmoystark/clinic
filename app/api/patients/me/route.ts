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
  generateNextPatientCode,
  isPatientCodeUniqueConflict,
} from "@/lib/patient-code";
import {
  createSelfPatientSchema,
  updateSelfPatientSchema,
} from "@/lib/validations";
import type { TokenStatus } from "@/lib/generated/prisma/client";

const MAX_CODE_RETRY_ATTEMPTS = 5;

const selfProfileSelect = {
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
  createdAt: true,
  updatedAt: true,
} as const;

export async function GET(req: NextRequest) {
  try {
    const authResult = await withAuth(req, ["PATIENT"]);
    if (!authResult.ok) return authResult.response;

    const { user } = authResult;

    const profile = await prisma.patientProfile.findUnique({
      where: { userId: user.id },
      select: {
        ...selfProfileSelect,
        tokens: {
          orderBy: [{ appointmentDate: "desc" }, { createdAt: "desc" }],
          select: {
            id: true,
            tokenNumber: true,
            appointmentDate: true,
            scheduledTime: true,
            status: true,
            visitType: true,
            source: true,
            chiefComplaint: true,
            checkedInAt: true,
            completedAt: true,
            createdAt: true,
            branch: {
              select: {
                id: true,
                name: true,
                city: true,
                address: true,
                contactPhone: true,
              },
            },
            prescription: {
              select: {
                id: true,
                prescriptionCode: true,
                isLocked: true,
                createdAt: true,
              },
            },
          },
        },
        prescriptions: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            prescriptionCode: true,
            tokenId: true,
            vitals: true,
            symptoms: true,
            diagnosis: true,
            advice: true,
            recommendedTests: true,
            followUpDate: true,
            isLocked: true,
            createdAt: true,
            updatedAt: true,
            branch: {
              select: {
                id: true,
                name: true,
                city: true,
              },
            },
            medicines: {
              orderBy: { sortOrder: "asc" },
            },
          },
        },
        medicalReports: {
          orderBy: { uploadedAt: "desc" },
          select: {
            id: true,
            title: true,
            reportType: true,
            cloudinaryUrl: true,
            cloudinaryPubId: true,
            fileFormat: true,
            testDate: true,
            doctorNotes: true,
            uploadedAt: true,
          },
        },
      },
    });

    if (!profile) {
      return apiSuccess(
        {
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            phone: user.phone,
          },
          profile: null,
          tokens: [],
          prescriptions: [],
          medicalReports: [],
        },
        {
          meta: {
            profileCompleted: false,
            visitType: "NEW" as const,
            counts: {
              totalTokens: 0,
              upcomingTokens: 0,
              checkedVisits: 0,
              totalPrescriptions: 0,
              totalReports: 0,
            },
          },
        },
      );
    }

    const tokenStatusGroups = await prisma.token.groupBy({
      by: ["status"],
      where: { patientId: profile.id },
      _count: { _all: true },
    });

    const tokenCounts: Record<TokenStatus, number> = {
      UPCOMING: 0,
      IN_ROOM: 0,
      CHECKED: 0,
      ABSENT: 0,
      FAILED: 0,
    };
    for (const row of tokenStatusGroups) {
      tokenCounts[row.status] = row._count._all;
    }

    const { tokens, prescriptions, medicalReports, ...profileFields } = profile;

    return apiSuccess(
      {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
        },
        profile: profileFields,
        tokens,
        prescriptions,
        medicalReports,
      },
      {
        meta: {
          profileCompleted: true,
          visitType: tokenCounts.CHECKED > 0 ? ("OLD" as const) : ("NEW" as const),
          counts: {
            totalTokens:
              tokenCounts.UPCOMING +
              tokenCounts.IN_ROOM +
              tokenCounts.CHECKED +
              tokenCounts.ABSENT +
              tokenCounts.FAILED,
            upcomingTokens: tokenCounts.UPCOMING,
            checkedVisits: tokenCounts.CHECKED,
            totalPrescriptions: prescriptions.length,
            totalReports: medicalReports.length,
          },
        },
      },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const authResult = await withAuth(req, ["PATIENT"]);
    if (!authResult.ok) return authResult.response;

    const { user, ipAddress } = authResult;
    const body: unknown = await req.json();

    const existing = await prisma.patientProfile.findUnique({
      where: { userId: user.id },
      select: selfProfileSelect,
    });

    // Existing profile: update allowed self-service demographic fields
    if (existing) {
      const input = updateSelfPatientSchema.parse(body);

      const updated = await prisma.$transaction(async (tx) => {
        const profile = await tx.patientProfile.update({
          where: { id: existing.id },
          data: input,
          select: selfProfileSelect,
        });

        if (input.fullName && input.fullName !== user.name) {
          await tx.user.update({
            where: { id: user.id },
            data: { name: input.fullName },
          });
        }

        await logAudit(tx, {
          actorId: user.id,
          actorRole: user.role,
          action: "PATIENT_UPDATED",
          entityType: "PatientProfile",
          entityId: profile.id,
          beforeState: existing,
          afterState: profile,
          ipAddress,
        });

        return profile;
      });

      return apiSuccess(updated, {
        meta: { profileCompleted: true, created: false },
      });
    }

    // First-time onboarding: create PatientProfile linked to this user
    const createInput = createSelfPatientSchema.parse(body);

    for (let attempt = 1; attempt <= MAX_CODE_RETRY_ATTEMPTS; attempt++) {
      try {
        const created = await prisma.$transaction(async (tx) => {
          const existingByPhone = await tx.patientProfile.findUnique({
            where: { phone: createInput.phone },
            select: { id: true },
          });

          if (existingByPhone) {
            throw new ApiError(
              "CONFLICT",
              "A patient profile with this phone number already exists. Please contact the clinic desk to link your record.",
              409,
            );
          }

          const existingUserPhone = await tx.user.findUnique({
            where: { phone: createInput.phone },
            select: { id: true },
          });

          if (existingUserPhone && existingUserPhone.id !== user.id) {
            throw new ApiError(
              "CONFLICT",
              "This phone number is already associated with another account.",
              409,
            );
          }

          const patientCode = await generateNextPatientCode(tx);

          const profile = await tx.patientProfile.create({
            data: {
              userId: user.id,
              patientCode,
              fullName: createInput.fullName,
              phone: createInput.phone,
              age: createInput.age,
              gender: createInput.gender,
              bloodGroup: createInput.bloodGroup ?? null,
              address: createInput.address ?? null,
            },
            select: selfProfileSelect,
          });

          await tx.user.update({
            where: { id: user.id },
            data: {
              name: createInput.fullName,
              phone: createInput.phone,
            },
          });

          await logAudit(tx, {
            actorId: user.id,
            actorRole: user.role,
            action: "PATIENT_CREATED",
            entityType: "PatientProfile",
            entityId: profile.id,
            afterState: profile,
            ipAddress,
          });

          return profile;
        });

        return apiCreated(created, {
          profileCompleted: true,
          created: true,
        });
      } catch (error) {
        if (
          isPatientCodeUniqueConflict(error) &&
          attempt < MAX_CODE_RETRY_ATTEMPTS
        ) {
          continue;
        }
        throw error;
      }
    }

    throw new ApiError(
      "CONFLICT",
      "Could not generate a unique patient code. Please retry.",
      409,
    );
  } catch (error) {
    return handleApiError(error);
  }
}
