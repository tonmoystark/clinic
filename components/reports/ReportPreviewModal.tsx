"use client";

import Image from "next/image";
import {
  CalendarIcon,
  ExternalLinkIcon,
  FileTextIcon,
  ImageIcon,
  StethoscopeIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getReportTypeMeta } from "@/components/reports/ReportUploadDropzone";
import type { MedicalReportItem } from "@/hooks/queries/types";
import { cn } from "@/lib/utils";

function formatReportDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  }).format(date);
}

export interface ReportPreviewModalProps {
  report: MedicalReportItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ReportPreviewModal({
  report,
  open,
  onOpenChange,
}: ReportPreviewModalProps) {
  if (!report) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent />
      </Dialog>
    );
  }

  const isPdf = report.fileFormat.toLowerCase() === "pdf";
  const typeMeta = getReportTypeMeta(report.reportType);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] w-full max-w-4xl flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="flex flex-row items-start justify-between gap-3 border-b bg-card px-5 py-4 pr-12">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className={cn("text-[11px]", typeMeta.badgeClass)}
              >
                {typeMeta.label}
              </Badge>
              <Badge variant="secondary" className="font-mono text-[11px] uppercase">
                {report.fileFormat}
              </Badge>
            </div>
            <DialogTitle className="flex items-center gap-2 text-base">
              {isPdf ? (
                <FileTextIcon className="size-4 shrink-0 text-rose-600" />
              ) : (
                <ImageIcon className="size-4 shrink-0 text-primary" />
              )}
              <span className="truncate">{report.title}</span>
            </DialogTitle>
            <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              {report.testDate && (
                <span className="inline-flex items-center gap-1">
                  <CalendarIcon className="size-3" />
                  <span>Test date: {formatReportDate(report.testDate)}</span>
                </span>
              )}
              <span>Uploaded: {formatReportDate(report.uploadedAt)}</span>
            </DialogDescription>
          </div>
          <a
            href={report.cloudinaryUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "gap-1.5 shrink-0",
            )}
          >
            <ExternalLinkIcon className="size-3.5" />
            <span>Open Original</span>
          </a>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto bg-slate-100/80 p-4 dark:bg-slate-900/70">
          {isPdf ? (
            <div className="space-y-3">
              <iframe
                src={report.cloudinaryUrl}
                title={report.title}
                className="h-[68vh] w-full rounded-lg border bg-white"
              />
              <p className="text-center text-xs text-muted-foreground">
                If your browser cannot display this PDF inline, use{" "}
                <a
                  href={report.cloudinaryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-primary underline underline-offset-2"
                >
                  Open Original
                </a>{" "}
                to view or download it.
              </p>
            </div>
          ) : (
            <div className="relative mx-auto flex min-h-[360px] max-w-3xl items-center justify-center overflow-hidden rounded-lg border bg-white p-2 dark:bg-slate-950">
              <Image
                src={report.cloudinaryUrl}
                alt={report.title}
                width={1200}
                height={1600}
                unoptimized
                className="max-h-[70vh] w-auto rounded object-contain"
              />
            </div>
          )}

          {report.doctorNotes && (
            <div className="mx-auto mt-4 max-w-3xl rounded-lg border bg-card p-3.5">
              <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-primary">
                <StethoscopeIcon className="size-3.5" />
                <span>Doctor Notes</span>
              </p>
              <p className="whitespace-pre-line text-xs leading-relaxed text-foreground">
                {report.doctorNotes}
              </p>
            </div>
          )}
        </div>

        <DialogFooter className="mx-0 mb-0 rounded-b-xl border-t bg-card px-5 py-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
          <a
            href={report.cloudinaryUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(buttonVariants({ size: "sm" }), "gap-1.5")}
          >
            <ExternalLinkIcon className="size-3.5" />
            <span>Open in New Tab</span>
          </a>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
