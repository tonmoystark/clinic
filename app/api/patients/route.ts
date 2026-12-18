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
  createWalkInPatientSchema,
  patientSearchQuerySchema,
} from "@/lib/validations";
import type { Gender, Prisma } from "@/lib/generated/prisma/client";

const MAX_CODE_RETRY_ATTEMPTS = 5;

const patientSelect = {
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
    },
  },
  _count: {
    select: {
      tokens: true,
      prescriptions: true,
      medicalReports: true,
    },
  },
} as const;

export async function GET(req: NextRequest) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN", "EMPLOYEE"]);
    if (!authResult.ok) return authResult.response;

    const isEmployee = authResult.user.role === "EMPLOYEE";

    const sp = req.nextUrl.searchParams;
    const query = patientSearchQuerySchema.parse({
      search: sp.get("search") ?? undefined,
      page: sp.get("page") ?? undefined,
      limit: sp.get("limit") ?? undefined,
    });

    const where: Prisma.PatientProfileWhereInput = query.search
      ? {
          OR: [
            { fullName: { contains: query.search, mode: "insensitive" } },
            { phone: { contains: query.search, mode: "insensitive" } },
            { patientCode: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {};

    const skip = (query.page - 1) * query.limit;

    const [patients, total, genderGroups, walkInCount] = await Promise.all([
      prisma.patientProfile.findMany({
        where,
        select: isEmployee
          ? {
              id: true,
              userId: true,
              patientCode: true,
              fullName: true,
              phone: true,
              age: true,
              gender: true,
              address: true,
              createdAt: true,
              updatedAt: true,
            }
          : patientSelect,
        orderBy: { createdAt: "desc" },
        skip,
        take: query.limit,
      }),
      prisma.patientProfile.count({ where }),
      prisma.patientProfile.groupBy({
        by: ["gender"],
        where,
        _count: { _all: true },
      }),
      prisma.patientProfile.count({
        where: {
          ...where,
          userId: null,
        },
      }),
    ]);

    const patientIds = patients.map((p) => p.id);
    const checkedTokenGroups =
      patientIds.length > 0
        ? await prisma.token.groupBy({
            by: ["patientId"],
            where: {
              patientId: { in: patientIds },
              status: "CHECKED",
            },
            _count: { _all: true },
          })
        : [];

    const checkedCountByPatient = new Map<string, number>();
    for (const row of checkedTokenGroups) {
      checkedCountByPatient.set(row.patientId, row._count._all);
    }

    const genderCounts: Record<Gender, number> = {
      MALE: 0,
      FEMALE: 0,
      OTHER: 0,
    };
    for (const row of genderGroups) {
      genderCounts[row.gender] = row._count._all;
    }

    const data = patients.map((patient) => {
      const checkedVisitsCount = checkedCountByPatient.get(patient.id) ?? 0;
      return {
        ...patient,
        isWalkIn: patient.userId === null,
        ...(isEmployee
          ? {}
          : {
              checkedVisitsCount,
              visitType: checkedVisitsCount > 0 ? "OLD" : "NEW",
            }),
      };
    });

    const totalPages = Math.max(Math.ceil(total / query.limit), 1);

    return apiSuccess(data, {
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        summary: {
          walkInCount,
          registeredCount: Math.max(total - walkInCount, 0),
          byGender: genderCounts,
        },
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN", "EMPLOYEE"]);
    if (!authResult.ok) return authResult.response;

    const body: unknown = await req.json();
    const input = createWalkInPatientSchema.parse(body);
    const isEmployee = authResult.user.role === "EMPLOYEE";
    const createSelect = isEmployee
      ? {
          id: true,
          userId: true,
          patientCode: true,
          fullName: true,
          phone: true,
          age: true,
          gender: true,
          address: true,
          createdAt: true,
          updatedAt: true,
        }
      : patientSelect;

    for (let attempt = 1; attempt <= MAX_CODE_RETRY_ATTEMPTS; attempt++) {
      try {
        const patient = await prisma.$transaction(async (tx) => {
          const existingByPhone = await tx.patientProfile.findUnique({
            where: { phone: input.phone },
            select: { id: true, patientCode: true },
          });

          if (existingByPhone) {
            throw new ApiError(
              "CONFLICT",
              `A patient with this phone number already exists (${existingByPhone.patientCode}).`,
              409,
            );
          }

          const patientCode = await generateNextPatientCode(tx);

          const created = await tx.patientProfile.create({
            data: {
              userId: null,
              patientCode,
              fullName: input.fullName,
              phone: input.phone,
              age: input.age,
              gender: input.gender,
              bloodGroup: isEmployee ? null : (input.bloodGroup ?? null),
              address: input.address ?? null,
              chronicNotes: isEmployee ? null : (input.chronicNotes ?? null),
            },
            select: createSelect,
          });

          await logAudit(tx, {
            actorId: authResult.user.id,
            actorRole: authResult.user.role,
            action: "PATIENT_CREATED",
            entityType: "PatientProfile",
            entityId: created.id,
            afterState: created,
            ipAddress: authResult.ipAddress,
          });

          return created;
        });

        return apiCreated({
          ...patient,
          isWalkIn: true,
          checkedVisitsCount: 0,
          visitType: "NEW" as const,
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
