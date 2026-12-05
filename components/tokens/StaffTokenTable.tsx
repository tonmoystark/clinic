"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRightLeftIcon,
  CheckIcon,
  ClockIcon,
  DoorOpenIcon,
  FileTextIcon,
  PhoneIcon,
  RotateCcwIcon,
  StethoscopeIcon,
  UserXIcon,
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
import { ShiftBranchModal } from "@/components/tokens/ShiftBranchModal";
import { toast } from "@/components/ui/toast";
import { ApiClientError } from "@/lib/api-client";
import { useTokens, useUpdateTokenStatus } from "@/hooks/queries";
import { useAppStore } from "@/stores/use-app-store";
import {
  formatNumber,
  formatTime12h,
  t,
  TOKEN_STATUS_LABELS,
} from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { StaffTokenItem, TokenStatus } from "@/hooks/queries/types";

type StatusFilter = "ALL" | TokenStatus;

interface StaffTokenTableProps {
  branchId: string | null | undefined;
  date: string;
  role: "DOCTOR_ADMIN" | "EMPLOYEE";
  onOpenWalkIn?: () => void;
}

export function StaffTokenTable({
  branchId,
  date,
  role,
  onOpenWalkIn,
}: StaffTokenTableProps) {
  const locale = useAppStore((state) => state.locale);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [shiftToken, setShiftToken] = useState<StaffTokenItem | null>(null);
  const [pendingTokenId, setPendingTokenId] = useState<string | null>(null);

  const updateStatus = useUpdateTokenStatus();

  const {
    data: tokensRes,
    isLoading,
    isError,
    refetch,
  } = useTokens({
    branchId,
    date,
    status: statusFilter === "ALL" ? undefined : statusFilter,
  });

  const tokens = tokensRes?.data ?? [];
  const meta = tokensRes?.meta;
  const counts = meta?.counts;
  const rolePrefix = role === "DOCTOR_ADMIN" ? "/doctor" : "/employee";

  const nextUpcomingId =
    tokens.find((tok) => tok.status === "UPCOMING")?.id ?? null;

  const handleStatusChange = async (
    token: StaffTokenItem,
    nextStatus: TokenStatus,
  ) => {
    setPendingTokenId(token.id);
    try {
      await updateStatus.mutateAsync({
        id: token.id,
        data: { status: nextStatus },
      });
      toast.add({
        title: `Token #${token.tokenNumber} → ${TOKEN_STATUS_LABELS[locale][nextStatus]}`,
        description: token.patient.fullName,
        type: "success",
      });
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : "Could not update token status.";
      toast.add({
        title: "Status update failed",
        description: msg,
        type: "error",
      });
    } finally {
      setPendingTokenId(null);
    }
  };

  if (!branchId) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t(locale, "liveQueue")}</CardTitle>
          <CardDescription>
            Select a chamber branch in the top header to view and manage the
            daily queue.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const totalCount = counts
    ? counts.upcoming +
      counts.inRoom +
      counts.checked +
      counts.absent +
      counts.failed
    : tokens.length;

  const filterTabs: Array<{
    key: StatusFilter;
    label: string;
    count: number;
  }> = [
    { key: "ALL", label: "All", count: totalCount },
    {
      key: "UPCOMING",
      label: TOKEN_STATUS_LABELS[locale].UPCOMING,
      count: counts?.upcoming ?? 0,
    },
    {
      key: "IN_ROOM",
      label: TOKEN_STATUS_LABELS[locale].IN_ROOM,
      count: counts?.inRoom ?? 0,
    },
    {
      key: "CHECKED",
      label: TOKEN_STATUS_LABELS[locale].CHECKED,
      count: counts?.checked ?? 0,
    },
    {
      key: "ABSENT",
      label: TOKEN_STATUS_LABELS[locale].ABSENT,
      count: counts?.absent ?? 0,
    },
    {
      key: "FAILED",
      label: TOKEN_STATUS_LABELS[locale].FAILED,
      count: counts?.failed ?? 0,
    },
  ];

  return (
    <>
      <Card>
        <CardHeader className="gap-3 border-b border-border pb-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">
                {meta?.branchName
                  ? `${meta.branchName} — ${t(locale, "liveQueue")}`
                  : t(locale, "liveQueue")}
              </CardTitle>
              <CardDescription>
                {date}
                {meta?.scheduleForDate?.isActive
                  ? ` • Chamber ${formatTime12h(meta.scheduleForDate.startTime, locale)} – ${formatTime12h(meta.scheduleForDate.endTime, locale)}`
                  : " • No active schedule for this date"}
              </CardDescription>
            </div>

            {meta && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge
                  variant="secondary"
                  className="bg-primary/10 text-primary"
                >
                  {formatNumber(meta.bookedCount, locale)} /{" "}
                  {formatNumber(meta.dailyTokenLimit, locale)} booked
                </Badge>
                <Badge variant="outline">
                  {formatNumber(meta.remainingTokens, locale)} left
                </Badge>
              </div>
            )}
          </div>

          {/* Status Filter Strip */}
          <div className="flex flex-wrap items-center gap-1.5">
            {filterTabs.map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-[10px] font-semibold",
                      active
                        ? "bg-primary-foreground/20 text-primary-foreground"
                        : "bg-muted text-foreground",
                    )}
                  >
                    {formatNumber(tab.count, locale)}
                  </span>
                </button>
              );
            })}
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-3 p-4">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-16 w-full rounded-xl" />
              ))}
            </div>
          ) : isError ? (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
              <p className="text-sm text-destructive">
                Failed to load live queue tokens.
              </p>
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          ) : tokens.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
              <p className="text-sm font-medium text-foreground">
                No tokens found for this filter
              </p>
              <p className="text-xs text-muted-foreground">
                {statusFilter === "ALL"
                  ? "No patients have booked for this branch and date yet."
                  : `No tokens currently in ${statusFilter} status.`}
              </p>
              {statusFilter === "ALL" && onOpenWalkIn && (
                <Button
                  type="button"
                  size="sm"
                  className="mt-2"
                  onClick={onOpenWalkIn}
                >
                  Issue Walk-In Token
                </Button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-border">
              {tokens.map((token) => {
                const isInRoom = token.status === "IN_ROOM";
                const isBusy = pendingTokenId === token.id;

                return (
                  <div
                    key={token.id}
                    className={cn(
                      "flex flex-col gap-3 px-4 py-3.5 transition-colors lg:flex-row lg:items-center lg:justify-between",
                      isInRoom && "bg-amber-50/60 ring-1 ring-inset ring-amber-300",
                      token.status === "FAILED" && "opacity-60",
                    )}
                  >
                    {/* Token # + Patient Details */}
                    <div className="flex min-w-0 items-start gap-3">
                      <div
                        className={cn(
                          "flex size-12 shrink-0 flex-col items-center justify-center rounded-xl border text-center",
                          isInRoom
                            ? "border-amber-300 bg-amber-100 text-amber-900"
                            : "border-primary/20 bg-primary/10 text-primary",
                        )}
                      >
                        <span className="text-sm font-bold leading-none">
                          #
                          {formatNumber(token.tokenNumber, locale, {
                            padStart: 2,
                          })}
                        </span>
                        <span className="mt-1 flex items-center gap-0.5 text-[10px] leading-none opacity-80">
                          <ClockIcon className="size-2.5" />
                          {token.scheduledTime ?? "—"}
                        </span>
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`${rolePrefix}/patients/${token.patientId}`}
                            className="truncate text-sm font-semibold text-foreground hover:text-primary hover:underline"
                          >
                            {token.patient.fullName}
                          </Link>
                          <VisitTypeBadge visitType={token.visitType} />
                          <Badge
                            variant="outline"
                            className="text-[10px] uppercase"
                          >
                            {token.source === "WALK_IN" ? "Walk-In" : "Online"}
                          </Badge>
                          <TokenStatusBadge
                            status={token.status}
                            isNextInLine={token.id === nextUpcomingId}
                            className="text-[11px]"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                          <span className="font-mono">
                            {token.patient.patientCode}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <PhoneIcon className="size-3" />
                            {token.patient.phone}
                          </span>
                          <span>
                            {token.patient.age}y • {token.patient.gender}
                          </span>
                          <span>
                            Est. {formatTime12h(token.scheduledTime, locale)}
                          </span>
                        </div>

                        {token.chiefComplaint && (
                          <p className="line-clamp-1 text-xs text-foreground/80">
                            <span className="font-medium text-muted-foreground">
                              Complaint:
                            </span>{" "}
                            {token.chiefComplaint}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Action Controls */}
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {token.status === "UPCOMING" && (
                        <>
                          <Button
                            type="button"
                            size="xs"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(token, "IN_ROOM")}
                            className="gap-1"
                          >
                            <DoorOpenIcon className="size-3.5" />
                            Call In
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(token, "ABSENT")}
                            className="gap-1"
                          >
                            <UserXIcon className="size-3.5" />
                            Absent
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            disabled={isBusy}
                            onClick={() => setShiftToken(token)}
                            className="gap-1"
                          >
                            <ArrowRightLeftIcon className="size-3.5" />
                            Shift
                          </Button>
                        </>
                      )}

                      {token.status === "IN_ROOM" && (
                        <>
                          {role === "DOCTOR_ADMIN" && (
                            <Link
                              href={`/doctor/consult/${token.id}`}
                              className={buttonVariants({
                                size: "xs",
                                className: "gap-1",
                              })}
                            >
                              <StethoscopeIcon className="size-3.5" />
                              {token.prescription
                                ? "Open Consult"
                                : "Start Consult"}
                            </Link>
                          )}
                          <Button
                            type="button"
                            variant={
                              role === "DOCTOR_ADMIN" ? "outline" : "default"
                            }
                            size="xs"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(token, "CHECKED")}
                            className="gap-1"
                          >
                            <CheckIcon className="size-3.5" />
                            Mark Checked
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(token, "ABSENT")}
                            className="gap-1"
                          >
                            <UserXIcon className="size-3.5" />
                            Absent
                          </Button>
                        </>
                      )}

                      {token.status === "CHECKED" &&
                        role === "DOCTOR_ADMIN" && (
                          <Link
                            href={`/doctor/consult/${token.id}`}
                            className={buttonVariants({
                              variant: "outline",
                              size: "xs",
                              className: "gap-1",
                            })}
                          >
                            <FileTextIcon className="size-3.5" />
                            {token.prescription
                              ? token.prescription.prescriptionCode
                              : "Write Rx"}
                          </Link>
                        )}

                      {token.status === "ABSENT" && (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            disabled={isBusy}
                            onClick={() =>
                              handleStatusChange(token, "UPCOMING")
                            }
                            className="gap-1"
                          >
                            <RotateCcwIcon className="size-3.5" />
                            Restore
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(token, "IN_ROOM")}
                            className="gap-1"
                          >
                            <DoorOpenIcon className="size-3.5" />
                            Call In
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <ShiftBranchModal
        token={shiftToken}
        open={Boolean(shiftToken)}
        onOpenChange={(open) => {
          if (!open) setShiftToken(null);
        }}
      />
    </>
  );
}
