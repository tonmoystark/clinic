"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ClipboardListIcon,
  EyeIcon,
  FilePenLineIcon,
  PhoneIcon,
  SearchIcon,
  TicketPlusIcon,
  UsersIcon,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { VisitTypeBadge } from "@/components/tokens/TokenStatusBadge";
import { WalkInTokenModal } from "@/components/tokens/WalkInTokenModal";
import { EditRequestModal } from "@/components/patients/EditRequestModal";
import { useBranches, useEditRequests, usePatients } from "@/hooks/queries";
import { useAppStore } from "@/stores/use-app-store";
import { formatNumber } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type {
  PatientProfileSummary,
  RequestStatus,
} from "@/hooks/queries/types";

type PageView = "directory" | "requests";
type RequestFilter = "ALL" | RequestStatus;

const REQUEST_STATUS_STYLE: Record<RequestStatus, string> = {
  PENDING: "bg-amber-50 text-amber-800 border-amber-300",
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200",
};

export default function EmployeePatientsPage() {
  const activeBranchId = useAppStore((state) => state.activeBranchId);
  const activeDate = useAppStore((state) => state.activeDate);
  const locale = useAppStore((state) => state.locale);

  const [view, setView] = useState<PageView>("directory");
  const [rawSearch, setRawSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);

  const [requestStatus, setRequestStatus] = useState<RequestFilter>("ALL");
  const [requestPage, setRequestPage] = useState(1);

  const [walkInOpen, setWalkInOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<PatientProfileSummary | null>(
    null,
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(rawSearch.trim());
      setPage(1);
    }, 220);
    return () => clearTimeout(timer);
  }, [rawSearch]);

  const { data: branchesRes } = useBranches({ date: activeDate });
  const selectedBranch =
    branchesRes?.data.find((b) => b.id === activeBranchId) ?? null;

  const {
    data: patientsRes,
    isLoading: patientsLoading,
    isError: patientsError,
    refetch: refetchPatients,
  } = usePatients({
    search: debouncedSearch || undefined,
    page,
    limit: 20,
    enabled: view === "directory",
  });

  const {
    data: requestsRes,
    isLoading: requestsLoading,
    isError: requestsError,
    refetch: refetchRequests,
  } = useEditRequests({
    status: requestStatus === "ALL" ? undefined : requestStatus,
    page: requestPage,
    limit: 20,
  });

  const patients = patientsRes?.data ?? [];
  const patientsMeta = patientsRes?.meta;

  const requests = requestsRes?.data ?? [];
  const requestsMeta = requestsRes?.meta;
  const reqCounts = requestsMeta?.counts ?? {
    pending: 0,
    approved: 0,
    rejected: 0,
    all: 0,
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {locale === "bn" ? "রোগী অনুসন্ধান ও অনুরোধ" : "Patients Directory"}
          </h1>
          <p className="text-sm text-muted-foreground">
            Look up patient records, register walk-ins, and submit supervised
            demographic edit requests for Doctor approval.
          </p>
        </div>

        <Button
          size="sm"
          disabled={!activeBranchId}
          onClick={() => setWalkInOpen(true)}
          className="gap-1.5"
        >
          <TicketPlusIcon className="size-4" />
          <span>New Walk-In / Token</span>
        </Button>
      </div>

      {/* View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-card p-1">
          <button
            type="button"
            onClick={() => setView("directory")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              view === "directory"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <UsersIcon className="size-3.5" />
            <span>Patient Directory</span>
          </button>
          <button
            type="button"
            onClick={() => setView("requests")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              view === "requests"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <ClipboardListIcon className="size-3.5" />
            <span>My Edit Requests</span>
            {reqCounts.pending > 0 && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                  view === "requests"
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-amber-100 text-amber-800",
                )}
              >
                {formatNumber(reqCounts.pending, locale)}
              </span>
            )}
          </button>
        </div>

        {view === "directory" && (
          <div className="relative w-full sm:w-72">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={rawSearch}
              onChange={(e) => setRawSearch(e.target.value)}
              placeholder="Search name, phone, or PT-2026-..."
              className="pl-8"
            />
          </div>
        )}
      </div>

      {/* TAB 1: DIRECTORY */}
      {view === "directory" && (
        <>
          {patientsMeta && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="secondary">
                Total: {formatNumber(patientsMeta.total, locale)}
              </Badge>
              <Badge variant="outline">
                Walk-In:{" "}
                {formatNumber(patientsMeta.summary.walkInCount, locale)}
              </Badge>
              <Badge variant="outline">
                Portal Accounts:{" "}
                {formatNumber(patientsMeta.summary.registeredCount, locale)}
              </Badge>
            </div>
          )}

          {patientsError && (
            <Card className="border-destructive/30">
              <CardHeader>
                <CardTitle className="text-base text-destructive">
                  Failed to load patients
                </CardTitle>
              </CardHeader>
              <CardFooter>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => refetchPatients()}
                >
                  Retry
                </Button>
              </CardFooter>
            </Card>
          )}

          {patientsLoading && (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-18 w-full rounded-xl" />
              ))}
            </div>
          )}

          {!patientsLoading && !patientsError && patients.length === 0 && (
            <Card className="border-dashed">
              <CardHeader className="items-center py-10 text-center">
                <CardTitle className="text-base">No patients found</CardTitle>
                <CardDescription>
                  {debouncedSearch
                    ? `No records matched "${debouncedSearch}".`
                    : "Register a walk-in patient to get started."}
                </CardDescription>
              </CardHeader>
            </Card>
          )}

          {!patientsLoading && !patientsError && patients.length > 0 && (
            <Card>
              <CardContent className="divide-y divide-border p-0">
                {patients.map((patient) => (
                  <div
                    key={patient.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/employee/patients/${patient.id}`}
                          className="font-semibold text-foreground hover:text-primary hover:underline"
                        >
                          {patient.fullName}
                        </Link>
                        <Badge variant="outline" className="font-mono text-[11px]">
                          {patient.patientCode}
                        </Badge>
                        {patient.visitType && (
                          <VisitTypeBadge visitType={patient.visitType} />
                        )}
                        {patient.isWalkIn && (
                          <Badge
                            variant="secondary"
                            className="text-[10px]"
                          >
                            Walk-In
                          </Badge>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <PhoneIcon className="size-3.5" />
                          {patient.phone}
                        </span>
                        <span>
                          {patient.age}y • {patient.gender}
                        </span>
                        {patient.bloodGroup && (
                          <span>Blood: {patient.bloodGroup}</span>
                        )}
                        <span>
                          Visits:{" "}
                          <strong className="text-foreground">
                            {formatNumber(patient.checkedVisitsCount ?? 0, locale)}
                          </strong>
                        </span>
                        <span>
                          Reports:{" "}
                          <strong className="text-foreground">
                            {formatNumber(
                              patient._count?.medicalReports ?? 0,
                              locale,
                            )}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Link
                        href={`/employee/patients/${patient.id}`}
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                          className: "gap-1.5",
                        })}
                      >
                        <EyeIcon className="size-3.5" />
                        Dossier
                      </Link>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setEditTarget(patient)}
                        className="gap-1.5"
                      >
                        <FilePenLineIcon className="size-3.5" />
                        Request Edit
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>

              {patientsMeta && patientsMeta.totalPages > 1 && (
                <CardFooter className="justify-between border-t border-border py-3 text-xs text-muted-foreground">
                  <span>
                    Page {formatNumber(patientsMeta.page, locale)} of{" "}
                    {formatNumber(patientsMeta.totalPages, locale)}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(p - 1, 1))}
                    >
                      Previous
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      disabled={page >= patientsMeta.totalPages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </CardFooter>
              )}
            </Card>
          )}
        </>
      )}

      {/* TAB 2: MY SUBMITTED EDIT REQUESTS */}
      {view === "requests" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: "ALL", label: "All", count: reqCounts.all },
                { key: "PENDING", label: "Pending", count: reqCounts.pending },
                {
                  key: "APPROVED",
                  label: "Approved",
                  count: reqCounts.approved,
                },
                {
                  key: "REJECTED",
                  label: "Rejected",
                  count: reqCounts.rejected,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setRequestStatus(tab.key);
                  setRequestPage(1);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                  requestStatus === tab.key
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                <span>{tab.label}</span>
                <span className="rounded-full bg-black/10 px-1.5 text-[10px]">
                  {formatNumber(tab.count, locale)}
                </span>
              </button>
            ))}
          </div>

          {requestsError && (
            <Card className="border-destructive/30">
              <CardHeader>
                <CardTitle className="text-base text-destructive">
                  Failed to load edit requests
                </CardTitle>
              </CardHeader>
              <CardFooter>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => refetchRequests()}
                >
                  Retry
                </Button>
              </CardFooter>
            </Card>
          )}

          {requestsLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-24 w-full rounded-xl" />
              ))}
            </div>
          ) : requests.length === 0 ? (
            <Card className="border-dashed">
              <CardHeader className="items-center py-10 text-center">
                <CardTitle className="text-base">
                  No edit requests found
                </CardTitle>
                <CardDescription>
                  Requests you submit from the patient directory will appear
                  here with live approval status.
                </CardDescription>
              </CardHeader>
            </Card>
          ) : (
            <div className="space-y-3">
              {requests.map((req) => (
                <Card key={req.id}>
                  <CardContent className="space-y-2.5 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {req.patient && (
                          <Link
                            href={`/employee/patients/${req.patient.id}`}
                            className="font-semibold text-foreground hover:text-primary hover:underline"
                          >
                            {req.patient.fullName}
                          </Link>
                        )}
                        {req.patient && (
                          <Badge variant="outline" className="font-mono text-xs">
                            {req.patient.patientCode}
                          </Badge>
                        )}
                        <Badge
                          variant="outline"
                          className={cn(
                            "border text-[11px]",
                            REQUEST_STATUS_STYLE[req.status],
                          )}
                        >
                          {req.status}
                        </Badge>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {new Date(req.createdAt).toLocaleString()}
                      </span>
                    </div>

                    <p className="text-xs text-foreground">
                      <span className="font-medium text-muted-foreground">
                        Reason:
                      </span>{" "}
                      {req.reason}
                    </p>

                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(req.proposedData).map(([field, val]) => (
                        <Badge
                          key={field}
                          variant="secondary"
                          className="font-mono text-[11px]"
                        >
                          {field}: {String(val ?? "—")}
                        </Badge>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      <WalkInTokenModal
        open={walkInOpen}
        onOpenChange={setWalkInOpen}
        branchId={activeBranchId}
        branchName={selectedBranch?.name}
        appointmentDate={activeDate}
      />
      <EditRequestModal
        patient={editTarget}
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null);
        }}
      />
    </div>
  );
}
