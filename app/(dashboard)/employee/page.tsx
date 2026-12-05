"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ActivityIcon,
  CheckCircle2Icon,
  CheckIcon,
  DoorOpenIcon,
  MonitorIcon,
  PhoneIcon,
  TicketIcon,
  TicketPlusIcon,
  UsersIcon,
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
import { StaffTokenTable } from "@/components/tokens/StaffTokenTable";
import { WalkInTokenModal } from "@/components/tokens/WalkInTokenModal";
import { VisitTypeBadge } from "@/components/tokens/TokenStatusBadge";
import { toast } from "@/components/ui/toast";
import { ApiClientError } from "@/lib/api-client";
import {
  useBranches,
  useTokens,
  useTokenStats,
  useUpdateTokenStatus,
} from "@/hooks/queries";
import { useAppStore } from "@/stores/use-app-store";
import { formatNumber, formatTime12h, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { StaffTokenItem, TokenStatus } from "@/hooks/queries/types";

export default function EmployeeDashboardPage() {
  const activeBranchId = useAppStore((state) => state.activeBranchId);
  const activeDate = useAppStore((state) => state.activeDate);
  const locale = useAppStore((state) => state.locale);
  const [walkInOpen, setWalkInOpen] = useState(false);

  const updateStatus = useUpdateTokenStatus();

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

  const { data: upcomingRes } = useTokens({
    branchId: activeBranchId,
    date: activeDate,
    status: "UPCOMING",
    enabled: Boolean(activeBranchId),
  });

  const stats = statsRes?.data;
  const inRoomToken = inRoomRes?.data[0] ?? null;
  const nextUpcomingToken = upcomingRes?.data[0] ?? null;

  const handleQuickTransition = async (
    token: StaffTokenItem,
    nextStatus: TokenStatus,
  ) => {
    try {
      await updateStatus.mutateAsync({
        id: token.id,
        data: { status: nextStatus },
      });
      toast.add({
        title: `Token #${token.tokenNumber} updated`,
        description: `${token.patient.fullName} moved to ${nextStatus}.`,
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
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {locale === "bn" ? "রিসেপশন কিউ ডেস্ক" : "Reception Queue Desk"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {selectedBranch
              ? `${selectedBranch.name} (${selectedBranch.city}) • ${activeDate}`
              : `Select a chamber branch in the top bar • ${activeDate}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

      {/* Desk Spotlight: Currently In Room OR Call Next Patient */}
      {inRoomToken ? (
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
                  <Badge
                    variant="outline"
                    className="bg-white font-mono text-xs"
                  >
                    {inRoomToken.patient.patientCode}
                  </Badge>
                </div>
                <p className="flex flex-wrap items-center gap-2 text-xs text-amber-900/80">
                  <span className="inline-flex items-center gap-1">
                    <PhoneIcon className="size-3" />
                    {inRoomToken.patient.phone}
                  </span>
                  <span>•</span>
                  <span>
                    Slot {formatTime12h(inRoomToken.scheduledTime, locale)}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                disabled={updateStatus.isPending}
                onClick={() => handleQuickTransition(inRoomToken, "CHECKED")}
                className="gap-1.5"
              >
                <CheckIcon className="size-4" />
                <span>Mark Checked</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={updateStatus.isPending}
                onClick={() => handleQuickTransition(inRoomToken, "ABSENT")}
                className="gap-1.5 bg-white"
              >
                <UserXIcon className="size-4" />
                <span>Absent</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : nextUpcomingToken ? (
        <Card className="border-primary/25 bg-primary/5">
          <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground text-sm font-bold">
                #
                {formatNumber(nextUpcomingToken.tokenNumber, locale, {
                  padStart: 2,
                })}
              </div>
              <div>
                <p className="text-xs font-medium text-primary uppercase">
                  Next In Line
                </p>
                <p className="text-sm font-semibold text-foreground">
                  {nextUpcomingToken.patient.fullName}{" "}
                  <span className="font-normal text-muted-foreground">
                    ({nextUpcomingToken.patient.phone})
                  </span>
                </p>
              </div>
            </div>

            <Button
              type="button"
              size="sm"
              disabled={updateStatus.isPending}
              onClick={() =>
                handleQuickTransition(nextUpcomingToken, "IN_ROOM")
              }
              className="gap-1.5"
            >
              <DoorOpenIcon className="size-4" />
              <span>Call Next Into Room</span>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Reception KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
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
          <CardContent className="text-xs text-muted-foreground">
            Last issued: #
            {formatNumber(stats?.lastIssuedTokenNumber ?? 0, locale, {
              padStart: 2,
            })}
          </CardContent>
        </Card>
      </div>

      {/* Live Actionable Reception Queue Table */}
      <StaffTokenTable
        branchId={activeBranchId}
        date={activeDate}
        role="EMPLOYEE"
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
