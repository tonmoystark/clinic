"use client";

import { useState } from "react";
import {
  Building2Icon,
  CalendarClockIcon,
  CheckCircle2Icon,
  ClockIcon,
  CoffeeIcon,
  MapPinIcon,
  PencilIcon,
  PhoneIcon,
  PlusIcon,
  UsersIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { BranchFormDialog } from "@/components/branches/BranchFormDialog";
import { BranchScheduleSheet } from "@/components/branches/BranchScheduleSheet";
import { useBranches } from "@/hooks/queries";
import { useAppStore } from "@/stores/use-app-store";
import { formatNumber, formatTime12h, WEEKDAY_LABELS } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { BranchItem } from "@/hooks/queries/types";

export default function DoctorBranchesPage() {
  const activeDate = useAppStore((state) => state.activeDate);
  const activeBranchId = useAppStore((state) => state.activeBranchId);
  const setActiveBranchId = useAppStore((state) => state.setActiveBranchId);
  const locale = useAppStore((state) => state.locale);

  const [includeInactive, setIncludeInactive] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<BranchItem | null>(null);
  const [scheduleBranch, setScheduleBranch] = useState<BranchItem | null>(null);

  const { data: branchesRes, isLoading, isError, refetch } = useBranches({
    date: activeDate,
    includeInactive,
  });

  const branches = branchesRes?.data ?? [];
  const meta = branchesRes?.meta;

  const handleOpenCreate = () => {
    setEditingBranch(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (branch: BranchItem) => {
    setEditingBranch(branch);
    setFormOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {locale === "bn" ? "শাখা ও চেম্বার সময়সূচী" : "Branches & Schedules"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {locale === "bn"
              ? `দৈনিক টোকেন লিমিট এবং সাপ্তাহিক চেম্বার সময়সূচী পরিচালনা করুন (${activeDate})`
              : `Manage clinic branches, daily token caps, and weekly chamber hours for ${activeDate}.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground">
            <Switch
              size="sm"
              checked={includeInactive}
              onCheckedChange={setIncludeInactive}
            />
            <span>Show inactive</span>
          </label>
          <Button onClick={handleOpenCreate} className="gap-1.5">
            <PlusIcon className="size-4" />
            <span>Add Branch</span>
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Total Branches</CardDescription>
            <CardTitle className="text-2xl font-semibold">
              {isLoading ? (
                <Skeleton className="h-7 w-16" />
              ) : (
                formatNumber(meta?.total ?? branches.length, locale)
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {formatNumber(meta?.activeCount ?? 0, locale)} active •{" "}
            {formatNumber(meta?.inactiveCount ?? 0, locale)} inactive
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Daily Capacity</CardDescription>
            <CardTitle className="text-2xl font-semibold">
              {isLoading ? (
                <Skeleton className="h-7 w-16" />
              ) : (
                formatNumber(meta?.totalDailyCapacity ?? 0, locale)
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Combined max tokens/day
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Booked ({activeDate})</CardDescription>
            <CardTitle className="text-2xl font-semibold text-primary">
              {isLoading ? (
                <Skeleton className="h-7 w-16" />
              ) : (
                formatNumber(meta?.totalBookedForDate ?? 0, locale)
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Active tokens across branches
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Remaining Slots</CardDescription>
            <CardTitle className="text-2xl font-semibold text-emerald-700">
              {isLoading ? (
                <Skeleton className="h-7 w-16" />
              ) : (
                formatNumber(meta?.totalRemainingForDate ?? 0, locale)
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Available for {activeDate}
          </CardContent>
        </Card>
      </div>

      {/* Error State */}
      {isError && (
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle className="text-base text-destructive">
              Failed to load branches
            </CardTitle>
            <CardDescription>
              Could not fetch branch data from the server.
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* Loading Grid */}
      {isLoading && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {[1, 2].map((i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-5 w-48" />
                <Skeleton className="h-4 w-72" />
              </CardHeader>
              <CardContent className="space-y-3">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-10 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !isError && branches.length === 0 && (
        <Card className="border-dashed">
          <CardHeader className="items-center py-10 text-center">
            <div className="mb-2 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Building2Icon className="size-6" />
            </div>
            <CardTitle>No chamber branches yet</CardTitle>
            <CardDescription className="max-w-sm">
              Create your first clinic branch and set its weekly chamber hours
              so staff and patients can start booking tokens.
            </CardDescription>
            <div className="pt-3">
              <Button onClick={handleOpenCreate} className="gap-1.5">
                <PlusIcon className="size-4" />
                Create First Branch
              </Button>
            </div>
          </CardHeader>
        </Card>
      )}

      {/* Branch Cards Grid */}
      {!isLoading && !isError && branches.length > 0 && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {branches.map((branch) => {
            const daily = branch.dailyStats;
            const booked = daily?.bookedCount ?? 0;
            const remaining = daily?.remainingTokens ?? branch.dailyTokenLimit;
            const pct =
              branch.dailyTokenLimit > 0
                ? Math.min(
                    Math.round((booked / branch.dailyTokenLimit) * 100),
                    100,
                  )
                : 0;
            const isSelected = branch.id === activeBranchId;
            const schedulesByDay = new Map(
              branch.schedules.map((s) => [s.dayOfWeek, s]),
            );

            return (
              <Card
                key={branch.id}
                className={cn(
                  "flex flex-col justify-between transition-shadow hover:shadow-sm",
                  isSelected && "ring-2 ring-primary/35",
                  !branch.isActive && "opacity-75",
                )}
              >
                <CardHeader className="gap-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-lg">{branch.name}</CardTitle>
                        {!branch.isActive ? (
                          <Badge variant="destructive">Inactive</Badge>
                        ) : branch.isOpenOnDate ? (
                          <Badge className="bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
                            Open {activeDate}
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="border-orange-200 bg-orange-50 text-orange-700"
                          >
                            Closed {activeDate}
                          </Badge>
                        )}
                      </div>
                      <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        <span className="inline-flex items-center gap-1">
                          <MapPinIcon className="size-3.5 shrink-0" />
                          {branch.address}, {branch.city}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <PhoneIcon className="size-3.5 shrink-0" />
                          {branch.contactPhone}
                        </span>
                      </CardDescription>
                    </div>

                    {branch.isActive &&
                      (isSelected ? (
                        <Badge
                          variant="secondary"
                          className="gap-1 bg-primary/10 text-primary"
                        >
                          <CheckCircle2Icon className="size-3" />
                          Active Context
                        </Badge>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => setActiveBranchId(branch.id)}
                        >
                          Switch to branch
                        </Button>
                      ))}
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Capacity Bar */}
                  <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground">
                        Daily Capacity ({activeDate})
                      </span>
                      <span className="font-semibold text-foreground">
                        {formatNumber(booked, locale)} /{" "}
                        {formatNumber(branch.dailyTokenLimit, locale)} booked (
                        <span className="text-primary">
                          {formatNumber(remaining, locale)} left
                        </span>
                        )
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-border/80">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
                          pct >= 90
                            ? "bg-rose-500"
                            : pct >= 65
                              ? "bg-amber-500"
                              : "bg-primary",
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-muted-foreground">
                      <div className="flex flex-wrap items-center gap-2">
                        <span>
                          Upcoming:{" "}
                          <strong className="text-foreground">
                            {formatNumber(daily?.upcomingCount ?? 0, locale)}
                          </strong>
                        </span>
                        <span>
                          In Room:{" "}
                          <strong className="text-foreground">
                            {formatNumber(daily?.inRoomCount ?? 0, locale)}
                          </strong>
                        </span>
                        <span>
                          Checked:{" "}
                          <strong className="text-foreground">
                            {formatNumber(daily?.checkedCount ?? 0, locale)}
                          </strong>
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1">
                        <ClockIcon className="size-3" />
                        {formatNumber(branch.avgConsultMins, locale)} min/consult
                      </span>
                    </div>
                  </div>

                  {/* Weekly Schedule Pills */}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-muted-foreground">
                        Weekly Chamber Days
                      </span>
                      {branch.scheduleForDate?.isActive && (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-primary">
                            {formatTime12h(
                              branch.scheduleForDate.startTime,
                              locale,
                            )}{" "}
                            –{" "}
                            {formatTime12h(
                              branch.scheduleForDate.endTime,
                              locale,
                            )}
                          </span>
                          {branch.scheduleForDate.lunchStartTime &&
                            branch.scheduleForDate.lunchEndTime && (
                              <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                <CoffeeIcon className="size-3" />
                                <span>
                                  Lunch:{" "}
                                  {formatTime12h(
                                    branch.scheduleForDate.lunchStartTime,
                                    locale,
                                  )}{" "}
                                  –{" "}
                                  {formatTime12h(
                                    branch.scheduleForDate.lunchEndTime,
                                    locale,
                                  )}
                                </span>
                              </span>
                            )}
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-7 gap-1.5">
                      {Array.from({ length: 7 }, (_, day) => {
                        const sched = schedulesByDay.get(day);
                        const openDay = Boolean(sched?.isActive);
                        const hasLunch = Boolean(
                          openDay &&
                            sched?.lunchStartTime &&
                            sched?.lunchEndTime,
                        );
                        return (
                          <div
                            key={day}
                            title={
                              openDay && sched
                                ? hasLunch
                                  ? `${sched.startTime} – ${sched.endTime} (Lunch: ${sched.lunchStartTime} – ${sched.lunchEndTime})`
                                  : `${sched.startTime} – ${sched.endTime}`
                                : "Closed"
                            }
                            className={cn(
                              "flex flex-col items-center justify-center rounded-lg border px-1 py-1.5 text-center",
                              openDay
                                ? "border-primary/25 bg-primary/10 text-primary"
                                : "border-border bg-muted/30 text-muted-foreground",
                            )}
                          >
                            <span className="text-[11px] font-semibold">
                              {WEEKDAY_LABELS[locale][day]}
                            </span>
                            <span className="text-[9px] leading-tight">
                              {openDay && sched ? sched.startTime : "Off"}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Staff summary */}
                  {branch.employeeStats && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <UsersIcon className="size-3.5 text-primary" />
                      <span>
                        <strong className="text-foreground">
                          {formatNumber(branch.employeeStats.active, locale)}
                        </strong>{" "}
                        active staff
                        {branch.employeeStats.pending > 0 && (
                          <>
                            {" "}
                            •{" "}
                            <span className="text-amber-700 font-medium">
                              {formatNumber(
                                branch.employeeStats.pending,
                                locale,
                              )}{" "}
                              pending
                            </span>
                          </>
                        )}
                      </span>
                    </div>
                  )}
                </CardContent>

                <CardFooter className="justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenEdit(branch)}
                    className="gap-1.5"
                  >
                    <PencilIcon className="size-3.5" />
                    Edit Branch
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setScheduleBranch(branch)}
                    className="gap-1.5"
                  >
                    <CalendarClockIcon className="size-3.5" />
                    Weekly Schedule
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {/* Dialogs */}
      <BranchFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        branch={editingBranch}
      />
      <BranchScheduleSheet
        branch={scheduleBranch}
        open={Boolean(scheduleBranch)}
        onOpenChange={(open) => {
          if (!open) setScheduleBranch(null);
        }}
      />
    </div>
  );
}
