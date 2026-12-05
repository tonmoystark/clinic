"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import { queryKeys } from "@/hooks/queries/keys";
import type {
  MedicalReportItem,
  ReportFileFormat,
  ReportType,
  ReportsListMeta,
  SignedUploadResponse,
} from "@/hooks/queries/types";

export interface UseReportsFilters {
  patientId?: string;
  reportType?: ReportType;
  search?: string;
  page?: number;
  limit?: number;
  enabled?: boolean;
}

export function useReports(filters?: UseReportsFilters) {
  const { enabled = true, ...params } = filters ?? {};

  return useQuery({
    queryKey: queryKeys.reports(params),
    queryFn: () =>
      apiFetch<MedicalReportItem[], ReportsListMeta>("/api/reports", {
        params,
      }),
    enabled,
  });
}

export interface UploadReportParams {
  file: File;
  fileFormat: ReportFileFormat;
  title: string;
  reportType: ReportType;
  patientId?: string;
  testDate?: string | null;
  doctorNotes?: string | null;
  onProgress?: (percent: number) => void;
}

interface CloudinaryUploadResult {
  secure_url: string;
  public_id: string;
}

function uploadFileToCloudinary(
  signed: SignedUploadResponse,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<CloudinaryUploadResult> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("api_key", signed.apiKey);
    formData.append("timestamp", String(signed.timestamp));
    formData.append("signature", signed.signature);
    formData.append("folder", signed.folder);

    if (signed.publicId) {
      formData.append("public_id", signed.publicId);
    }
    if (signed.tags) {
      formData.append("tags", signed.tags);
    }

    const xhr = new XMLHttpRequest();
    xhr.open("POST", signed.uploadUrl, true);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText) as
          | CloudinaryUploadResult
          | { error?: { message?: string } };

        if (xhr.status >= 200 && xhr.status < 300 && "secure_url" in parsed) {
          onProgress?.(100);
          resolve(parsed);
          return;
        }

        const errMsg =
          "error" in parsed && parsed.error?.message
            ? parsed.error.message
            : "Cloudinary upload failed.";
        reject(new ApiClientError("CLOUDINARY_UPLOAD_ERROR", errMsg, xhr.status));
      } catch {
        reject(
          new ApiClientError(
            "CLOUDINARY_UPLOAD_ERROR",
            "Invalid response from Cloudinary.",
            xhr.status || 500,
          ),
        );
      }
    };

    xhr.onerror = () => {
      reject(
        new ApiClientError(
          "NETWORK_ERROR",
          "Network error while uploading file to Cloudinary.",
          0,
        ),
      );
    };

    xhr.send(formData);
  });
}

/**
 * Orchestrates the 3-step signed diagnostic report upload flow:
 * 1. `POST /api/reports/sign-upload`
 * 2. Direct browser XHR upload to Cloudinary (with progress callback)
 * 3. `POST /api/reports` to persist metadata in Postgres
 */
export function useUploadReport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: UploadReportParams) => {
      const signRes = await apiFetch<SignedUploadResponse>(
        "/api/reports/sign-upload",
        {
          method: "POST",
          body: {
            patientId: params.patientId,
            fileFormat: params.fileFormat,
            reportType: params.reportType,
          },
        },
      );

      const uploaded = await uploadFileToCloudinary(
        signRes.data,
        params.file,
        params.onProgress,
      );

      return apiFetch<MedicalReportItem>("/api/reports", {
        method: "POST",
        body: {
          patientId: signRes.data.patientId,
          title: params.title,
          reportType: params.reportType,
          cloudinaryUrl: uploaded.secure_url,
          cloudinaryPubId: uploaded.public_id,
          fileFormat: params.fileFormat,
          testDate: params.testDate ?? null,
          doctorNotes: params.doctorNotes ?? null,
        },
      });
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.reportsAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.patientMe });
      if (res.data.patientId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.patientDetail(res.data.patientId),
        });
      }
    },
  });
}
