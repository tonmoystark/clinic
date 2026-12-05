"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ExternalLinkIcon,
  FilePenLineIcon,
  FileTextIcon,
  FolderHeartIcon,
  MapPinIcon,
  PhoneIcon,
  TicketIcon,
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  TokenStatusBadge,
  VisitTypeBadge,
} from "@/components/tokens/TokenStatusBadge";
import { EditRequestModal } from "@/components/patients/EditRequestModal";
import { usePatientDetail } from "@/hooks/queries";
import { useAppStore } from "@/stores/use-app-store";
import { formatNumber, formatTime12h } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { RequestStatus } from "@/hooks/queries/types";

const REQUEST_STATUS_STYLE: Record<RequestStatus, string> = {
  PENDING: "bg-amber-50 text-amber-800 border-amber-300",
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200",
};

export default function EmployeePatientDossierPage() {
  const params = useParams<{ id: string }>();
  const locale = useAppStore((state) => state.locale);
  const [editModalOpen, setEditModalOpen] = useState(false);

  const {
    data: patientRes,
    isLoading,
    isError,
    refetch,
  } = usePatientDetail(params.id);

  const patient = patientRes?.data;
  const meta = patientRes?.meta;

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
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
          <Link
            href="/employee/patients"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Back to Directory
          </Link>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Link
            href="/employee/patients"
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary"
          >
            <ArrowLeftIcon className="size-3.5" />
            Back to Patients Directory
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              {patient.fullName}
            </h1>
            <Badge variant="outline" className="font-mono text-xs">
              {patient.patientCode}
            </Badge>
            <VisitTypeBadge visitType={patient.visitType} />
            {patient.isWalkIn && <Badge variant="secondary">Walk-In</Badge>}
          </div>
        </div>

        <Button
          size="sm"
          onClick={() => setEditModalOpen(true)}
          className="gap-1.5"
        >
          <FilePenLineIcon className="size-4" />
          <span>Request Data Edit</span>
        </Button>
      </div>

      {/* Chronic / Allergy Alert Banner */}
      {patient.chronicNotes && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Chronic Notes &amp; Allergies</p>
            <p className="text-xs text-amber-900">{patient.chronicNotes}</p>
          </div>
        </div>
      )}

      {/* Read-Only Demographics & Visit Summary */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">
              Demographics (Read-Only)
            </CardTitle>
            <CardDescription>
              Employees cannot directly modify patient personal fields. Use
              &ldquo;Request Data Edit&rdquo; to propose corrections.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
            <div>
              <p className="text-xs text-muted-foreground">Phone</p>
              <p className="flex items-center gap-1 font-medium">
                <PhoneIcon className="size-3.5 text-primary" />
                {patient.phone}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Age &amp; Gender</p>
              <p className="font-medium">
                {formatNumber(patient.age, locale)} yrs • {patient.gender}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Blood Group</p>
              <p className="font-medium">{patient.bloodGroup ?? "—"}</p>
            </div>
            <div className="col-span-2 sm:col-span-3">
              <p className="text-xs text-muted-foreground">Address</p>
              <p className="flex items-center gap-1 font-medium">
                <MapPinIcon className="size-3.5 text-muted-foreground" />
                {patient.address ?? "Not provided"}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Visit Summary</CardTitle>
            <CardDescription>
              Last completed visit: {meta?.lastVisitDate ?? "None yet"}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg border border-border bg-muted/30 p-2.5">
              <p className="text-xs text-muted-foreground">Checked Visits</p>
              <p className="text-lg font-semibold text-emerald-700">
                {formatNumber(meta?.tokenStats.checked ?? 0, locale)}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-2.5">
              <p className="text-xs text-muted-foreground">Upcoming</p>
              <p className="text-lg font-semibold text-sky-700">
                {formatNumber(meta?.tokenStats.upcoming ?? 0, locale)}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-2.5">
              <p className="text-xs text-muted-foreground">Total Tokens</p>
              <p className="text-lg font-semibold">
                {formatNumber(meta?.tokenStats.total ?? 0, locale)}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-2.5">
              <p className="text-xs text-muted-foreground">Reports</p>
              <p className="text-lg font-semibold text-primary">
                {formatNumber(meta?.totalReports ?? 0, locale)}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Token / Visit History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <TicketIcon className="size-4 text-primary" />
            <span>Visit &amp; Token History</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {patient.tokens.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No appointment tokens recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {patient.tokens.map((tok) => (
                <div
                  key={tok.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">
                        Token #
                        {formatNumber(tok.tokenNumber, locale, { padStart: 2 })}
                      </span>
                      <TokenStatusBadge status={tok.status} />
                      <VisitTypeBadge visitType={tok.visitType} />
                      <Badge variant="outline" className="text-[10px]">
                        {tok.source === "WALK_IN" ? "Walk-In" : "Online"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {tok.branch.name} • {tok.appointmentDate.slice(0, 10)} •{" "}
                      {formatTime12h(tok.scheduledTime, locale)}
                    </p>
                    {tok.chiefComplaint && (
                      <p className="text-xs text-foreground/80">
                        Complaint: {tok.chiefComplaint}
                      </p>
                    )}
                  </div>
                  {tok.prescription && (
                    <Badge variant="secondary" className="gap-1 font-mono text-xs">
                      <FileTextIcon className="size-3" />
                      {tok.prescription.prescriptionCode}
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Diagnostic Reports (Read-Only Viewer for Employee) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FolderHeartIcon className="size-4 text-primary" />
            <span>Diagnostic Reports (View Only)</span>
          </CardTitle>
          <CardDescription>
            Reports uploaded by the patient or doctor.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {patient.medicalReports.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No diagnostic reports uploaded for this patient.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {patient.medicalReports.map((report) => (
                <div
                  key={report.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-border p-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-medium">
                        {report.title}
                      </p>
                      <Badge variant="secondary" className="text-[10px]">
                        {report.reportType}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="font-mono text-[10px] uppercase"
                      >
                        {report.fileFormat}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {report.testDate
                        ? `Test date: ${report.testDate.slice(0, 10)}`
                        : `Uploaded: ${report.uploadedAt.slice(0, 10)}`}
                    </p>
                    {report.doctorNotes && (
                      <p className="text-xs text-foreground/80">
                        Doctor note: {report.doctorNotes}
                      </p>
                    )}
                  </div>
                  <a
                    href={report.cloudinaryUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonVariants({
                      variant: "outline",
                      size: "xs",
                      className: "shrink-0 gap-1",
                    })}
                  >
                    <span>Open</span>
                    <ExternalLinkIcon className="size-3" />
                  </a>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit Requests History */}
      {patient.editRequests.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Demographic Edit Requests
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border">
            {patient.editRequests.map((req) => (
              <div key={req.id} className="space-y-1.5 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant="outline"
                      className={cn(
                        "border text-[11px]",
                        REQUEST_STATUS_STYLE[req.status],
                      )}
                    >
                      {req.status}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      Requested by {req.requestedBy.name}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {new Date(req.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="text-xs text-foreground">{req.reason}</p>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(req.proposedData).map(([k, v]) => (
                    <Badge
                      key={k}
                      variant="secondary"
                      className="font-mono text-[10px]"
                    >
                      {k}: {String(v ?? "—")}
                    </Badge>
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <EditRequestModal
        patient={patient}
        open={editModalOpen}
        onOpenChange={setEditModalOpen}
      />
    </div>
  );
}
