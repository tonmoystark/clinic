"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardCheckIcon,
  EyeIcon,
  FileTextIcon,
  FolderHeartIcon,
  PhoneIcon,
  SearchIcon,
  TicketIcon,
  TicketPlusIcon,
  UserCheckIcon,
  UserPenIcon,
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
import Loader from "@/components/Loader";
import { WalkInTokenModal } from "@/components/tokens/WalkInTokenModal";
import { DirectEditPatientDialog } from "@/components/patients/DirectEditPatientDialog";
import { useBranches, useEditRequests, usePatients } from "@/hooks/queries";
import type { PatientProfileSummary } from "@/hooks/queries/types";
import { useAppStore } from "@/stores/use-app-store";
import { formatNumber } from "@/lib/i18n";
import { cn } from "@/lib/utils";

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

export default function DoctorPatientsPage() {
  const activeBranchId = useAppStore((state) => state.activeBranchId);
  const activeDate = useAppStore((state) => state.activeDate);
  const locale = useAppStore((state) => state.locale);

  const [rawSearch, setRawSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);

  const [walkInOpen, setWalkInOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<PatientProfileSummary | null>(
    null,
  );
  const [editOpen, setEditOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(rawSearch.trim());
      setPage(1);
    }, 240);
    return () => window.clearTimeout(timer);
  }, [rawSearch]);

  const { data: branchesRes } = useBranches({ date: activeDate });
  const selectedBranch =
    branchesRes?.data.find((b) => b.id === activeBranchId) ??
    branchesRes?.data[0] ??
    null;

  const {
    data: patientsRes,
    isLoading,
    isError,
    refetch,
  } = usePatients({
    search: debouncedSearch || undefined,
    page,
    limit: 20,
  });

  const { data: editRequestsRes } = useEditRequests({
    status: "PENDING",
    limit: 1,
  });

  const patients = patientsRes?.data ?? [];
  const meta = patientsRes?.meta;
  const total = meta?.total ?? patients.length;
  const totalPages = meta?.totalPages ?? 1;
  const pendingEditCount = editRequestsRes?.meta?.counts.pending ?? 0;

  if (isLoading && !patientsRes) {
    return <Loader label="Loading patient directory..." />;
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              {locale === "bn" ? "রোগী তালিকা" : "Patient Directory"}
            </h1>
            <Badge variant="secondary" className="font-mono">
              {formatNumber(total, locale)}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Search all registered and walk-in patients, update clinical
            demographics, or open full medical dossiers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/doctor/edit-requests"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "gap-1.5",
            )}
          >
            <ClipboardCheckIcon className="size-4" />
            <span>Edit Requests</span>
            {pendingEditCount > 0 && (
              <Badge
                variant="destructive"
                className="ml-0.5 h-5 px-1.5 font-mono text-[10px]"
              >
                {pendingEditCount}
              </Badge>
            )}
          </Link>

          <Button
            size="sm"
            onClick={() => setWalkInOpen(true)}
            className="gap-1.5"
          >
            <TicketPlusIcon className="size-4" />
            <span>Issue Walk-In Token</span>
          </Button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      {meta?.summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card>
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  Total Patients
                </p>
                <p className="mt-1 font-mono text-2xl font-bold">
                  {formatNumber(total, locale)}
                </p>
              </div>
              <UsersIcon className="size-5 text-primary" />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  Registered Online
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-primary">
                  {formatNumber(meta.summary.registeredCount, locale)}
                </p>
              </div>
              <UserCheckIcon className="size-5 text-primary" />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  Walk-In Profiles
                </p>
                <p className="mt-1 font-mono text-2xl font-bold">
                  {formatNumber(meta.summary.walkInCount, locale)}
                </p>
              </div>
              <TicketIcon className="size-5 text-muted-foreground" />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-muted-foreground">
                Gender Split
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-xs">
                <Badge variant="secondary">
                  M: {formatNumber(meta.summary.byGender.MALE ?? 0, locale)}
                </Badge>
                <Badge variant="secondary">
                  F: {formatNumber(meta.summary.byGender.FEMALE ?? 0, locale)}
                </Badge>
                {(meta.summary.byGender.OTHER ?? 0) > 0 && (
                  <Badge variant="secondary">
                    O: {formatNumber(meta.summary.byGender.OTHER, locale)}
                  </Badge>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative max-w-lg">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={rawSearch}
          onChange={(e) => setRawSearch(e.target.value)}
          placeholder="Search by patient name, phone number, or PT-YYYY-XXXXX..."
          className="pl-9"
        />
      </div>

      {/* Error State */}
      {isError && (
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle className="text-base text-destructive">
              Could not load patient directory
            </CardTitle>
            <CardDescription>
              Please check your connection and try again.
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* Empty State */}
      {!isError && patients.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-2 py-14 text-center">
            <UsersIcon className="size-8 text-muted-foreground" />
            <p className="font-semibold">
              {debouncedSearch
                ? `No patients matched "${debouncedSearch}"`
                : "No patients registered yet"}
            </p>
            <p className="text-sm text-muted-foreground">
              {debouncedSearch
                ? "Try searching with a different phone number, name, or patient code."
                : "Patients appear here when they sign up online or receive a walk-in token."}
            </p>
            {debouncedSearch && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRawSearch("")}
                className="mt-2"
              >
                Clear Search
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Directory Table */}
      {!isError && patients.length > 0 && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">Patient</th>
                  <th className="px-4 py-3 font-semibold">Contact</th>
                  <th className="px-4 py-3 font-semibold">Demographics</th>
                  <th className="px-4 py-3 font-semibold">Records</th>
                  <th className="px-4 py-3 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {patients.map((patient) => (
                  <tr
                    key={patient.id}
                    className="transition-colors hover:bg-muted/30"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-start gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              href={`/doctor/patients/${patient.id}`}
                              className="font-semibold text-foreground hover:text-primary hover:underline"
                            >
                              {patient.fullName}
                            </Link>
                            {patient.chronicNotes && (
                              <span
                                title={`Chronic notes: ${patient.chronicNotes}`}
                                className="inline-flex items-center text-amber-600"
                              >
                                <AlertTriangleIcon className="size-3.5" />
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs text-muted-foreground">
                              {patient.patientCode}
                            </span>
                            <Badge
                              variant="outline"
                              className="h-4 px-1.5 text-[10px]"
                            >
                              {patient.userId ? "Online" : "Walk-In"}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 font-mono text-xs">
                        <PhoneIcon className="size-3 text-muted-foreground" />
                        <span>{patient.phone}</span>
                      </span>
                      {patient.address && (
                        <p className="mt-0.5 max-w-[200px] truncate text-xs text-muted-foreground">
                          {patient.address}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium">
                        {patient.age} yrs · {formatGender(patient.gender)}
                      </p>
                      {patient.bloodGroup && (
                        <Badge
                          variant="outline"
                          className="mt-1 border-rose-200 bg-rose-50 font-mono text-[10px] text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300"
                        >
                          {patient.bloodGroup}
                        </Badge>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span
                          className="inline-flex items-center gap-1"
                          title="Total visits"
                        >
                          <TicketIcon className="size-3" />
                          <span className="font-mono">
                            {patient._count?.tokens ?? 0}
                          </span>
                        </span>
                        <span
                          className="inline-flex items-center gap-1"
                          title="Prescriptions"
                        >
                          <FileTextIcon className="size-3 text-primary" />
                          <span className="font-mono">
                            {patient._count?.prescriptions ?? 0}
                          </span>
                        </span>
                        <span
                          className="inline-flex items-center gap-1"
                          title="Medical reports"
                        >
                          <FolderHeartIcon className="size-3 text-sky-600" />
                          <span className="font-mono">
                            {patient._count?.medicalReports ?? 0}
                          </span>
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditTarget(patient);
                            setEditOpen(true);
                          }}
                          className="h-8 gap-1 px-2.5 text-xs"
                        >
                          <UserPenIcon className="size-3.5" />
                          <span>Edit</span>
                        </Button>
                        <Link
                          href={`/doctor/patients/${patient.id}`}
                          className={cn(
                            buttonVariants({ variant: "secondary", size: "sm" }),
                            "h-8 gap-1 px-2.5 text-xs",
                          )}
                        >
                          <EyeIcon className="size-3.5" />
                          <span>Dossier</span>
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Pagination */}
      {!isError && totalPages > 1 && (
        <div className="flex items-center justify-between border-t pt-4 text-sm">
          <p className="text-muted-foreground">
            Page {page} of {totalPages}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="gap-1"
            >
              <ChevronLeftIcon className="size-4" />
              <span>Previous</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="gap-1"
            >
              <span>Next</span>
              <ChevronRightIcon className="size-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Direct Edit Dialog */}
      <DirectEditPatientDialog
        patient={editTarget}
        open={editOpen}
        onOpenChange={setEditOpen}
      />

      {/* Walk-In Token Modal */}
      {selectedBranch && (
        <WalkInTokenModal
          open={walkInOpen}
          onOpenChange={setWalkInOpen}
          branchId={selectedBranch.id}
          branchName={selectedBranch.name}
          appointmentDate={activeDate}
        />
      )}
    </div>
  );
}
