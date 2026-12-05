"use client";

import { useEffect, useState } from "react";
import {
  ClockIcon,
  LanguagesIcon,
  Maximize2Icon,
  Minimize2Icon,
  StethoscopeIcon,
  Volume2Icon,
  VolumeXIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { usePublicQueue } from "@/hooks/queries";
import { useLiveQueueSync } from "@/hooks/use-live-queue-sync";
import { useAppStore } from "@/stores/use-app-store";
import { CLINIC_TIMEZONE, formatDhakaDateString } from "@/lib/date";
import { formatNumber, formatTime12h, t } from "@/lib/i18n";

interface QueueDisplayBoardProps {
  branchId: string;
}

function getDhakaClockString(locale: "en" | "bn"): string {
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-US", {
    timeZone: CLINIC_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(new Date());
}

export function QueueDisplayBoard({ branchId }: QueueDisplayBoardProps) {
  const locale = useAppStore((state) => state.locale);
  const toggleLocale = useAppStore((state) => state.toggleLocale);
  const soundEnabled = useAppStore((state) => state.soundEnabled);
  const setSoundEnabled = useAppStore((state) => state.setSoundEnabled);

  const [todayDate, setTodayDate] = useState(() => formatDhakaDateString());
  const [clockText, setClockText] = useState(() => getDhakaClockString(locale));
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Live Asia/Dhaka clock + midnight date rollover
  useEffect(() => {
    const tick = () => {
      setClockText(getDhakaClockString(locale));
      const currentDate = formatDhakaDateString();
      setTodayDate((prev) => (prev !== currentDate ? currentDate : prev));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [locale]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  // Real-time Pusher sync + chime when a token enters IN_ROOM
  useLiveQueueSync({
    branchId,
    date: todayDate,
    playChimeOnInRoom: true,
  });

  // 30s polling fallback in case Pusher keys are not yet configured
  const {
    data: queueRes,
    isLoading,
    isError,
    refetch,
  } = usePublicQueue({
    branchId,
    date: todayDate,
    refetchInterval: 30_000,
  });

  const tokens = queueRes?.data ?? [];
  const meta = queueRes?.meta;

  const inRoomToken = tokens.find((tok) => tok.status === "IN_ROOM") ?? null;
  const nextFiveUpcoming = tokens
    .filter((tok) => tok.status === "UPCOMING")
    .slice(0, 5);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-50">
      {/* Top Kiosk Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 bg-slate-900/90 px-6 py-4">
        <div className="flex items-center gap-3.5">
          <div className="flex size-11 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
            <StethoscopeIcon className="size-6" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
                {meta?.branch.name ?? t(locale, "appName")}
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-500/15 px-2.5 py-0.5 text-xs font-medium text-teal-300 ring-1 ring-teal-500/30">
                <span className="size-2 animate-pulse rounded-full bg-teal-400" />
                {locale === "bn" ? "লাইভ" : "LIVE"}
              </span>
            </div>
            <p className="text-xs text-slate-400 sm:text-sm">
              {meta?.branch
                ? `${meta.branch.address}, ${meta.branch.city}`
                : t(locale, "queueDisplay")}
              {meta?.scheduleForDate?.isActive && (
                <>
                  {" "}
                  •{" "}
                  {formatTime12h(meta.scheduleForDate.startTime, locale)} –{" "}
                  {formatTime12h(meta.scheduleForDate.endTime, locale)}
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-1.5 text-right">
            <p className="font-mono text-base font-semibold text-teal-300 sm:text-lg">
              {clockText}
            </p>
            <p className="text-[11px] text-slate-400">{todayDate}</p>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggleLocale}
            className="gap-1.5 border-slate-700 bg-slate-900 text-slate-100 hover:bg-slate-800 hover:text-white"
          >
            <LanguagesIcon className="size-4 text-teal-400" />
            <span>{locale === "en" ? "বাংলা" : "EN"}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="border-slate-700 bg-slate-900 text-slate-100 hover:bg-slate-800 hover:text-white"
            aria-label={soundEnabled ? "Mute chime" : "Enable chime"}
          >
            {soundEnabled ? (
              <Volume2Icon className="size-4 text-teal-400" />
            ) : (
              <VolumeXIcon className="size-4 text-slate-400" />
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={toggleFullscreen}
            className="border-slate-700 bg-slate-900 text-slate-100 hover:bg-slate-800 hover:text-white"
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          >
            {isFullscreen ? (
              <Minimize2Icon className="size-4" />
            ) : (
              <Maximize2Icon className="size-4" />
            )}
          </Button>
        </div>
      </header>

      {/* Main Split Waiting-Room Canvas */}
      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-6 p-6 lg:grid-cols-12">
        {isError ? (
          <div className="col-span-full flex flex-col items-center justify-center gap-4 rounded-2xl border border-rose-500/30 bg-rose-950/20 p-10 text-center">
            <p className="text-lg font-semibold text-rose-300">
              {locale === "bn"
                ? "লাইভ সিরিয়াল লোড করা যায়নি"
                : "Unable to load live waiting room queue"}
            </p>
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : (
          <>
            {/* Left Hero: Now Serving */}
            <section className="flex flex-col justify-between rounded-3xl border border-teal-500/30 bg-gradient-to-br from-teal-950/90 via-slate-900 to-slate-900 p-8 shadow-xl lg:col-span-7">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold tracking-widest text-teal-300 uppercase sm:text-base">
                  {t(locale, "nowServing")}
                </span>
                {inRoomToken && (
                  <Badge className="bg-amber-400/20 text-amber-300 ring-1 ring-amber-400/40">
                    {locale === "bn" ? "চেম্বারের ভেতরে" : "Inside Chamber"}
                  </Badge>
                )}
              </div>

              <div className="my-10 flex flex-col items-center justify-center text-center">
                {isLoading ? (
                  <Skeleton className="h-40 w-64 rounded-2xl bg-slate-800" />
                ) : inRoomToken ? (
                  <>
                    <p className="text-sm font-medium tracking-wider text-slate-300 uppercase">
                      {t(locale, "token")}
                    </p>
                    <p className="mt-2 font-mono text-[7rem] font-extrabold leading-none tracking-tight text-white tabular-nums sm:text-[9.5rem]">
                      #
                      {formatNumber(inRoomToken.tokenNumber, locale, {
                        padStart: 2,
                      })}
                    </p>
                    <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-slate-800/80 px-4 py-1.5 text-base font-medium text-teal-200">
                      <ClockIcon className="size-4" />
                      <span>
                        {t(locale, "estimatedTurn")}:{" "}
                        {formatTime12h(inRoomToken.scheduledTime, locale)}
                      </span>
                    </p>
                  </>
                ) : (
                  <div className="space-y-3 py-8">
                    <p className="font-mono text-6xl font-bold text-slate-600 sm:text-7xl">
                      --
                    </p>
                    <p className="text-lg text-slate-300">
                      {locale === "bn"
                        ? "পরবর্তী রোগীকে ডাকার জন্য অপেক্ষমাণ..."
                        : "Waiting for next patient to be called in..."}
                    </p>
                  </div>
                )}
              </div>

              {/* Bottom Summary Strip */}
              <div className="grid grid-cols-3 gap-3 border-t border-slate-800/80 pt-5 text-center">
                <div className="rounded-xl bg-slate-950/60 p-3">
                  <p className="text-xs text-slate-400">{t(locale, "checked")}</p>
                  <p className="mt-1 text-2xl font-bold text-emerald-400">
                    {formatNumber(meta?.checkedCount ?? 0, locale)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-950/60 p-3">
                  <p className="text-xs text-slate-400">
                    {locale === "bn" ? "অপেক্ষমাণ" : "Waiting"}
                  </p>
                  <p className="mt-1 text-2xl font-bold text-sky-400">
                    {formatNumber(meta?.upcomingCount ?? 0, locale)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-950/60 p-3">
                  <p className="text-xs text-slate-400">
                    {t(locale, "remaining")}
                  </p>
                  <p className="mt-1 text-2xl font-bold text-teal-300">
                    {formatNumber(meta?.remainingTokensCount ?? 0, locale)}
                  </p>
                </div>
              </div>
            </section>

            {/* Right Panel: Next 5 Upcoming */}
            <section className="flex flex-col rounded-3xl border border-slate-800 bg-slate-900/80 p-6 lg:col-span-5">
              <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
                <h2 className="text-lg font-semibold text-white">
                  {locale === "bn" ? "পরবর্তী ৫টি টোকেন" : "Up Next (Next 5)"}
                </h2>
                <span className="text-xs text-slate-400">
                  {locale === "bn"
                    ? "দয়া করে প্রস্তুত থাকুন"
                    : "Please be ready"}
                </span>
              </div>

              {isLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Skeleton
                      key={i}
                      className="h-18 w-full rounded-2xl bg-slate-800"
                    />
                  ))}
                </div>
              ) : nextFiveUpcoming.length === 0 ? (
                <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-slate-800 p-8 text-center text-slate-400">
                  {locale === "bn"
                    ? "বর্তমানে কোনো অপেক্ষমাণ টোকেন নেই।"
                    : "No upcoming tokens in queue right now."}
                </div>
              ) : (
                <div className="flex flex-1 flex-col gap-3">
                  {nextFiveUpcoming.map((token, index) => {
                    const isNext = index === 0;
                    return (
                      <div
                        key={token.id}
                        className={
                          isNext
                            ? "flex items-center justify-between rounded-2xl border border-sky-400/40 bg-sky-500/15 px-5 py-4 ring-1 ring-sky-400/30"
                            : "flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-950/70 px-5 py-4"
                        }
                      >
                        <div className="flex items-center gap-4">
                          <span className="font-mono text-3xl font-bold text-white tabular-nums">
                            #
                            {formatNumber(token.tokenNumber, locale, {
                              padStart: 2,
                            })}
                          </span>
                          {isNext && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-400/20 px-2.5 py-0.5 text-xs font-semibold text-sky-200">
                              <span className="size-2 animate-ping rounded-full bg-sky-300" />
                              {locale === "bn" ? "পরবর্তী" : "Next Up"}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 text-sm font-medium text-slate-300">
                          <ClockIcon className="size-4 text-teal-400" />
                          <span>
                            {formatTime12h(token.scheduledTime, locale)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
