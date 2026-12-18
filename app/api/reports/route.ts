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
import { normalizeAppointmentDate } from "@/lib/date";
import { reportQuerySchema, saveReportSchema } from "@/lib/validations";
import type { Prisma } from "@/lib/generated/prisma/client";
import { createDoctorNotifications, createPatientNotification, deliverNotificationRealtime } from "@/lib/notifications";
import { after } from "next/server";

const reportSelect = {
  id: true,
  patientId: true,
  title: true,
  reportType: true,
  cloudinaryUrl: true,
  cloudinaryPubId: true,
  fileFormat: true,
  testDate: true,
  doctorNotes: true,
  uploadedAt: true,
  patient: {
    select: {
      id: true,
      patientCode: true,
      fullName: true,
      phone: true,
    },
  },
} as const;

export async function GET(req: NextRequest) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN", "PATIENT"]);
    if (!authResult.ok) return authResult.response;

    const { user } = authResult;
    const sp = req.nextUrl.searchParams;
    const query = reportQuerySchema.parse({
      patientId: sp.get("patientId") ?? undefined,
      reportType: sp.get("reportType") ?? undefined,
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
            countsByType: {
              LAB: 0,
              IMAGING: 0,
              PREVIOUS_RX: 0,
              all: 0,
            },
          },
        });
      }

      if (query.patientId && query.patientId !== user.patientProfile.id) {
        throw new ApiError(
          "FORBIDDEN",
          "Patients can only view their own medical reports.",
          403,
        );
      }

      scopedPatientId = user.patientProfile.id;
    }

    const baseWhere: Prisma.MedicalReportWhereInput = {
      ...(scopedPatientId ? { patientId: scopedPatientId } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: "insensitive" } },
              { doctorNotes: { contains: query.search, mode: "insensitive" } },
              {
                patient: {
                  fullName: { contains: query.search, mode: "insensitive" },
                },
              },
              {
                patient: {
                  patientCode: { contains: query.search, mode: "insensitive" },
                },
              },
            ],
          }
        : {}),
    };

    const where: Prisma.MedicalReportWhereInput = {
      ...baseWhere,
      ...(query.reportType ? { reportType: query.reportType } : {}),
    };

    const skip = (query.page - 1) * query.limit;

    const [reports, total, typeGroups] = await Promise.all([
      prisma.medicalReport.findMany({
        where,
        select: reportSelect,
        orderBy: { uploadedAt: "desc" },
        skip,
        take: query.limit,
      }),
      prisma.medicalReport.count({ where }),
      prisma.medicalReport.groupBy({
        by: ["reportType"],
        where: baseWhere,
        _count: { _all: true },
      }),
    ]);

    const countsByType: Record<string, number> = {
      LAB: 0,
      IMAGING: 0,
      PREVIOUS_RX: 0,
    };
    let allCount = 0;
    for (const row of typeGroups) {
      countsByType[row.reportType] = row._count._all;
      allCount += row._count._all;
    }

    const totalPages = Math.max(Math.ceil(total / query.limit), 1);

    return apiSuccess(reports, {
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        countsByType: {
          ...countsByType,
          all: allCount,
        },
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN", "PATIENT"]);
    if (!authResult.ok) return authResult.response;

    const { user, ipAddress } = authResult;
    const body: unknown = await req.json();
    const input = saveReportSchema.parse(body);

    const configuredCloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
    if (
      configuredCloudName &&
      !input.cloudinaryUrl.startsWith(
        `https://res.cloudinary.com/${configuredCloudName}/`,
      )
    ) {
      throw new ApiError(
        "BAD_REQUEST",
        "cloudinaryUrl does not match the configured Cloudinary cloud.",
        400,
      );
    }

    let resolvedPatientId: string;

    if (user.role === "PATIENT") {
      if (!user.patientProfile) {
        throw new ApiError(
          "BAD_REQUEST",
          "Please complete your patient profile before saving reports.",
          400,
        );
      }

      if (input.patientId && input.patientId !== user.patientProfile.id) {
        throw new ApiError(
          "FORBIDDEN",
          "Patients can only save reports to their own profile.",
          403,
        );
      }

      resolvedPatientId = user.patientProfile.id;
    } else {
      if (!input.patientId) {
        throw new ApiError(
          "BAD_REQUEST",
          "patientId is required when saving a report as DOCTOR_ADMIN.",
          400,
        );
      }

      resolvedPatientId = input.patientId;
    }

    const testDate = input.testDate
      ? normalizeAppointmentDate(input.testDate)
      : null;

    const report = await prisma.$transaction(async (tx) => {
      const patient = await tx.patientProfile.findUnique({
        where: { id: resolvedPatientId },
        select: { id: true },
      });

      if (!patient) {
        throw new ApiError("NOT_FOUND", "Patient profile not found.", 404);
      }

      const created = await tx.medicalReport.create({
        data: {
          patientId: resolvedPatientId,
          title: input.title,
          reportType: input.reportType,
          cloudinaryUrl: input.cloudinaryUrl,
          cloudinaryPubId: input.cloudinaryPubId,
          fileFormat: input.fileFormat,
          testDate,
          doctorNotes:
            user.role === "DOCTOR_ADMIN" ? (input.doctorNotes ?? null) : null,
        },
        select: reportSelect,
      });

      await logAudit(tx, {
        actorId: user.id,
        actorRole: user.role,
        action: "MEDICAL_REPORT_UPLOADED",
        entityType: "MedicalReport",
        entityId: created.id,
        afterState: created,
        ipAddress,
      });

      const notification = await createPatientNotification(tx, {
        patientId: resolvedPatientId,
        type: "REPORT_UPLOADED",
        title: "Report uploaded",
        message: `A diagnostic report (${created.title}) was uploaded to your profile.`,
        entityType: "MedicalReport",
        entityId: created.id,
        payload: {
          reportId: created.id,
          title: created.title,
          reportType: created.reportType,
          fileFormat: created.fileFormat,
        },
        deduplicationKey: `REPORT_UPLOADED:${created.id}`,
      });

      const doctorNotifications =
        user.role === "PATIENT"
          ? await createDoctorNotifications(tx, {
              type: "REPORT_UPLOADED",
              title: "Patient report uploaded",
              message: `A diagnostic report (${created.title}) was uploaded by a patient.`,
              entityType: "MedicalReport",
              entityId: created.id,
              payload: {
                reportId: created.id,
                patientId: resolvedPatientId,
                title: created.title,
                reportType: created.reportType,
                fileFormat: created.fileFormat,
              },
              deduplicationKey: `PATIENT_REPORT_UPLOADED:${created.id}`,
            })
          : [];

      return { report: created, notification, doctorNotifications };
    });

    after(async () => {
      await deliverNotificationRealtime(report.notification);
      await Promise.all(
        report.doctorNotifications.map((doctorNotification) =>
          deliverNotificationRealtime(doctorNotification),
        ),
      );
    });

    return apiCreated(report.report);
  } catch (error) {
    return handleApiError(error);
  }
}
