"use client";

import { ClockIcon, CoffeeIcon, UsersIcon } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { TokenStatusBadge } from "@/components/tokens/TokenStatusBadge";
import { usePublicQueue } from "@/hooks/queries";
import { useAppStore } from "@/stores/use-app-store";
import { formatNumber, formatTime12h, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface MaskedQueueBoardProps {
  branchId: string | null | undefined;
  date: string;
  compact?: boolean;
}

/**
 * Privacy-safe live waiting room board rendering `GET /api/tokens/queue`.
 * Displays zero patient PII — only token numbers, estimated times, and statuses.
 */
export function MaskedQueueBoard({
  branchId,
  date,
  compact = false,
}: MaskedQueueBoardProps) {
  const locale = useAppStore((state) => state.locale);

  const { data: queueRes, isLoading, isError } = usePublicQueue({
    branchId,
    date,
  });

  const tokens = queueRes?.data ?? [];
  const meta = queueRes?.meta;
  const schedule = meta?.scheduleForDate;

  if (!branchId) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t(locale, "liveQueue")}</CardTitle>
          <CardDescription>
            {locale === "bn"
              ? "লাইভ সিরিয়াল দেখতে একটি শাখা নির্বাচন করুন।"
              : "Select a branch to view the live waiting room queue."}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-4 w-64" />
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <Skeleton key={i} className="h-20 w-full rounded-xl" />
          ))}
        </CardContent>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle className="text-base text-destructive">
            {locale === "bn"
              ? "সিরিয়াল লোড করা যায়নি"
              : "Could not load waiting room queue"}
          </CardTitle>
          <CardDescription>
            {locale === "bn"
              ? "দয়া করে কিছুক্ষণ পর আবার চেষ্টা করুন।"
              : "Please check your connection and try again."}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const nextUpcomingId =
    tokens.find((tok) => tok.status === "UPCOMING")?.id ?? null;
  const visibleTokens = compact ? tokens.slice(0, 16) : tokens;

  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <UsersIcon className="size-4 text-primary" />
            <span>
              {meta?.branch.name
                ? `${meta.branch.name} — ${t(locale, "liveQueue")}`
                : t(locale, "liveQueue")}
            </span>
          </CardTitle>
          <CardDescription>
            {date} •{" "}
            {meta?.currentlyServingTokenNumber
              ? `${t(locale, "nowServing")}: #${formatNumber(meta.currentlyServingTokenNumber, locale, { padStart: 2 })}`
              : locale === "bn"
                ? "এখনো চেম্বার শুরু হয়নি"
                : "No token currently in room"}
          </CardDescription>
          {schedule?.isActive && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className="gap-1 border-border bg-background/70 text-xs font-normal"
              >
                <ClockIcon className="size-3.5" />
                {locale === "bn" ? "চেম্বার:" : "Chamber:"}{" "}
                {formatTime12h(schedule.startTime, locale)} –{" "}
                {formatTime12h(schedule.endTime, locale)}
              </Badge>
              {schedule.lunchStartTime && schedule.lunchEndTime && (
                <Badge
                  variant="outline"
                  className="gap-1 border-amber-200 bg-amber-50 text-xs font-normal text-amber-900"
                >
                  <CoffeeIcon className="size-3.5" />
                  {locale === "bn" ? "মধ্যাহ্ন বিরতি:" : "Lunch break:"}{" "}
                  {formatTime12h(schedule.lunchStartTime, locale)} –{" "}
                  {formatTime12h(schedule.lunchEndTime, locale)}
                </Badge>
              )}
              {schedule.lunchStartTime && schedule.lunchEndTime && (
                <span className="text-xs text-muted-foreground">
                  {locale === "bn"
                    ? "এই সময়ে কোনো পরামর্শ দেওয়া হবে না।"
                    : "No consultations are scheduled during this time."}
                </span>
              )}
            </div>
          )}
        </div>

        {meta && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="secondary"
              className="bg-primary/10 text-primary font-medium"
            >
              {t(locale, "remaining")}:{" "}
              {formatNumber(meta.remainingTokensCount, locale)}
            </Badge>
            <Badge variant="outline">
              {t(locale, "checked")}: {formatNumber(meta.checkedCount, locale)}
            </Badge>
          </div>
        )}
      </CardHeader>

      <CardContent>
        {visibleTokens.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
            {locale === "bn"
              ? "এই তারিখে কোনো টোকেন ইস্যু করা হয়নি।"
              : "No tokens have been issued for this date yet."}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {visibleTokens.map((token) => {
              const isInRoom = token.status === "IN_ROOM";
              const isMine = Boolean(token.isMine);

              return (
                <div
                  key={token.id}
                  className={cn(
                    "flex flex-col justify-between gap-2 rounded-xl border p-3 transition-all",
                    isInRoom
                      ? "border-amber-300 bg-amber-50/70 ring-2 ring-amber-300/60"
                      : isMine
                        ? "border-primary/40 bg-primary/5 ring-2 ring-primary/25"
                        : "border-border bg-card",
                    token.status === "FAILED" && "opacity-55",
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-lg font-bold tracking-tight text-foreground">
                      #
                      {formatNumber(token.tokenNumber, locale, { padStart: 2 })}
                    </span>
                    {isMine && (
                      <Badge className="bg-primary text-primary-foreground text-[10px]">
                        {locale === "bn" ? "আপনার" : "You"}
                      </Badge>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <TokenStatusBadge
                      status={token.status}
                      isNextInLine={token.id === nextUpcomingId}
                      className="text-[11px]"
                    />
                    <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      <ClockIcon className="size-3" />
                      <span>{formatTime12h(token.scheduledTime, locale)}</span>
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
