"use client";

import { useMemo, useState } from "react";
import { ClockIcon, CopyIcon } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/toast";
import { ApiClientError } from "@/lib/api-client";
import { upsertScheduleSchema } from "@/lib/validations";
import { useUpsertBranchSchedule } from "@/hooks/queries";
import { useAppStore } from "@/stores/use-app-store";
import { formatNumber, WEEKDAY_FULL_LABELS } from "@/lib/i18n";
import type { BranchItem } from "@/hooks/queries/types";

interface DayRow {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isActive: boolean;
}

function buildInitialDays(branch: BranchItem | null): DayRow[] {
  const byDay = new Map(
    (branch?.schedules ?? []).map((s) => [s.dayOfWeek, s]),
  );

  return Array.from({ length: 7 }, (_, dayOfWeek) => {
    const existing = byDay.get(dayOfWeek);
    return {
      dayOfWeek,
      startTime: existing?.startTime ?? "16:00",
      endTime: existing?.endTime ?? "21:00",
      isActive: existing?.isActive ?? false,
    };
  });
}

function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

interface BranchScheduleSheetProps {
  branch: BranchItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function BranchScheduleSheet({
  branch,
  open,
  onOpenChange,
}: BranchScheduleSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {branch && (
        <BranchScheduleSheetBody
          key={`${branch.id}-${branch.updatedAt}`}
          branch={branch}
          onClose={() => onOpenChange(false)}
        />
      )}
    </Sheet>
  );
}

function BranchScheduleSheetBody({
  branch,
  onClose,
}: {
  branch: BranchItem;
  onClose: () => void;
}) {
  const locale = useAppStore((state) => state.locale);
  const upsertSchedule = useUpsertBranchSchedule();
  const [days, setDays] = useState<DayRow[]>(() => buildInitialDays(branch));
  const [validationError, setValidationError] = useState<string | null>(null);

  const summary = useMemo(() => {
    const avgMins = branch?.avgConsultMins ?? 10;
    const dailyCap = branch?.dailyTokenLimit ?? 40;
    let activeDays = 0;
    let totalMinutes = 0;
    let estimatedWeeklySlots = 0;

    for (const day of days) {
      if (!day.isActive) continue;
      activeDays += 1;
      const mins = Math.max(
        timeToMinutes(day.endTime) - timeToMinutes(day.startTime),
        0,
      );
      totalMinutes += mins;
      const slots = avgMins > 0 ? Math.floor(mins / avgMins) : 0;
      estimatedWeeklySlots += Math.min(slots, dailyCap);
    }

    return {
      activeDays,
      totalHours: (totalMinutes / 60).toFixed(1),
      estimatedWeeklySlots,
    };
  }, [days, branch]);

  const updateDay = (dayOfWeek: number, patch: Partial<DayRow>) => {
    setValidationError(null);
    setDays((prev) =>
      prev.map((row) =>
        row.dayOfWeek === dayOfWeek ? { ...row, ...patch } : row,
      ),
    );
  };

  const handleCopyFirstOpenHours = () => {
    const source = days.find((d) => d.isActive);
    if (!source) {
      toast.add({
        title: "No open days selected",
        description: "Turn on at least one day first to copy its hours.",
        type: "info",
      });
      return;
    }

    setDays((prev) =>
      prev.map((row) =>
        row.isActive
          ? { ...row, startTime: source.startTime, endTime: source.endTime }
          : row,
      ),
    );
    toast.add({
      title: "Hours copied",
      description: `Applied ${source.startTime}–${source.endTime} to all active days.`,
      type: "success",
    });
  };

  const handleSave = async () => {
    if (!branch) return;

    const parsed = upsertScheduleSchema.safeParse({ schedules: days });
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setValidationError(
        firstIssue?.message ?? "Please check your schedule times.",
      );
      return;
    }

    try {
      await upsertSchedule.mutateAsync({
        branchId: branch.id,
        data: parsed.data,
      });
      toast.add({
        title: "Weekly schedule saved",
        description: `Updated chamber hours for ${branch.name}.`,
        type: "success",
      });
      onClose();
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : "Could not save weekly schedule.";
      setValidationError(msg);
      toast.add({
        title: "Save failed",
        description: msg,
        type: "error",
      });
    }
  };

  return (
    <SheetContent
      side="right"
      className="flex w-full flex-col sm:max-w-lg"
    >
        <SheetHeader className="border-b border-border pb-4">
          <SheetTitle className="flex items-center gap-2">
            <ClockIcon className="size-4 text-primary" />
            <span>Weekly Chamber Schedule</span>
          </SheetTitle>
          <SheetDescription>
            {branch
              ? `${branch.name} • Daily cap ${formatNumber(branch.dailyTokenLimit, locale)} tokens (${formatNumber(branch.avgConsultMins, locale)} min/patient)`
              : "Configure weekly opening days and hours."}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3">
          {/* Live Weekly Summary */}
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-muted/40 p-3 text-center">
            <div>
              <p className="text-xs text-muted-foreground">Open Days</p>
              <p className="text-lg font-semibold text-foreground">
                {formatNumber(summary.activeDays, locale)} /{" "}
                {formatNumber(7, locale)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Weekly Hours</p>
              <p className="text-lg font-semibold text-foreground">
                {summary.totalHours}h
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Est. Weekly Cap</p>
              <p className="text-lg font-semibold text-primary">
                {formatNumber(summary.estimatedWeeklySlots, locale)}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-muted-foreground">
              Toggle active days &amp; set 24-hour chamber window
            </p>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={handleCopyFirstOpenHours}
              className="gap-1.5 text-primary"
            >
              <CopyIcon className="size-3" />
              Copy hours to open days
            </Button>
          </div>

          <div className="space-y-2">
            {days.map((day) => {
              const durationMins = day.isActive
                ? timeToMinutes(day.endTime) - timeToMinutes(day.startTime)
                : 0;
              const isInvalidRange = day.isActive && durationMins <= 0;
              const avgMins = branch?.avgConsultMins ?? 10;
              const dailyCap = branch?.dailyTokenLimit ?? 40;
              const estSlots =
                day.isActive && durationMins > 0
                  ? Math.min(Math.floor(durationMins / avgMins), dailyCap)
                  : 0;

              return (
                <div
                  key={day.dayOfWeek}
                  className={
                    isInvalidRange
                      ? "rounded-xl border border-destructive/50 bg-destructive/5 p-3"
                      : day.isActive
                        ? "rounded-xl border border-primary/20 bg-card p-3 shadow-2xs"
                        : "rounded-xl border border-border bg-muted/25 p-3 opacity-80"
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <Switch
                        checked={day.isActive}
                        onCheckedChange={(checked) =>
                          updateDay(day.dayOfWeek, { isActive: checked })
                        }
                        aria-label={`Toggle ${WEEKDAY_FULL_LABELS.en[day.dayOfWeek]}`}
                      />
                      <span className="text-sm font-medium">
                        {WEEKDAY_FULL_LABELS[locale][day.dayOfWeek]}
                      </span>
                    </div>

                    {day.isActive ? (
                      <Badge
                        variant="secondary"
                        className="bg-primary/10 text-primary"
                      >
                        ~{formatNumber(estSlots, locale)} slots
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-muted-foreground">
                        Closed
                      </Badge>
                    )}
                  </div>

                  {day.isActive && (
                    <div className="mt-2.5 grid grid-cols-2 gap-3">
                      <label className="space-y-1 text-xs text-muted-foreground">
                        <span>Start Time</span>
                        <input
                          type="time"
                          value={day.startTime}
                          onChange={(e) =>
                            updateDay(day.dayOfWeek, {
                              startTime: e.target.value,
                            })
                          }
                          className="h-8 w-full rounded-lg border border-border bg-background px-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                        />
                      </label>
                      <label className="space-y-1 text-xs text-muted-foreground">
                        <span>End Time</span>
                        <input
                          type="time"
                          value={day.endTime}
                          onChange={(e) =>
                            updateDay(day.dayOfWeek, {
                              endTime: e.target.value,
                            })
                          }
                          className="h-8 w-full rounded-lg border border-border bg-background px-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                        />
                      </label>
                    </div>
                  )}

                  {isInvalidRange && (
                    <p className="mt-1.5 text-xs text-destructive">
                      End time must be later than start time.
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {validationError && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {validationError}
            </p>
          )}
        </div>

        <SheetFooter className="border-t border-border">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={upsertSchedule.isPending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={upsertSchedule.isPending}
          >
            {upsertSchedule.isPending ? "Saving..." : "Save Weekly Schedule"}
          </Button>
        </SheetFooter>
      </SheetContent>
  );
}
