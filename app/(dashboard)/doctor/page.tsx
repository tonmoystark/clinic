"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ActivityIcon,
  CheckCircle2Icon,
  ClipboardCheckIcon,
  FileTextIcon,
  MonitorIcon,
  StethoscopeIcon,
  TicketIcon,
  TicketPlusIcon,
  UsersIcon,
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
import { StaffTokenTable } from "@/components/tokens/StaffTokenTable";
import { WalkInTokenModal } from "@/components/tokens/WalkInTokenModal";
import { VisitTypeBadge } from "@/components/tokens/TokenStatusBadge";
import {
  useBranches,
  useEditRequests,
  useTokens,
  useTokenStats,
} from "@/hooks/queries";
import { useAppStore } from "@/stores/use-app-store";
import { formatNumber, formatTime12h, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export default function DoctorDashboardPage() {
  const activeBranchId = useAppStore((state) => state.activeBranchId);
  const activeDate = useAppStore((state) => state.activeDate);
  const locale = useAppStore((state) => state.locale);
  const [walkInOpen, setWalkInOpen] = useState(false);

  const { data: branchesRes } = useBranches({ date: activeDate });
  const selectedBranch =
    branchesRes?.data.find((b) => b.id === activeBranchId) ?? null;

  const { data: statsRes, isLoading: statsLoading } = useTokenStats({
    branchId: activeBranchId,
    date: activeDate,
    enabled: Boolean(activeBranchId),
  });

  const { data: inRoomRes } = useTokens({
    branchId: activeBranchId,
    date: activeDate,
    status: "IN_ROOM",
    enabled: Boolean(activeBranchId),
  });

  const { data: editRequestsRes } = useEditRequests({
    status: "PENDING",
    limit: 1,
  });

  const stats = statsRes?.data;
  const inRoomToken = inRoomRes?.data[0] ?? null;
  const pendingEditCount = editRequestsRes?.meta?.counts.pending ?? 0;

  const newOldTotal = (stats?.newCount ?? 0) + (stats?.oldCount ?? 0);
  const newPct =
    newOldTotal > 0
      ? Math.round(((stats?.newCount ?? 0) / newOldTotal) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {locale === "bn" ? "ডাক্তার কমান্ড সেন্টার" : "Doctor Command Center"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {selectedBranch
              ? `${selectedBranch.name} (${selectedBranch.city}) • ${activeDate}`
              : `Select a chamber branch in the top bar • ${activeDate}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pendingEditCount > 0 && (
            <Link
              href="/doctor/edit-requests"
              className={buttonVariants({
                variant: "outline",
                size: "sm",
                className:
                  "gap-1.5 border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100",
              })}
            >
              <ClipboardCheckIcon className="size-4" />
              <span>
                {formatNumber(pendingEditCount, locale)} Pending Edit
                {pendingEditCount === 1 ? "" : "s"}
              </span>
            </Link>
          )}

          {activeBranchId && (
            <Link
              href={`/queue-display/${activeBranchId}`}
              target="_blank"
              className={buttonVariants({
                variant: "outline",
                size: "sm",
                className: "gap-1.5",
              })}
            >
              <MonitorIcon className="size-4 text-primary" />
              <span>{t(locale, "queueDisplay")}</span>
            </Link>
          )}

          <Button
            size="sm"
            disabled={!activeBranchId}
            onClick={() => setWalkInOpen(true)}
            className="gap-1.5"
          >
            <TicketPlusIcon className="size-4" />
            <span>Walk-In Token</span>
          </Button>
        </div>
      </div>

      {/* Currently In-Room Consultation Spotlight */}
      {inRoomToken && (
        <Card className="border-amber-300 bg-amber-50/70 ring-1 ring-amber-200">
          <CardContent className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex size-12 shrink-0 flex-col items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
                <span className="text-[10px] font-medium uppercase opacity-90">
                  In Room
                </span>
                <span className="text-base font-bold leading-tight">
                  #
                  {formatNumber(inRoomToken.tokenNumber, locale, {
                    padStart: 2,
                  })}
                </span>
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-base font-semibold text-amber-950">
                    {inRoomToken.patient.fullName}
                  </p>
                  <VisitTypeBadge visitType={inRoomToken.visitType} />
                  <Badge variant="outline" className="bg-white font-mono text-xs">
                    {inRoomToken.patient.patientCode}
                  </Badge>
                </div>
                <p className="text-xs text-amber-900/80">
                  {inRoomToken.patient.age}y • {inRoomToken.patient.gender} •{" "}
                  {inRoomToken.patient.phone} • Slot{" "}
                  {formatTime12h(inRoomToken.scheduledTime, locale)}
                </p>
                {inRoomToken.chiefComplaint && (
                  <p className="text-xs text-amber-950">
                    <span className="font-medium">Chief Complaint:</span>{" "}
                    {inRoomToken.chiefComplaint}
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Link
                href={`/doctor/patients/${inRoomToken.patientId}`}
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: "bg-white",
                })}
              >
                Dossier
              </Link>
              <Link
                href={`/doctor/consult/${inRoomToken.id}`}
                className={buttonVariants({
                  size: "sm",
                  className: "gap-1.5",
                })}
              >
                <StethoscopeIcon className="size-4" />
                <span>
                  {inRoomToken.prescription
                    ? "Continue Consultation"
                    : "Start Consultation"}
                </span>
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Daily KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center justify-between">
              <span>{t(locale, "booked")}</span>
              <TicketIcon className="size-4 text-primary" />
            </CardDescription>
            <CardTitle className="text-2xl font-semibold">
              {statsLoading ? (
                <Skeleton className="h-7 w-16" />
              ) : (
                <>
                  {formatNumber(stats?.booked ?? 0, locale)}
                  <span className="text-sm font-normal text-muted-foreground">
                    /{formatNumber(stats?.dailyTokenLimit ?? 0, locale)}
                  </span>
                </>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs text-muted-foreground">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
              <div
                className={cn(
                  "h-full rounded-full transition-all",
                  (stats?.utilizationPercent ?? 0) >= 90
                    ? "bg-rose-500"
                    : "bg-primary",
                )}
                style={{ width: `${stats?.utilizationPercent ?? 0}%` }}
              />
            </div>
            <p>
              {formatNumber(stats?.onlineCount ?? 0, locale)} online •{" "}
              {formatNumber(stats?.walkInCount ?? 0, locale)} walk-in
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center justify-between">
              <span>{t(locale, "remaining")}</span>
              <ActivityIcon className="size-4 text-sky-600" />
            </CardDescription>
            <CardTitle className="text-2xl font-semibold text-primary">
              {statsLoading ? (
                <Skeleton className="h-7 w-14" />
              ) : (
                formatNumber(stats?.remaining ?? 0, locale)
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {formatNumber(stats?.upcoming ?? 0, locale)} waiting in queue
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center justify-between">
              <span>{t(locale, "checked")}</span>
              <CheckCircle2Icon className="size-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-2xl font-semibold text-emerald-700">
              {statsLoading ? (
                <Skeleton className="h-7 w-14" />
              ) : (
                formatNumber(stats?.checked ?? 0, locale)
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {formatNumber(stats?.absent ?? 0, locale)} absent •{" "}
            {formatNumber(stats?.failed ?? 0, locale)} failed
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center justify-between">
              <span>New vs. Follow-up</span>
              <UsersIcon className="size-4 text-violet-600" />
            </CardDescription>
            <CardTitle className="text-2xl font-semibold">
              {statsLoading ? (
                <Skeleton className="h-7 w-20" />
              ) : (
                <>
                  <span className="text-violet-700">
                    {formatNumber(stats?.newCount ?? 0, locale)}
                  </span>
                  <span className="mx-1 text-base font-normal text-muted-foreground">
                    /
                  </span>
                  <span className="text-slate-700">
                    {formatNumber(stats?.oldCount ?? 0, locale)}
                  </span>
                </>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs text-muted-foreground">
            <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full bg-violet-600 transition-all"
                style={{ width: `${newPct}%` }}
              />
            </div>
            <p>
              {formatNumber(newPct, locale)}% new patients
            </p>
          </CardContent>
        </Card>

        <Card className="col-span-2 lg:col-span-1">
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center justify-between">
              <span>{t(locale, "prescriptions")}</span>
              <FileTextIcon className="size-4 text-primary" />
            </CardDescription>
            <CardTitle className="text-2xl font-semibold">
              {statsLoading ? (
                <Skeleton className="h-7 w-14" />
              ) : (
                formatNumber(stats?.prescriptionsIssued ?? 0, locale)
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Issued on {activeDate}
          </CardContent>
        </Card>
      </div>

      {/* Live Actionable Token Table */}
      <StaffTokenTable
        branchId={activeBranchId}
        date={activeDate}
        role="DOCTOR_ADMIN"
        onOpenWalkIn={() => setWalkInOpen(true)}
      />

      {/* Walk-In Modal */}
      <WalkInTokenModal
        open={walkInOpen}
        onOpenChange={setWalkInOpen}
        branchId={activeBranchId}
        branchName={selectedBranch?.name}
        appointmentDate={activeDate}
      />
    </div>
  );
}
