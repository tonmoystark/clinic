"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  CheckCircle2Icon,
  FileImageIcon,
  FileTextIcon,
  FlaskConicalIcon,
  ScanLineIcon,
  ScrollTextIcon,
  UploadCloudIcon,
  XIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Progress,
  ProgressLabel,
  ProgressValue,
} from "@/components/ui/progress";
import { toast } from "@/components/ui/toast";
import { ApiClientError } from "@/lib/api-client";
import { formatDhakaDateString } from "@/lib/date";
import { useUploadReport } from "@/hooks/queries";
import type {
  MedicalReportItem,
  ReportFileFormat,
  ReportType,
} from "@/hooks/queries/types";
import { cn } from "@/lib/utils";

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

const ALLOWED_EXTENSIONS: Record<string, ReportFileFormat> = {
  pdf: "pdf",
  jpg: "jpg",
  jpeg: "jpeg",
  png: "png",
  webp: "webp",
};

const ALLOWED_MIME_TYPES: Record<string, ReportFileFormat> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const REPORT_TYPE_OPTIONS: Array<{
  value: ReportType;
  label: string;
  labelBn: string;
  description: string;
  badgeClass: string;
}> = [
  {
    value: "LAB",
    label: "Lab Report",
    labelBn: "ল্যাব রিপোর্ট",
    description: "Blood, urine, ECG, pathology",
    badgeClass: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-300",
  },
  {
    value: "IMAGING",
    label: "Imaging / Scan",
    labelBn: "এক্স-রে / স্ক্যান",
    description: "X-Ray, USG, CT, MRI",
    badgeClass: "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900 dark:bg-violet-950/60 dark:text-violet-300",
  },
  {
    value: "PREVIOUS_RX",
    label: "Previous Rx",
    labelBn: "পূর্বের প্রেসক্রিপশন",
    description: "Older doctor prescription",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300",
  },
];

export function getReportTypeMeta(type: ReportType) {
  return (
    REPORT_TYPE_OPTIONS.find((opt) => opt.value === type) ??
    REPORT_TYPE_OPTIONS[0]
  );
}

function detectFileFormat(file: File): ReportFileFormat | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (ext in ALLOWED_EXTENSIONS) {
    return ALLOWED_EXTENSIONS[ext];
  }
  if (file.type in ALLOWED_MIME_TYPES) {
    return ALLOWED_MIME_TYPES[file.type];
  }
  return null;
}

function suggestTitleFromFileName(name: string): string {
  const withoutExt = name.replace(/\.[^.]+$/, "");
  const cleaned = withoutExt.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return cleaned.slice(0, 180);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface ReportUploadDropzoneProps {
  patientId?: string;
  allowDoctorNotes?: boolean;
  disabled?: boolean;
  onSuccess?: (report: MedicalReportItem) => void;
  className?: string;
}

export function ReportUploadDropzone({
  patientId,
  allowDoctorNotes = false,
  disabled = false,
  onSuccess,
  className,
}: ReportUploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileFormat, setFileFormat] = useState<ReportFileFormat | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [title, setTitle] = useState("");
  const [reportType, setReportType] = useState<ReportType>("LAB");
  const [testDate, setTestDate] = useState("");
  const [doctorNotes, setDoctorNotes] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const uploadReport = useUploadReport();
  const todayStr = formatDhakaDateString();

  // Revoke object URL on unmount
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const clearSelectedFile = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setSelectedFile(null);
    setFileFormat(null);
    setPreviewUrl(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  const handleSelectFile = (file: File | undefined | null) => {
    setErrorMsg(null);
    if (!file) return;

    const format = detectFileFormat(file);
    if (!format) {
      setErrorMsg(
        "Unsupported file format. Please upload a PDF, JPG, PNG, or WEBP file.",
      );
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setErrorMsg("File exceeds the 15 MB limit. Please choose a smaller file.");
      return;
    }

    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }

    setSelectedFile(file);
    setFileFormat(format);

    if (format !== "pdf") {
      const nextUrl = URL.createObjectURL(file);
      previewUrlRef.current = nextUrl;
      setPreviewUrl(nextUrl);
    } else {
      setPreviewUrl(null);
    }

    if (!title.trim()) {
      setTitle(suggestTitleFromFileName(file.name));
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!disabled && !uploadReport.isPending) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled || uploadReport.isPending) return;
    const dropped = e.dataTransfer.files?.[0];
    handleSelectFile(dropped);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedFile || !fileFormat) {
      setErrorMsg("Please select a PDF or image file to upload.");
      return;
    }

    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 2) {
      setErrorMsg("Please enter a report title (at least 2 characters).");
      return;
    }

    setUploadProgress(5);

    try {
      const res = await uploadReport.mutateAsync({
        file: selectedFile,
        fileFormat,
        title: trimmedTitle,
        reportType,
        patientId,
        testDate: testDate || null,
        doctorNotes: allowDoctorNotes && doctorNotes.trim() ? doctorNotes.trim() : null,
        onProgress: (percent) => {
          setUploadProgress(Math.max(10, Math.min(98, percent)));
        },
      });

      setUploadProgress(100);
      toast.add({
        title: "Report uploaded",
        description: `"${res.data.title}" has been added to your medical records.`,
        type: "success",
      });

      clearSelectedFile();
      setTitle("");
      setTestDate("");
      setDoctorNotes("");
      setUploadProgress(0);
      onSuccess?.(res.data);
    } catch (err) {
      setUploadProgress(0);
      const message =
        err instanceof ApiClientError
          ? err.message
          : "Could not upload report. Please try again.";
      setErrorMsg(message);
      toast.add({
        title: "Upload failed",
        description: message,
        type: "error",
      });
    }
  };

  const isBusy = uploadReport.isPending;

  return (
    <form onSubmit={handleSubmit} className={cn("space-y-4", className)}>
      {/* Dropzone Area */}
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
        disabled={disabled || isBusy}
        onChange={(e) => handleSelectFile(e.target.files?.[0])}
        className="hidden"
      />

      {!selectedFile ? (
        <div
          role="button"
          tabIndex={disabled || isBusy ? -1 : 0}
          onClick={() => {
            if (!disabled && !isBusy) inputRef.current?.click();
          }}
          onKeyDown={(e) => {
            if (
              (e.key === "Enter" || e.key === " ") &&
              !disabled &&
              !isBusy
            ) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            "flex flex-col items-center justify-center gap-2.5 rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors",
            disabled || isBusy
              ? "cursor-not-allowed border-muted bg-muted/30 opacity-60"
              : isDragging
                ? "cursor-pointer border-primary bg-primary/5"
                : "cursor-pointer border-border bg-muted/20 hover:border-primary/50 hover:bg-primary/5",
          )}
        >
          <div className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <UploadCloudIcon className="size-6" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold">
              Drag &amp; drop a report here, or click to browse
            </p>
            <p className="text-xs text-muted-foreground">
              Supports PDF, JPG, PNG, WEBP up to 15 MB
            </p>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border bg-muted/30 p-3">
          {previewUrl ? (
            <div className="relative size-14 shrink-0 overflow-hidden rounded-lg border bg-background">
              <Image
                src={previewUrl}
                alt={selectedFile.name}
                fill
                unoptimized
                className="object-cover"
              />
            </div>
          ) : (
            <div className="flex size-14 shrink-0 items-center justify-center rounded-lg border bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300">
              <FileTextIcon className="size-7" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{selectedFile.name}</p>
            <p className="text-xs text-muted-foreground">
              {fileFormat?.toUpperCase()} · {formatBytes(selectedFile.size)}
            </p>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={isBusy}
            onClick={clearSelectedFile}
            aria-label="Remove selected file"
          >
            <XIcon className="size-4" />
          </Button>
        </div>
      )}

      {/* Report Type Selector */}
      <Field>
        <FieldLabel>Report Category</FieldLabel>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {REPORT_TYPE_OPTIONS.map((option) => {
            const active = reportType === option.value;
            const Icon =
              option.value === "LAB"
                ? FlaskConicalIcon
                : option.value === "IMAGING"
                  ? ScanLineIcon
                  : ScrollTextIcon;

            return (
              <button
                key={option.value}
                type="button"
                disabled={disabled || isBusy}
                onClick={() => setReportType(option.value)}
                className={cn(
                  "flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors",
                  active
                    ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                    : "border-border bg-card hover:bg-muted/40",
                )}
              >
                <Icon
                  className={cn(
                    "mt-0.5 size-4 shrink-0",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold leading-tight">
                    {option.label}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground leading-tight">
                    {option.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </Field>

      {/* Title & Test Date */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="report-title">Report Title</FieldLabel>
          <Input
            id="report-title"
            value={title}
            disabled={disabled || isBusy}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. CBC Blood Test, Chest X-Ray PA View"
            maxLength={200}
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="report-test-date">
            Test Date (Optional)
          </FieldLabel>
          <Input
            id="report-test-date"
            type="date"
            max={todayStr}
            value={testDate}
            disabled={disabled || isBusy}
            onChange={(e) => setTestDate(e.target.value)}
          />
        </Field>
      </div>

      {/* Optional Doctor Notes (Doctor-only mode) */}
      {allowDoctorNotes && (
        <Field>
          <FieldLabel htmlFor="report-doctor-notes">
            Doctor Notes (Optional)
          </FieldLabel>
          <Textarea
            id="report-doctor-notes"
            value={doctorNotes}
            disabled={disabled || isBusy}
            onChange={(e) => setDoctorNotes(e.target.value)}
            placeholder="Clinical observations or key values highlighted from this report..."
            rows={2}
            maxLength={2000}
          />
        </Field>
      )}

      {/* Upload Progress */}
      {isBusy && (
        <div className="rounded-lg border bg-muted/30 p-3">
          <Progress value={uploadProgress}>
            <ProgressLabel className="text-xs">
              {uploadProgress < 15
                ? "Preparing secure upload..."
                : uploadProgress < 95
                  ? "Uploading file..."
                  : "Saving report record..."}
            </ProgressLabel>
            <ProgressValue className="text-xs" />
          </Progress>
        </div>
      )}

      {/* Inline Error */}
      {errorMsg && (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
          {errorMsg}
        </p>
      )}

      <div className="flex items-center justify-end gap-2">
        {selectedFile && !isBusy && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={clearSelectedFile}
          >
            Clear
          </Button>
        )}
        <Button
          type="submit"
          size="sm"
          disabled={disabled || isBusy || !selectedFile}
          className="gap-1.5"
        >
          {isBusy ? (
            <>
              <FileImageIcon className="size-4 animate-pulse" />
              <span>Uploading...</span>
            </>
          ) : (
            <>
              <CheckCircle2Icon className="size-4" />
              <span>Upload Report</span>
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
