"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  CalendarIcon,
  ClipboardCheckIcon,
  ExternalLinkIcon,
  EyeIcon,
  FileTextIcon,
  FolderHeartIcon,
  MapPinIcon,
  PhoneIcon,
  PillIcon,
  PlusIcon,
  PrinterIcon,
  StethoscopeIcon,
  TicketIcon,
  UploadCloudIcon,
  UserPenIcon,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import Loader from "@/components/Loader";
import {
  TokenStatusBadge,
  VisitTypeBadge,
} from "@/components/tokens/TokenStatusBadge";
import { DirectEditPatientDialog } from "@/components/patients/DirectEditPatientDialog";
import { PrescriptionPrintModal } from "@/components/prescriptions/PrescriptionPrintA4";
import {
  getReportTypeMeta,
  ReportUploadDropzone,
} from "@/components/reports/ReportUploadDropzone";
import { ReportPreviewModal } from "@/components/reports/ReportPreviewModal";
import { usePatientDetail } from "@/hooks/queries";
import type { MedicalReportItem, RequestStatus } from "@/hooks/queries/types";
import { useAppStore } from "@/stores/use-app-store";
import { formatNumber, formatTime12h } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const REQUEST_STATUS_STYLE: Record<RequestStatus, string> = {
  PENDING: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300",
  APPROVED: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300",
  REJECTED: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300",
};

function formatShortDate(value: string | null | undefined): string {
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

function formatGender(gender: string): string {
  switch (gender) {
    case "MALE":
      return "Male";
    case "FEMALE":
      return "Female";
    default:
      return "Other";
  }
}

export default function DoctorPatientDetailPage() {
  const params = useParams<{ id: string }>();
  const locale = useAppStore((state) => state.locale);

  const [editOpen, setEditOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [printRxId, setPrintRxId] = useState<string | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [previewReport, setPreviewReport] = useState<MedicalReportItem | null>(
    null,
  );
  const [previewOpen, setPreviewOpen] = useState(false);

  const {
    data: patientRes,
    isLoading,
    isError,
    refetch,
  } = usePatientDetail(params.id);

  const patient = patientRes?.data;
  const meta = patientRes?.meta;

  if (isLoading) {
    return <Loader label="Loading patient dossier..." />;
  }

  if (isError || !patient) {
    return (
      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle className="text-base text-destructive">
            Could not load patient dossier
          </CardTitle>
          <CardDescription>
            The patient record may not exist or you may have lost connectivity.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
          <Link
            href="/doctor/patients"
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
          >
            Back to Directory
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Action Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <Link
            href="/doctor/patients"
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              "-ml-2 h-7 gap-1 px-2 text-xs text-muted-foreground",
            )}
          >
            <ArrowLeftIcon className="size-3.5" />
            <span>Back to Patient Directory</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              {patient.fullName}
            </h1>
            <Badge
              variant="outline"
              className="border-primary/30 bg-primary/5 font-mono text-primary"
            >
              {patient.patientCode}
            </Badge>
            <VisitTypeBadge visitType={patient.visitType} />
            <Badge variant="secondary" className="text-xs">
              {patient.isWalkIn ? "Walk-In" : "Online Account"}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>
              {patient.age} yrs · {formatGender(patient.gender)}
              {patient.bloodGroup ? ` · Blood ${patient.bloodGroup}` : ""}
            </span>
            <span className="inline-flex items-center gap-1 font-mono">
              <PhoneIcon className="size-3.5" />
              <span>{patient.phone}</span>
            </span>
            {patient.address && (
              <span className="inline-flex items-center gap-1">
                <MapPinIcon className="size-3.5" />
                <span>{patient.address}</span>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setEditOpen(true)}
            className="gap-1.5"
          >
            <UserPenIcon className="size-4" />
            <span>Edit Patient Details</span>
          </Button>
          <Button
            size="sm"
            onClick={() => setUploadOpen(true)}
            className="gap-1.5"
          >
            <UploadCloudIcon className="size-4" />
            <span>Upload Report</span>
          </Button>
        </div>
      </div>

      {/* Chronic Conditions Alert Banner */}
      {patient.chronicNotes && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
          <div className="flex items-start gap-2.5">
            <AlertTriangleIcon className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="space-y-0.5">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                Chronic Conditions &amp; Allergy Alert
              </p>
              <p className="whitespace-pre-line text-sm leading-relaxed">
                {patient.chronicNotes}
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setEditOpen(true)}
            className="shrink-0 text-xs"
          >
            Update
          </Button>
        </div>
      )}

      {/* Clinical Summary Tiles */}
      {meta && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Total Visits</p>
              <p className="mt-1 font-mono text-2xl font-bold">
                {formatNumber(meta.tokenStats.total, locale)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Last visit: {formatShortDate(meta.lastVisitDate)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Checked Visits</p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-600">
                {formatNumber(meta.tokenStats.checked, locale)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {meta.tokenStats.upcoming} upcoming · {meta.tokenStats.absent}{" "}
                absent
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Prescriptions</p>
              <p className="mt-1 font-mono text-2xl font-bold text-primary">
                {formatNumber(meta.totalPrescriptions, locale)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Digital A4 Rx records
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Medical Reports</p>
              <p className="mt-1 font-mono text-2xl font-bold text-sky-600">
                {formatNumber(meta.totalReports, locale)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {meta.editRequestStats.pending > 0
                  ? `${meta.editRequestStats.pending} pending edit request(s)`
                  : "Lab, imaging & scans"}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Main Clinical Tabs */}
      <Tabs defaultValue="prescriptions" className="space-y-4">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="prescriptions" className="gap-1.5">
            <FileTextIcon className="size-4" />
            <span>Prescriptions ({patient.prescriptions.length})</span>
          </TabsTrigger>
          <TabsTrigger value="reports" className="gap-1.5">
            <FolderHeartIcon className="size-4" />
            <span>Medical Reports ({patient.medicalReports.length})</span>
          </TabsTrigger>
          <TabsTrigger value="visits" className="gap-1.5">
            <TicketIcon className="size-4" />
            <span>Visit History ({patient.tokens.length})</span>
          </TabsTrigger>
          <TabsTrigger value="requests" className="gap-1.5">
            <ClipboardCheckIcon className="size-4" />
            <span>Edit Requests ({patient.editRequests.length})</span>
          </TabsTrigger>
        </TabsList>

        {/* Prescriptions Tab */}
        <TabsContent value="prescriptions" className="space-y-3">
          {patient.prescriptions.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                No prescriptions issued for this patient yet.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-3">
              {patient.prescriptions.map((rx) => (
                <Card key={rx.id}>
                  <CardHeader className="pb-2.5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant="outline"
                            className="border-primary/30 bg-primary/5 font-mono text-primary"
                          >
                            {rx.prescriptionCode}
                          </Badge>
                          {rx.token && (
                            <Badge variant="secondary" className="font-mono">
                              Token #{String(rx.token.tokenNumber).padStart(2, "0")}
                            </Badge>
                          )}
                          <span className="text-xs text-muted-foreground">
                            {formatShortDate(
                              rx.token?.appointmentDate ?? rx.createdAt,
                            )}{" "}
                            · {rx.branch.name}
                          </span>
                        </div>
                        <CardTitle className="text-base">
                          {rx.diagnosis}
                        </CardTitle>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          size="sm"
                          onClick={() => {
                            setPrintRxId(rx.id);
                            setPrintOpen(true);
                          }}
                          className="gap-1.5"
                        >
                          <PrinterIcon className="size-4" />
                          <span>View &amp; Print A4</span>
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-2 pt-0">
                    {rx.medicines.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {rx.medicines.map((med) => (
                          <Badge
                            key={med.id}
                            variant="secondary"
                            className="gap-1 font-normal"
                          >
                            <PillIcon className="size-3 text-primary" />
                            <span className="font-medium">
                              {med.medicineName}
                            </span>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              ({med.dosage} · {med.duration})
                            </span>
                          </Badge>
                        ))}
                      </div>
                    )}
                    {rx.recommendedTests.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">
                          Advised Tests:
                        </span>{" "}
                        {rx.recommendedTests.join(", ")}
                      </p>
                    )}
                    {rx.followUpDate && (
                      <p className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                        <CalendarIcon className="size-3.5" />
                        <span>
                          Follow-up: {formatShortDate(rx.followUpDate)}
                        </span>
                      </p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Medical Reports Tab */}
        <TabsContent value="reports" className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Diagnostic scans, lab reports, and uploaded records
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setUploadOpen(true)}
              className="gap-1.5"
            >
              <PlusIcon className="size-4" />
              <span>Upload Report</span>
            </Button>
          </div>

          {patient.medicalReports.length === 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Upload First Medical Report
                </CardTitle>
                <CardDescription>
                  No diagnostic reports are attached to {patient.fullName} yet.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ReportUploadDropzone
                  patientId={patient.id}
                  allowDoctorNotes
                />
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {patient.medicalReports.map((report) => {
                const isPdf = report.fileFormat.toLowerCase() === "pdf";
                const typeMeta = getReportTypeMeta(report.reportType);

                return (
                  <Card
                    key={report.id}
                    className="flex flex-col overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewReport(report);
                        setPreviewOpen(true);
                      }}
                      className="group relative flex h-36 w-full items-center justify-center overflow-hidden border-b bg-muted/40"
                    >
                      {isPdf ? (
                        <div className="flex flex-col items-center gap-1.5 text-rose-600">
                          <FileTextIcon className="size-8" />
                          <span className="font-mono text-[10px] font-semibold uppercase">
                            PDF Report
                          </span>
                        </div>
                      ) : (
                        <Image
                          src={report.cloudinaryUrl}
                          alt={report.title}
                          fill
                          unoptimized
                          className="object-cover transition-transform group-hover:scale-105"
                        />
                      )}
                      <Badge
                        variant="outline"
                        className={cn(
                          "absolute top-2 left-2 bg-background/90 text-[10px]",
                          typeMeta.badgeClass,
                        )}
                      >
                        {typeMeta.label}
                      </Badge>
                    </button>

                    <CardHeader className="pb-2">
                      <CardTitle className="line-clamp-2 text-sm">
                        {report.title}
                      </CardTitle>
                      <p className="text-xs text-muted-foreground">
                        {report.testDate
                          ? `Test: ${formatShortDate(report.testDate)} · `
                          : ""}
                        Added {formatShortDate(report.uploadedAt)}
                      </p>
                    </CardHeader>

                    {report.doctorNotes && (
                      <CardContent className="pt-0 pb-2 text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">
                          Note:
                        </span>{" "}
                        {report.doctorNotes}
                      </CardContent>
                    )}

                    <CardFooter className="mt-auto flex gap-2 border-t pt-3">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setPreviewReport(report);
                          setPreviewOpen(true);
                        }}
                        className="flex-1 gap-1.5"
                      >
                        <EyeIcon className="size-3.5" />
                        <span>Preview</span>
                      </Button>
                      <a
                        href={report.cloudinaryUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(
                          buttonVariants({ variant: "outline", size: "icon-sm" }),
                        )}
                        aria-label={`Open ${report.title}`}
                      >
                        <ExternalLinkIcon className="size-3.5" />
                      </a>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Visits / Tokens Tab */}
        <TabsContent value="visits" className="space-y-3">
          {patient.tokens.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                No chamber visits recorded for this patient.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2.5">
              {patient.tokens.map((tItem) => (
                <Card key={tItem.id}>
                  <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary" className="font-mono">
                          #{String(tItem.tokenNumber).padStart(2, "0")}
                        </Badge>
                        <TokenStatusBadge status={tItem.status} />
                        <VisitTypeBadge visitType={tItem.visitType} />
                        <span className="text-xs text-muted-foreground">
                          {formatShortDate(tItem.appointmentDate)} ·{" "}
                          {formatTime12h(tItem.scheduledTime, locale)} ·{" "}
                          {tItem.branch.name}
                        </span>
                      </div>
                      {tItem.chiefComplaint && (
                        <p className="text-sm text-foreground">
                          {tItem.chiefComplaint}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {tItem.prescription && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setPrintRxId(tItem.prescription!.id);
                            setPrintOpen(true);
                          }}
                          className="gap-1 font-mono text-xs"
                        >
                          <PrinterIcon className="size-3.5" />
                          <span>{tItem.prescription.prescriptionCode}</span>
                        </Button>
                      )}
                      <Link
                        href={`/doctor/consult/${tItem.id}`}
                        className={cn(
                          buttonVariants({ variant: "secondary", size: "sm" }),
                          "gap-1.5 text-xs",
                        )}
                      >
                        <StethoscopeIcon className="size-3.5" />
                        <span>Consult</span>
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Edit Requests Tab */}
        <TabsContent value="requests" className="space-y-3">
          {patient.editRequests.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                No staff demographic edit requests submitted for this patient.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2.5">
              {patient.editRequests.map((req) => (
                <Card key={req.id}>
                  <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="outline"
                          className={REQUEST_STATUS_STYLE[req.status]}
                        >
                          {req.status}
                        </Badge>
                        <span className="text-muted-foreground">
                          Requested by{" "}
                          <span className="font-medium text-foreground">
                            {req.requestedBy.name}
                          </span>{" "}
                          on {formatShortDate(req.createdAt)}
                        </span>
                      </div>
                      <p className="text-sm text-foreground">{req.reason}</p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        Fields: {Object.keys(req.proposedData).join(", ")}
                      </p>
                    </div>

                    {req.status === "PENDING" && (
                      <Link
                        href="/doctor/edit-requests"
                        className={cn(
                          buttonVariants({ variant: "default", size: "sm" }),
                          "shrink-0 gap-1.5",
                        )}
                      >
                        <ClipboardCheckIcon className="size-3.5" />
                        <span>Review Request</span>
                      </Link>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Direct Edit Patient Dialog */}
      <DirectEditPatientDialog
        patient={patient}
        open={editOpen}
        onOpenChange={setEditOpen}
      />

      {/* Doctor Report Upload Dialog */}
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UploadCloudIcon className="size-4 text-primary" />
              <span>Upload Report for {patient.fullName}</span>
            </DialogTitle>
            <DialogDescription>
              Attach a lab test, scan, or previous prescription directly to{" "}
              {patient.patientCode}.
            </DialogDescription>
          </DialogHeader>
          <ReportUploadDropzone
            patientId={patient.id}
            allowDoctorNotes
            onSuccess={() => setUploadOpen(false)}
          />
        </DialogContent>
      </Dialog>

      {/* A4 Prescription Print Modal */}
      <PrescriptionPrintModal
        prescriptionId={printRxId}
        open={printOpen}
        onOpenChange={setPrintOpen}
      />

      {/* Medical Report Preview Modal */}
      <ReportPreviewModal
        report={previewReport}
        open={previewOpen}
        onOpenChange={setPreviewOpen}
      />
    </div>
  );
}
