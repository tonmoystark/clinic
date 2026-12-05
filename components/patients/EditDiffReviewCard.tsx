"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircleIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  ClockIcon,
  ExternalLinkIcon,
  MessageSquareTextIcon,
  UserIcon,
  XCircleIcon,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { ApiClientError } from "@/lib/api-client";
import { useReviewEditRequest } from "@/hooks/queries";
import type { EditRequestItem, RequestStatus } from "@/hooks/queries/types";
import { cn } from "@/lib/utils";

const FIELD_LABELS: Record<string, string> = {
  fullName: "Full Name",
  phone: "Phone Number",
  age: "Age (Years)",
  gender: "Gender",
  bloodGroup: "Blood Group",
  address: "Address",
  chronicNotes: "Chronic Notes & Allergies",
};

const STATUS_BADGE_STYLES: Record<RequestStatus, string> = {
  PENDING:
    "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300",
  APPROVED:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300",
  REJECTED:
    "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300",
};

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Dhaka",
  }).format(date);
}

function formatFieldValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "— (empty)";
  }
  if (field === "gender") {
    if (value === "MALE") return "Male";
    if (value === "FEMALE") return "Female";
    if (value === "OTHER") return "Other";
  }
  if (field === "age") {
    return `${String(value)} yrs`;
  }
  return String(value);
}

export interface EditDiffReviewCardProps {
  request: EditRequestItem;
}

export function EditDiffReviewCard({ request }: EditDiffReviewCardProps) {
  const [reviewNote, setReviewNote] = useState("");
  const [activeDecision, setActiveDecision] = useState<
    "APPROVED" | "REJECTED" | null
  >(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const reviewMutation = useReviewEditRequest();

  const proposedEntries = Object.entries(request.proposedData ?? {});
  const patient = request.patient;
  const isPending = request.status === "PENDING";

  const handleDecision = async (decision: "APPROVED" | "REJECTED") => {
    setErrorMsg(null);
    setActiveDecision(decision);
    try {
      await reviewMutation.mutateAsync({
        id: request.id,
        data: {
          decision,
          reviewNote: reviewNote.trim() || undefined,
        },
      });
      toast.add({
        title:
          decision === "APPROVED"
            ? "Edit request approved"
            : "Edit request rejected",
        description:
          decision === "APPROVED"
            ? `Changes merged into ${patient?.fullName ?? "patient profile"}.`
            : "No changes were applied to the patient record.",
        type: decision === "APPROVED" ? "success" : "info",
      });
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Could not submit review decision.";
      setErrorMsg(msg);
      toast.add({
        title: "Review failed",
        description: msg,
        type: "error",
      });
    } finally {
      setActiveDecision(null);
    }
  };

  return (
    <Card
      className={cn(
        isPending && "border-amber-300/70 dark:border-amber-900/70",
      )}
    >
      <CardHeader className="pb-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className={STATUS_BADGE_STYLES[request.status]}
              >
                {request.status}
              </Badge>
              {patient && (
                <>
                  <Link
                    href={`/doctor/patients/${patient.id}`}
                    className="font-semibold text-foreground hover:text-primary hover:underline"
                  >
                    {patient.fullName}
                  </Link>
                  <Badge variant="secondary" className="font-mono text-[11px]">
                    {patient.patientCode}
                  </Badge>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <UserIcon className="size-3.5" />
                <span>
                  Requested by{" "}
                  <strong className="font-medium text-foreground">
                    {request.requestedBy.name}
                  </strong>
                </span>
              </span>
              <span className="inline-flex items-center gap-1">
                <ClockIcon className="size-3.5" />
                <span>{formatDateTime(request.createdAt)}</span>
              </span>
              {request.reviewedBy && request.reviewedAt && (
                <span>
                  · Reviewed by{" "}
                  <strong className="font-medium text-foreground">
                    {request.reviewedBy.name}
                  </strong>{" "}
                  ({formatDateTime(request.reviewedAt)})
                </span>
              )}
            </div>
          </div>

          {patient && (
            <Link
              href={`/doctor/patients/${patient.id}`}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "h-7 gap-1 self-start px-2.5 text-xs shrink-0",
              )}
            >
              <span>Open Dossier</span>
              <ExternalLinkIcon className="size-3" />
            </Link>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-0">
        {/* Employee Justification */}
        <div className="flex items-start gap-2 rounded-lg border bg-muted/30 px-3 py-2.5 text-xs">
          <MessageSquareTextIcon className="mt-0.5 size-4 shrink-0 text-primary" />
          <div className="space-y-0.5">
            <p className="font-semibold text-muted-foreground uppercase tracking-wider text-[10px]">
              Staff Reason
            </p>
            <p className="text-sm text-foreground">{request.reason}</p>
          </div>
        </div>

        {/* Side-by-side Current vs Proposed Diff Table */}
        <div className="overflow-hidden rounded-lg border">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/40 text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="w-1/4 px-3 py-2 font-semibold">Field</th>
                  <th className="w-[35%] px-3 py-2 font-semibold">
                    {request.status === "APPROVED"
                      ? "Current Record (Merged)"
                      : "Current Value"}
                  </th>
                  <th className="w-8 px-1 py-2 text-center" aria-hidden="true" />
                  <th className="w-[35%] px-3 py-2 font-semibold">
                    Proposed Value
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {proposedEntries.map(([field, proposedValue]) => {
                  const currentValue = patient
                    ? (patient as Record<string, unknown>)[field]
                    : undefined;
                  const formattedCurrent = formatFieldValue(field, currentValue);
                  const formattedProposed = formatFieldValue(
                    field,
                    proposedValue,
                  );

                  return (
                    <tr key={field} className="align-top">
                      <td className="px-3 py-2.5 font-medium text-foreground">
                        {FIELD_LABELS[field] ?? field}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={cn(
                            "inline-block rounded px-1.5 py-0.5 whitespace-pre-line",
                            isPending
                              ? "bg-rose-50 text-rose-800 line-through decoration-rose-400/70 dark:bg-rose-950/50 dark:text-rose-200"
                              : "text-muted-foreground",
                          )}
                        >
                          {formattedCurrent}
                        </span>
                      </td>
                      <td className="px-1 py-2.5 text-center text-muted-foreground">
                        <ArrowRightIcon className="mx-auto size-3.5" />
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={cn(
                            "inline-block rounded px-1.5 py-0.5 font-medium whitespace-pre-line",
                            request.status === "REJECTED"
                              ? "bg-muted text-muted-foreground line-through"
                              : "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200",
                          )}
                        >
                          {formattedProposed}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Inline Error */}
        {errorMsg && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
            <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </CardContent>

      {/* Review Action Footer (Pending only) */}
      {isPending && (
        <CardFooter className="flex flex-col gap-3 border-t bg-muted/20 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <Input
            value={reviewNote}
            disabled={reviewMutation.isPending}
            onChange={(e) => setReviewNote(e.target.value)}
            placeholder="Optional audit note (e.g. verified via NID / patient phone)..."
            maxLength={500}
            className="h-8 bg-background text-xs sm:max-w-md"
          />

          <div className="flex items-center justify-end gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={reviewMutation.isPending}
              onClick={() => handleDecision("REJECTED")}
              className="gap-1.5 border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/60"
            >
              <XCircleIcon className="size-4" />
              <span>
                {activeDecision === "REJECTED" ? "Rejecting..." : "Reject"}
              </span>
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={reviewMutation.isPending}
              onClick={() => handleDecision("APPROVED")}
              className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <CheckCircle2Icon className="size-4" />
              <span>
                {activeDecision === "APPROVED"
                  ? "Approving..."
                  : "Approve & Merge"}
              </span>
            </Button>
          </div>
        </CardFooter>
      )}
    </Card>
  );
}
