"use client";

import Link from "next/link";
import {
  CalendarPlusIcon,
  ClockIcon,
  CoffeeIcon,
  FileTextIcon,
  FolderHeartIcon,
  MapPinIcon,
  PhoneIcon,
  TicketIcon,
  UserCheckIcon,
  UsersIcon,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import Loader from "@/components/Loader";
import { MaskedQueueBoard } from "@/components/tokens/MaskedQueueBoard";
import { TokenStatusBadge } from "@/components/tokens/TokenStatusBadge";
import { usePatientMe, usePublicQueue } from "@/hooks/queries";
import { useAppStore } from "@/stores/use-app-store";
import { formatDhakaDateString } from "@/lib/date";
import { formatNumber, formatTime12h, t } from "@/lib/i18n";

export default function PatientDashboardPage() {
  const activeBranchId = useAppStore((state) => state.activeBranchId);
  const activeDate = useAppStore((state) => state.activeDate);
  const locale = useAppStore((state) => state.locale);

  const { data: meRes, isLoading, isError, refetch } = usePatientMe();
  const me = meRes?.data;
  const meta = meRes?.meta;

  const todayStr = formatDhakaDateString();

  // Prefer today's active token (IN_ROOM or UPCOMING), else next upcoming token
  const activeToken =
    me?.tokens.find(
      (tok) =>
        tok.appointmentDate.slice(0, 10) === todayStr &&
        (tok.status === "IN_ROOM" || tok.status === "UPCOMING"),
    ) ??
    me?.tokens.find(
      (tok) =>
        tok.appointmentDate.slice(0, 10) >= todayStr &&
        (tok.status === "IN_ROOM" || tok.status === "UPCOMING"),
    ) ??
    null;

  const trackedBranchId = activeToken?.branch.id ?? activeBranchId;
  const trackedDate = activeToken
    ? activeToken.appointmentDate.slice(0, 10)
    : activeDate;

  const { data: queueRes } = usePublicQueue({
    branchId: trackedBranchId,
    date: trackedDate,
    enabled: Boolean(trackedBranchId),
  });

  const queueMeta = queueRes?.meta;
  const schedule = queueMeta?.scheduleForDate;
  const profileCompleted = Boolean(meta?.profileCompleted && me?.profile);

  if (isLoading) {
    return (
      <Loader
        label={
          locale === "bn"
            ? "আপনার ড্যাশবোর্ড লোড হচ্ছে..."
            : "Loading your patient dashboard..."
        }
      />
    );
  }

  if (isError || !me) {
    return (
      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle className="text-base text-destructive">
            Could not load your patient dashboard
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
    );
  }

  const recentTokens = me.tokens.slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {locale === "bn"
              ? `স্বাগতম, ${me.profile?.fullName ?? me.user.name}`
              : `Welcome, ${me.profile?.fullName ?? me.user.name}`}
          </h1>
          <p className="text-sm text-muted-foreground">
            {me.profile
              ? `Patient Code: ${me.profile.patientCode} • Track your live queue and health records.`
              : "Complete your profile to book appointments and view your live token queue."}
          </p>
        </div>

        <Link
          href={profileCompleted ? "/patient/book" : "/patient/profile"}
          className={buttonVariants({ size: "sm", className: "gap-1.5" })}
        >
          {profileCompleted ? (
            <>
              <CalendarPlusIcon className="size-4" />
              <span>{t(locale, "bookToken")}</span>
            </>
          ) : (
            <>
              <UserCheckIcon className="size-4" />
              <span>Complete Profile</span>
            </>
          )}
        </Link>
      </div>

      {/* Onboarding Prompt if profile incomplete */}
      {!profileCompleted && (
        <Card className="border-primary/35 bg-primary/5">
          <CardContent className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-base font-semibold text-foreground">
                Finish setting up your patient profile
              </p>
              <p className="text-sm text-muted-foreground">
                Add your phone number, age, and gender to get your Patient Code
                and book chamber tokens online.
              </p>
            </div>
            <Link
              href="/patient/profile"
              className={buttonVariants({ className: "shrink-0 gap-1.5" })}
            >
              <UserCheckIcon className="size-4" />
              <span>Set Up Profile</span>
            </Link>
          </CardContent>
        </Card>
      )}

      {/* Hero Active Token Card */}
      {activeToken ? (
        <Card className="overflow-hidden border-primary/30 bg-gradient-to-br from-teal-700 via-teal-800 to-slate-900 text-white shadow-md">
          <CardContent className="space-y-5 p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-semibold tracking-wider text-teal-200 uppercase">
                  {activeToken.appointmentDate.slice(0, 10) === todayStr
                    ? locale === "bn"
                      ? "আজকের সক্রিয় টোকেন"
                      : "Your Active Token Today"
                    : locale === "bn"
                      ? "আসন্ন অ্যাপয়েন্টমেন্ট"
                      : "Upcoming Appointment"}
                </p>
                <div className="flex flex-wrap items-baseline gap-3">
                  <span className="font-mono text-5xl font-extrabold tracking-tight tabular-nums">
                    #
                    {formatNumber(activeToken.tokenNumber, locale, {
                      padStart: 2,
                    })}
                  </span>
                  <TokenStatusBadge
                    status={activeToken.status}
                    className="border-white/25 bg-white/15 text-white"
                  />
                </div>
              </div>

              <div className="text-left sm:text-right">
                <p className="text-sm font-semibold text-white">
                  {activeToken.branch.name}
                </p>
                {activeToken.branch.address && (
                  <p className="flex items-center gap-1 text-xs text-teal-100/90 sm:justify-end">
                    <MapPinIcon className="size-3.5 shrink-0" />
                    <span>
                      {activeToken.branch.address}, {activeToken.branch.city}
                    </span>
                  </p>
                )}
                {activeToken.branch.contactPhone && (
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-teal-100/80 sm:justify-end">
                    <PhoneIcon className="size-3 shrink-0" />
                    <span>{activeToken.branch.contactPhone}</span>
                  </p>
                )}
              </div>
            </div>

            {schedule?.isActive && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className="gap-1 border-white/20 bg-white/10 text-xs font-normal text-teal-50"
                >
                  <ClockIcon className="size-3.5" />
                  {locale === "bn" ? "চেম্বার:" : "Chamber:"}{" "}
                  {formatTime12h(schedule.startTime, locale)} –{" "}
                  {formatTime12h(schedule.endTime, locale)}
                </Badge>
                {schedule.lunchStartTime && schedule.lunchEndTime && (
                  <>
                    <Badge
                      variant="outline"
                      className="gap-1 border-amber-300/40 bg-amber-400/15 text-xs font-normal text-amber-100"
                    >
                      <CoffeeIcon className="size-3.5" />
                      {locale === "bn" ? "মধ্যাহ্ন বিরতি:" : "Lunch break:"}{" "}
                      {formatTime12h(schedule.lunchStartTime, locale)} –{" "}
                      {formatTime12h(schedule.lunchEndTime, locale)}
                    </Badge>
                    <span className="text-xs text-teal-100">
                      {locale === "bn"
                        ? "এই সময়ে কোনো পরামর্শ দেওয়া হবে না।"
                        : "No consultations are scheduled during this time."}
                    </span>
                  </>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-white/10 p-3.5 backdrop-blur-xs">
                <p className="text-xs text-teal-100">
                  {t(locale, "nowServing")}
                </p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
                  {queueMeta?.currentlyServingTokenNumber
                    ? `#${formatNumber(queueMeta.currentlyServingTokenNumber, locale, { padStart: 2 })}`
                    : "--"}
                </p>
              </div>

              <div className="rounded-xl bg-white/10 p-3.5 backdrop-blur-xs">
                <p className="flex items-center gap-1 text-xs text-teal-100">
                  <UsersIcon className="size-3.5" />
                  <span>{t(locale, "patientsAhead")}</span>
                </p>
                <p className="mt-1 text-2xl font-bold">
                  {activeToken.status === "IN_ROOM"
                    ? locale === "bn"
                      ? "চেম্বারে প্রবেশ করুন"
                      : "Your Turn Now!"
                    : formatNumber(
                        queueMeta?.myToken?.tokensAheadOfMe ?? 0,
                        locale,
                      )}
                </p>
              </div>

              <div className="rounded-xl bg-white/10 p-3.5 backdrop-blur-xs">
                <p className="flex items-center gap-1 text-xs text-teal-100">
                  <ClockIcon className="size-3.5" />
                  <span>{t(locale, "estimatedTurn")}</span>
                </p>
                <p className="mt-1 text-2xl font-bold">
                  {formatTime12h(activeToken.scheduledTime, locale)}
                </p>
                <p className="text-[11px] text-teal-100/80">
                  {activeToken.appointmentDate.slice(0, 10)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        profileCompleted && (
          <Card className="border-primary/25 bg-card">
            <CardContent className="flex flex-col gap-4 py-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3.5">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <TicketIcon className="size-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-base font-semibold text-foreground">
                    No active appointment booked
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Pick a chamber branch and open day to receive an instant
                    sequential token and estimated visit time.
                  </p>
                </div>
              </div>
              <Link
                href="/patient/book"
                className={buttonVariants({ className: "shrink-0 gap-1.5" })}
              >
                <CalendarPlusIcon className="size-4" />
                <span>{t(locale, "bookToken")}</span>
              </Link>
            </CardContent>
          </Card>
        )
      )}

      {/* Quick Portal Shortcuts */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Link href="/patient/book" className="group">
          <Card className="h-full transition-colors group-hover:border-primary/40">
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center justify-between">
                <span>{t(locale, "bookToken")}</span>
                <CalendarPlusIcon className="size-4 text-primary" />
              </CardDescription>
              <CardTitle className="text-lg">
                {formatNumber(meta?.counts.upcomingTokens ?? 0, locale)}{" "}
                Upcoming
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Book online at any active chamber branch
            </CardContent>
          </Card>
        </Link>

        <Link href="/patient/prescriptions" className="group">
          <Card className="h-full transition-colors group-hover:border-primary/40">
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center justify-between">
                <span>{t(locale, "prescriptions")}</span>
                <FileTextIcon className="size-4 text-primary" />
              </CardDescription>
              <CardTitle className="text-lg">
                {formatNumber(meta?.counts.totalPrescriptions ?? 0, locale)} Rx
                Saved
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              View &amp; print A4 clinical prescriptions anytime
            </CardContent>
          </Card>
        </Link>

        <Link href="/patient/reports" className="group">
          <Card className="h-full transition-colors group-hover:border-primary/40">
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center justify-between">
                <span>{t(locale, "reports")}</span>
                <FolderHeartIcon className="size-4 text-primary" />
              </CardDescription>
              <CardTitle className="text-lg">
                {formatNumber(meta?.counts.totalReports ?? 0, locale)} Uploaded
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Upload lab PDFs &amp; scans before your visit
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Privacy-Masked Live Waiting Room Board */}
      <MaskedQueueBoard branchId={trackedBranchId} date={trackedDate} />

      {/* Recent Visit History */}
      {recentTokens.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Appointments</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border">
            {recentTokens.map((tok) => (
              <div
                key={tok.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">
                      Token #
                      {formatNumber(tok.tokenNumber, locale, { padStart: 2 })}
                    </span>
                    <TokenStatusBadge status={tok.status} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {tok.branch.name} • {tok.appointmentDate.slice(0, 10)} •{" "}
                    {formatTime12h(tok.scheduledTime, locale)}
                  </p>
                </div>
                {tok.prescription && (
                  <Link
                    href="/patient/prescriptions"
                    className={buttonVariants({
                      variant: "outline",
                      size: "xs",
                      className: "gap-1 font-mono",
                    })}
                  >
                    <FileTextIcon className="size-3" />
                    <Badge variant="secondary" className="font-mono text-[10px]">
                      {tok.prescription.prescriptionCode}
                    </Badge>
                  </Link>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
