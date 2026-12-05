"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  Building2Icon,
  CalendarIcon,
  CheckCircle2Icon,
  ClockIcon,
  ExternalLinkIcon,
  EyeIcon,
  FileTextIcon,
  FolderHeartIcon,
  PhoneIcon,
  PillIcon,
  PlayIcon,
  PlusIcon,
  PrinterIcon,
  TicketIcon,
  UploadCloudIcon,
  UserIcon,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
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
import { toast } from "@/components/ui/toast";
import Loader from "@/components/Loader";
import {
  TokenStatusBadge,
  VisitTypeBadge,
} from "@/components/tokens/TokenStatusBadge";
import { PrescriptionBuilder } from "@/components/prescriptions/PrescriptionBuilder";
import { PrescriptionPrintModal } from "@/components/prescriptions/PrescriptionPrintA4";
import {
  getReportTypeMeta,
  ReportUploadDropzone,
} from "@/components/reports/ReportUploadDropzone";
import { ReportPreviewModal } from "@/components/reports/ReportPreviewModal";
import { ApiClientError } from "@/lib/api-client";
import { formatNumber, formatTime12h } from "@/lib/i18n";
import {
  useBranches,
  usePatientDetail,
  usePrescriptionDetail,
  useTokens,
  useUpdateTokenStatus,
} from "@/hooks/queries";
import type {
  MedicalReportItem,
  PrescriptionDetail,
  TokenStatus,
} from "@/hooks/queries/types";
import { useAppStore } from "@/stores/use-app-store";
import { cn } from "@/lib/utils";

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

export default function DoctorConsultPage() {
  const params = useParams<{ tokenId: string }>();
  const router = useRouter();
  const tokenId = params.tokenId;

  const storeBranchId = useAppStore((state) => state.activeBranchId);
  const activeDate = useAppStore((state) => state.activeDate);
  const locale = useAppStore((state) => state.locale);

  const [createdRxId, setCreatedRxId] = useState<string | null>(null);
  const [printRxId, setPrintRxId] = useState<string | null>(null);
  const [printFallbackRx, setPrintFallbackRx] =
    useState<PrescriptionDetail | null>(null);
  const [printModalOpen, setPrintModalOpen] = useState(false);

  const [previewReport, setPreviewReport] = useState<MedicalReportItem | null>(
    null,
  );
  const [previewReportOpen, setPreviewReportOpen] = useState(false);
  const [uploadReportOpen, setUploadReportOpen] = useState(false);

  const { data: branchesRes, isLoading: branchesLoading } = useBranches({
    date: activeDate,
  });
  const effectiveBranchId = storeBranchId ?? branchesRes?.data[0]?.id ?? null;

  const {
    data: tokensRes,
    isLoading: tokensLoading,
    isError: tokensError,
    refetch: refetchTokens,
  } = useTokens({
    branchId: effectiveBranchId,
    date: activeDate,
    enabled: Boolean(effectiveBranchId),
  });

  const token = tokensRes?.data.find((t) => t.id === tokenId) ?? null;

  const {
    data: patientRes,
    isLoading: patientLoading,
    isError: patientError,
    refetch: refetchPatient,
  } = usePatientDetail(token?.patientId, {
    enabled: Boolean(token?.patientId),
  });

  const resolvedRxId = token?.prescription?.id ?? createdRxId ?? null;
  const { data: rxDetailRes, isLoading: rxDetailLoading } =
    usePrescriptionDetail(resolvedRxId, {
      enabled: Boolean(resolvedRxId),
    });

  const updateTokenStatus = useUpdateTokenStatus();

  const patient = patientRes?.data ?? null;
  const patientMeta = patientRes?.meta ?? null;
  const existingPrescription = rxDetailRes?.data ?? null;

  const handleStatusChange = async (
    nextStatus: TokenStatus,
    options?: { redirectAfter?: boolean },
  ) => {
    if (!token) return;
    try {
      await updateTokenStatus.mutateAsync({
        id: token.id,
        data: { status: nextStatus },
      });
      toast.add({
        title:
          nextStatus === "CHECKED"
            ? "Consultation completed"
            : nextStatus === "IN_ROOM"
              ? "Patient called into room"
              : "Token status updated",
        description: `Token #${formatNumber(token.tokenNumber, locale, { padStart: 2 })} marked as ${nextStatus.replace("_", " ")}.`,
        type: "success",
      });
      if (options?.redirectAfter) {
        router.push("/doctor");
      }
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Could not update token status.";
      toast.add({
        title: "Status update failed",
        description: msg,
        type: "error",
      });
    }
  };

  const handleOpenPrint = (rxId: string, fallback?: PrescriptionDetail | null) => {
    setPrintRxId(rxId);
    setPrintFallbackRx(fallback ?? null);
    setPrintModalOpen(true);
  };

  // Initial loading
  if (
    (branchesLoading && !branchesRes) ||
    (tokensLoading && !tokensRes) ||
    (token && patientLoading && !patientRes)
  ) {
    return <Loader label="Loading consultation workspace..." />;
  }

  // Error loading queue
  if (tokensError) {
    return (
      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle className="text-base text-destructive">
            Could not load active queue
          </CardTitle>
          <CardDescription>
            Please check your connection and try again.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => refetchTokens()}>
            Retry
          </Button>
          <Link
            href="/doctor"
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
          >
            Back to Live Queue
          </Link>
        </CardContent>
      </Card>
    );
  }

  // Token not found in active branch/date
  if (!token) {
    return (
      <Card className="mx-auto max-w-xl border-dashed">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <TicketIcon className="size-6" />
          </div>
          <CardTitle className="text-lg">
            Token not found in selected branch &amp; date
          </CardTitle>
          <CardDescription>
            Switch the branch or appointment date in the top header bar to match
            this token, or return to the Live Queue.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center gap-2">
          <Link
            href="/doctor"
            className={cn(
              buttonVariants({ variant: "default", size: "sm" }),
              "gap-1.5",
            )}
          >
            <ArrowLeftIcon className="size-4" />
            <span>Back to Live Queue</span>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Consultation Header */}
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/doctor"
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "-ml-2 h-7 gap-1 px-2 text-xs text-muted-foreground",
              )}
            >
              <ArrowLeftIcon className="size-3.5" />
              <span>Queue</span>
            </Link>
            <Badge className="bg-primary font-mono text-sm text-primary-foreground">
              Token #{formatNumber(token.tokenNumber, locale, { padStart: 2 })}
            </Badge>
            <TokenStatusBadge status={token.status} />
            <VisitTypeBadge visitType={token.visitType} />
          </div>

          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-xl font-bold tracking-tight">
              {token.patient.fullName}
            </h1>
            <span className="font-mono text-xs text-muted-foreground">
              {token.patient.patientCode}
            </span>
            <span className="text-xs text-muted-foreground">
              {token.patient.age} yrs · {formatGender(token.patient.gender)}
              {token.patient.bloodGroup ? ` · ${token.patient.bloodGroup}` : ""}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Building2Icon className="size-3.5" />
              <span>{token.branch.name}</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <ClockIcon className="size-3.5" />
              <span>Slot: {formatTime12h(token.scheduledTime, locale)}</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <PhoneIcon className="size-3.5" />
              <span className="font-mono">{token.patient.phone}</span>
            </span>
          </div>
        </div>

        {/* Status Transition Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/doctor/patients/${token.patientId}`}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "gap-1.5",
            )}
          >
            <UserIcon className="size-3.5" />
            <span>Full Profile</span>
          </Link>

          {(token.status === "UPCOMING" || token.status === "ABSENT") && (
            <Button
              size="sm"
              variant="secondary"
              disabled={updateTokenStatus.isPending}
              onClick={() => handleStatusChange("IN_ROOM")}
              className="gap-1.5"
            >
              <PlayIcon className="size-3.5" />
              <span>Call In Room</span>
            </Button>
          )}

          {token.status !== "CHECKED" && (
            <Button
              size="sm"
              disabled={updateTokenStatus.isPending}
              onClick={() =>
                handleStatusChange("CHECKED", { redirectAfter: false })
              }
              className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <CheckCircle2Icon className="size-4" />
              <span>Mark Checked</span>
            </Button>
          )}

          {token.status === "CHECKED" && (
            <Link
              href="/doctor"
              className={cn(
                buttonVariants({ variant: "default", size: "sm" }),
                "gap-1.5",
              )}
            >
              <CheckCircle2Icon className="size-4" />
              <span>Checked · Next Patient</span>
            </Link>
          )}
        </div>
      </div>

      {/* 40/60 Split-Screen Clinical Workspace */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* LEFT PANEL (40% -> 5 cols): Patient Dossier, Alerts, Timeline & Reports */}
        <div className="space-y-4 lg:col-span-5">
          {/* Chronic Condition / Allergy Alert Banner */}
          {patient?.chronicNotes && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
              <AlertTriangleIcon className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="space-y-0.5">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                  Chronic Conditions &amp; Allergy Alert
                </p>
                <p className="whitespace-pre-line text-xs leading-relaxed">
                  {patient.chronicNotes}
                </p>
              </div>
            </div>
          )}

          {/* Current Visit Chief Complaint & Patient Meta */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Current Visit &amp; Dossier</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {token.chiefComplaint && (
                <div className="rounded-lg border border-primary/20 bg-primary/5 p-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                    Patient Chief Complaint
                  </p>
                  <p className="mt-0.5 text-sm text-foreground">
                    {token.chiefComplaint}
                  </p>
                </div>
              )}

              {patientError ? (
                <div className="flex items-center justify-between rounded-md border border-destructive/30 bg-destructive/5 p-2.5 text-destructive">
                  <span>Could not load full dossier.</span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => refetchPatient()}
                  >
                    Retry
                  </Button>
                </div>
              ) : patient ? (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg border bg-muted/30 p-2">
                    <p className="font-mono text-base font-bold">
                      {patientMeta?.tokenStats.total ?? patient.tokens.length}
                    </p>
                    <p className="text-[11px] text-muted-foreground">Visits</p>
                  </div>
                  <div className="rounded-lg border bg-muted/30 p-2">
                    <p className="font-mono text-base font-bold">
                      {patientMeta?.totalPrescriptions ??
                        patient.prescriptions.length}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Prescriptions
                    </p>
                  </div>
                  <div className="rounded-lg border bg-muted/30 p-2">
                    <p className="font-mono text-base font-bold">
                      {patientMeta?.totalReports ??
                        patient.medicalReports.length}
                    </p>
                    <p className="text-[11px] text-muted-foreground">Reports</p>
                  </div>
                </div>
              ) : null}

              {patient?.address && (
                <p className="text-muted-foreground">
                  <span className="font-medium text-foreground">Address:</span>{" "}
                  {patient.address}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Tabbed Past Prescriptions, Reports & Visits */}
          {patient && (
            <Card>
              <CardContent className="pt-4">
                <Tabs defaultValue="prescriptions">
                  <TabsList className="w-full">
                    <TabsTrigger
                      value="prescriptions"
                      className="flex-1 gap-1 text-xs"
                    >
                      <FileTextIcon className="size-3.5" />
                      <span>Past Rx ({patient.prescriptions.length})</span>
                    </TabsTrigger>
                    <TabsTrigger
                      value="reports"
                      className="flex-1 gap-1 text-xs"
                    >
                      <FolderHeartIcon className="size-3.5" />
                      <span>Reports ({patient.medicalReports.length})</span>
                    </TabsTrigger>
                    <TabsTrigger
                      value="visits"
                      className="flex-1 gap-1 text-xs"
                    >
                      <CalendarIcon className="size-3.5" />
                      <span>Visits ({patient.tokens.length})</span>
                    </TabsTrigger>
                  </TabsList>

                  {/* Past Prescriptions Timeline */}
                  <TabsContent value="prescriptions" className="mt-3 space-y-2.5">
                    {patient.prescriptions.length === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        No previous prescriptions on record for this patient.
                      </p>
                    ) : (
                      <div className="max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
                        {patient.prescriptions.map((rx) => {
                          const isCurrent = rx.tokenId === token.id;
                          return (
                            <div
                              key={rx.id}
                              className={cn(
                                "space-y-2 rounded-lg border p-3 text-xs",
                                isCurrent
                                  ? "border-primary/40 bg-primary/5"
                                  : "bg-card",
                              )}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <Badge
                                      variant="outline"
                                      className="font-mono text-[10px]"
                                    >
                                      {rx.prescriptionCode}
                                    </Badge>
                                    {isCurrent && (
                                      <Badge className="text-[10px]">
                                        Current Visit
                                      </Badge>
                                    )}
                                  </div>
                                  <p className="font-semibold text-foreground">
                                    {rx.diagnosis}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {formatShortDate(
                                      rx.token?.appointmentDate ?? rx.createdAt,
                                    )}{" "}
                                    · {rx.branch.name}
                                  </p>
                                </div>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleOpenPrint(rx.id)}
                                  className="h-7 gap-1 px-2 text-[11px] shrink-0"
                                >
                                  <PrinterIcon className="size-3" />
                                  <span>A4</span>
                                </Button>
                              </div>

                              {rx.medicines.length > 0 && (
                                <ul className="space-y-1 border-t pt-2">
                                  {rx.medicines.map((med) => (
                                    <li
                                      key={med.id}
                                      className="flex items-baseline justify-between gap-2 text-[11px]"
                                    >
                                      <span className="inline-flex items-center gap-1 font-medium text-foreground">
                                        <PillIcon className="size-3 shrink-0 text-primary" />
                                        <span>{med.medicineName}</span>
                                      </span>
                                      <span className="font-mono text-muted-foreground shrink-0">
                                        {med.dosage} · {med.duration}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              )}

                              {rx.recommendedTests.length > 0 && (
                                <p className="text-[11px] text-muted-foreground">
                                  <span className="font-medium text-foreground">
                                    Tests:
                                  </span>{" "}
                                  {rx.recommendedTests.join(", ")}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </TabsContent>

                  {/* Cloudinary Diagnostic Reports */}
                  <TabsContent value="reports" className="mt-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs text-muted-foreground">
                        Diagnostic files &amp; scans
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setUploadReportOpen(true)}
                        className="h-7 gap-1 px-2 text-xs"
                      >
                        <PlusIcon className="size-3.5" />
                        <span>Upload</span>
                      </Button>
                    </div>

                    {patient.medicalReports.length === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        No medical reports uploaded for this patient yet.
                      </p>
                    ) : (
                      <div className="max-h-[500px] space-y-2 overflow-y-auto pr-1">
                        {patient.medicalReports.map((report) => {
                          const typeMeta = getReportTypeMeta(report.reportType);
                          return (
                            <div
                              key={report.id}
                              className="flex items-start justify-between gap-2 rounded-lg border p-2.5 text-xs"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Badge
                                    variant="outline"
                                    className={cn(
                                      "text-[10px]",
                                      typeMeta.badgeClass,
                                    )}
                                  >
                                    {typeMeta.label}
                                  </Badge>
                                  <Badge
                                    variant="secondary"
                                    className="font-mono text-[10px] uppercase"
                                  >
                                    {report.fileFormat}
                                  </Badge>
                                </div>
                                <p className="truncate font-semibold text-foreground">
                                  {report.title}
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                  {report.testDate
                                    ? `Test: ${formatShortDate(report.testDate)} · `
                                    : ""}
                                  Added {formatShortDate(report.uploadedAt)}
                                </p>
                                {report.doctorNotes && (
                                  <p className="line-clamp-2 text-[11px] italic text-muted-foreground">
                                    {report.doctorNotes}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => {
                                    setPreviewReport(report);
                                    setPreviewReportOpen(true);
                                  }}
                                  className="h-7 gap-1 px-2 text-[11px]"
                                >
                                  <EyeIcon className="size-3" />
                                  <span>View</span>
                                </Button>
                                <a
                                  href={report.cloudinaryUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={cn(
                                    buttonVariants({
                                      variant: "ghost",
                                      size: "icon-sm",
                                    }),
                                    "size-7",
                                  )}
                                  aria-label={`Open ${report.title}`}
                                >
                                  <ExternalLinkIcon className="size-3" />
                                </a>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </TabsContent>

                  {/* Visit History */}
                  <TabsContent value="visits" className="mt-3">
                    {patient.tokens.length === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        No past visits recorded.
                      </p>
                    ) : (
                      <div className="max-h-[500px] space-y-2 overflow-y-auto pr-1">
                        {patient.tokens.map((tItem) => (
                          <div
                            key={tItem.id}
                            className={cn(
                              "flex items-start justify-between gap-2 rounded-lg border p-2.5 text-xs",
                              tItem.id === token.id
                                ? "border-primary/40 bg-primary/5"
                                : "bg-card",
                            )}
                          >
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono font-semibold">
                                  #
                                  {String(tItem.tokenNumber).padStart(2, "0")}
                                </span>
                                <TokenStatusBadge status={tItem.status} />
                                <VisitTypeBadge visitType={tItem.visitType} />
                              </div>
                              <p className="text-[11px] text-muted-foreground">
                                {formatShortDate(tItem.appointmentDate)} ·{" "}
                                {tItem.branch.name}
                              </p>
                              {tItem.chiefComplaint && (
                                <p className="text-[11px] text-foreground">
                                  {tItem.chiefComplaint}
                                </p>
                              )}
                            </div>
                            {tItem.prescription && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  handleOpenPrint(tItem.prescription!.id)
                                }
                                className="h-7 px-2 font-mono text-[10px] text-primary"
                              >
                                {tItem.prescription.prescriptionCode}
                              </Button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          )}
        </div>

        {/* RIGHT PANEL (60% -> 7 cols): Prescription Builder */}
        <div className="lg:col-span-7">
          {resolvedRxId && rxDetailLoading && !existingPrescription ? (
            <Loader
              label="Loading existing prescription..."
              className="min-h-[360px]"
            />
          ) : (
            <PrescriptionBuilder
              tokenId={token.id}
              existingPrescription={existingPrescription}
              defaultChiefComplaint={token.chiefComplaint}
              onSaved={(saved, opts) => {
                setCreatedRxId(saved.id);
                if (opts?.print) {
                  handleOpenPrint(saved.id, saved);
                }
              }}
              onPrint={(rx) => handleOpenPrint(rx.id, rx)}
            />
          )}
        </div>
      </div>

      {/* A4 Prescription Print Modal */}
      <PrescriptionPrintModal
        prescriptionId={printRxId}
        fallbackPrescription={printFallbackRx}
        open={printModalOpen}
        onOpenChange={setPrintModalOpen}
      />

      {/* Medical Report Preview Modal */}
      <ReportPreviewModal
        report={previewReport}
        open={previewReportOpen}
        onOpenChange={setPreviewReportOpen}
      />

      {/* Doctor Report Upload Modal */}
      {patient && (
        <Dialog open={uploadReportOpen} onOpenChange={setUploadReportOpen}>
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
              onSuccess={() => setUploadReportOpen(false)}
            />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
