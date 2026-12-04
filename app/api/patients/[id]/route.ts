import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth-guard";
import {
  ApiError,
  apiSuccess,
  handleApiError,
} from "@/lib/api-response";
import { logAudit } from "@/lib/audit";
import { toAppointmentDateString } from "@/lib/date";
import { idSchema, updatePatientSchema } from "@/lib/validations";
import type {
  RequestStatus,
  TokenStatus,
} from "@/lib/generated/prisma/client";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const patientBaseSelect = {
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
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      emailVerified: true,
      banned: true,
    },
  },
} as const;

export async function GET(req: NextRequest, { params }: RouteContext) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN", "EMPLOYEE"]);
    if (!authResult.ok) return authResult.response;

    const { id } = await params;
    const patientId = idSchema.parse(id);

    const [
      patient,
      tokenStatusGroups,
      lastCheckedVisitAgg,
      editRequestGroups,
    ] = await Promise.all([
      prisma.patientProfile.findUnique({
        where: { id: patientId },
        select: {
          ...patientBaseSelect,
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
                },
              },
              createdBy: {
                select: {
                  id: true,
                  name: true,
                  role: true,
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
              token: {
                select: {
                  id: true,
                  tokenNumber: true,
                  appointmentDate: true,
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
          editRequests: {
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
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
            },
          },
        },
      }),
      prisma.token.groupBy({
        by: ["status"],
        where: { patientId },
        _count: { _all: true },
      }),
      prisma.token.aggregate({
        where: { patientId, status: "CHECKED" },
        _max: { appointmentDate: true },
      }),
      prisma.patientEditRequest.groupBy({
        by: ["status"],
        where: { patientId },
        _count: { _all: true },
      }),
    ]);

    if (!patient) {
      throw new ApiError("NOT_FOUND", "Patient profile not found.", 404);
    }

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

    const editCounts: Record<RequestStatus, number> = {
      PENDING: 0,
      APPROVED: 0,
      REJECTED: 0,
    };
    for (const row of editRequestGroups) {
      editCounts[row.status] = row._count._all;
    }

    const totalTokens =
      tokenCounts.UPCOMING +
      tokenCounts.IN_ROOM +
      tokenCounts.CHECKED +
      tokenCounts.ABSENT +
      tokenCounts.FAILED;

    const lastVisitDate = lastCheckedVisitAgg._max.appointmentDate
      ? toAppointmentDateString(lastCheckedVisitAgg._max.appointmentDate)
      : null;

    return apiSuccess(
      {
        ...patient,
        isWalkIn: patient.userId === null,
        visitType: tokenCounts.CHECKED > 0 ? ("OLD" as const) : ("NEW" as const),
      },
      {
        meta: {
          lastVisitDate,
          tokenStats: {
            total: totalTokens,
            upcoming: tokenCounts.UPCOMING,
            inRoom: tokenCounts.IN_ROOM,
            checked: tokenCounts.CHECKED,
            absent: tokenCounts.ABSENT,
            failed: tokenCounts.FAILED,
          },
          editRequestStats: {
            pending: editCounts.PENDING,
            approved: editCounts.APPROVED,
            rejected: editCounts.REJECTED,
          },
          totalPrescriptions: patient.prescriptions.length,
          totalReports: patient.medicalReports.length,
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

    const { id } = await params;
    const patientId = idSchema.parse(id);

    const body: unknown = await req.json();
    const input = updatePatientSchema.parse(body);

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.patientProfile.findUnique({
        where: { id: patientId },
        select: patientBaseSelect,
      });

      if (!existing) {
        throw new ApiError("NOT_FOUND", "Patient profile not found.", 404);
      }

      if (input.phone && input.phone !== existing.phone) {
        const phoneOwner = await tx.patientProfile.findUnique({
          where: { phone: input.phone },
          select: { id: true, patientCode: true },
        });

        if (phoneOwner && phoneOwner.id !== existing.id) {
          throw new ApiError(
            "CONFLICT",
            `This phone number is already used by patient ${phoneOwner.patientCode}.`,
            409,
          );
        }

        if (existing.userId) {
          const userPhoneOwner = await tx.user.findUnique({
            where: { phone: input.phone },
            select: { id: true },
          });

          if (userPhoneOwner && userPhoneOwner.id !== existing.userId) {
            throw new ApiError(
              "CONFLICT",
              "This phone number is already used by another user account.",
              409,
            );
          }
        }
      }

      const profile = await tx.patientProfile.update({
        where: { id: patientId },
        data: input,
        select: patientBaseSelect,
      });

      if (existing.userId && (input.fullName !== undefined || input.phone !== undefined)) {
        await tx.user.update({
          where: { id: existing.userId },
          data: {
            ...(input.fullName !== undefined ? { name: input.fullName } : {}),
            ...(input.phone !== undefined ? { phone: input.phone } : {}),
          },
        });
      }

      await logAudit(tx, {
        actorId: authResult.user.id,
        actorRole: authResult.user.role,
        action: "PATIENT_UPDATED",
        entityType: "PatientProfile",
        entityId: profile.id,
        beforeState: existing,
        afterState: profile,
        ipAddress: authResult.ipAddress,
      });

      return profile;
    });

    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
