import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth-guard";
import {
  ApiError,
  apiSuccess,
  handleApiError,
} from "@/lib/api-response";
import { generateUploadSignature } from "@/lib/cloudinary";
import { signReportSchema } from "@/lib/validations";

export async function POST(req: NextRequest) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN", "PATIENT"]);
    if (!authResult.ok) return authResult.response;

    const { user } = authResult;
    const body: unknown = await req.json();
    const input = signReportSchema.parse(body);

    let resolvedPatientId: string;

    if (user.role === "PATIENT") {
      if (!user.patientProfile) {
        throw new ApiError(
          "BAD_REQUEST",
          "Please complete your patient profile before uploading reports.",
          400,
        );
      }

      if (input.patientId && input.patientId !== user.patientProfile.id) {
        throw new ApiError(
          "FORBIDDEN",
          "Patients can only upload reports to their own profile.",
          403,
        );
      }

      resolvedPatientId = user.patientProfile.id;
    } else {
      if (!input.patientId) {
        throw new ApiError(
          "BAD_REQUEST",
          "patientId is required when signing an upload as DOCTOR_ADMIN.",
          400,
        );
      }

      const patient = await prisma.patientProfile.findUnique({
        where: { id: input.patientId },
        select: { id: true },
      });

      if (!patient) {
        throw new ApiError("NOT_FOUND", "Patient profile not found.", 404);
      }

      resolvedPatientId = patient.id;
    }

    const signedUpload = generateUploadSignature({
      patientId: resolvedPatientId,
      resourceType: "auto",
      tags: input.reportType
        ? [input.reportType.toLowerCase(), input.fileFormat]
        : [input.fileFormat],
    });

    return apiSuccess({
      ...signedUpload,
      patientId: resolvedPatientId,
      fileFormat: input.fileFormat,
      reportType: input.reportType ?? null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
