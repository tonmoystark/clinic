"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2Icon,
  CalendarIcon,
  CheckCircle2Icon,
  ClockIcon,
  CoffeeIcon,
  MapPinIcon,
  PhoneIcon,
  TicketIcon,
  UserCheckIcon,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import Loader from "@/components/Loader";
import { toast } from "@/components/ui/toast";
import { ApiClientError } from "@/lib/api-client";
import { formatDhakaDateString } from "@/lib/date";
import {
  formatNumber,
  formatTime12h,
  WEEKDAY_LABELS,
  type Locale,
} from "@/lib/i18n";
import { useBranches, useCreateToken, usePatientMe } from "@/hooks/queries";
import { useAppStore } from "@/stores/use-app-store";
import { cn } from "@/lib/utils";
import type { BranchItem, StaffTokenItem } from "@/hooks/queries/types";

function localDateToYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function ymdToLocalDate(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function getBookingErrorMessage(error: unknown, locale: Locale): string {
  if (error instanceof ApiClientError) {
    if (error.code === "LUNCH_BREAK_CONFLICT") {
      return locale === "bn"
        ? "এই সময়ে মধ্যাহ্ন বিরতি রয়েছে। অন্য একটি খোলা তারিখ নির্বাচন করে আবার চেষ্টা করুন।"
        : "This consultation time conflicts with the lunch break. Choose another open date and try again.";
    }

    if (error.code === "CHAMBER_SLOTS_FULL") {
      return locale === "bn"
        ? "এই তারিখে চেম্বারের সময়ের মধ্যে আর কোনো পরামর্শের স্লট নেই। অন্য একটি খোলা তারিখ নির্বাচন করুন।"
        : "No consultation slots remain within chamber hours on this date. Choose another open date.";
    }

    return error.message;
  }

  return locale === "bn"
    ? "আপনার বুকিং সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।"
    : "Could not complete your booking. Please try again.";
}

function findNextOpenDate(branch: BranchItem, fromYmd: string): string | null {
  const activeDays = new Set(
    branch.schedules.filter((s) => s.isActive).map((s) => s.dayOfWeek),
  );
  if (activeDays.size === 0) return null;

  const cursor = ymdToLocalDate(fromYmd);
  for (let i = 0; i < 60; i++) {
    if (activeDays.has(cursor.getDay())) {
      return localDateToYmd(cursor);
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return null;
}

export default function PatientBookTokenPage() {
  const locale = useAppStore((state) => state.locale);
  const storeBranchId = useAppStore((state) => state.activeBranchId);
  const setActiveBranchId = useAppStore((state) => state.setActiveBranchId);
  const setActiveDate = useAppStore((state) => state.setActiveDate);

  const todayStr = formatDhakaDateString();

  const [selectedBranchId, setSelectedBranchId] = useState<string>(
    storeBranchId ?? "",
  );
  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr);
  const [chiefComplaint, setChiefComplaint] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bookedToken, setBookedToken] = useState<StaffTokenItem | null>(null);

  const { data: meRes, isLoading: meLoading } = usePatientMe();
  const { data: branchesRes, isLoading: branchesLoading } = useBranches({
    date: selectedDateStr,
  });
  const createToken = useCreateToken();

  const branches = useMemo(() => branchesRes?.data ?? [], [branchesRes?.data]);

  const effectiveBranchId =
    selectedBranchId && branches.some((b) => b.id === selectedBranchId)
      ? selectedBranchId
      : (branches[0]?.id ?? "");

  const selectedBranch =
    branches.find((b) => b.id === effectiveBranchId) ?? null;

  const activeWeekdays = useMemo(() => {
    if (!selectedBranch) return new Set<number>();
    return new Set(
      selectedBranch.schedules
        .filter((s) => s.isActive)
        .map((s) => s.dayOfWeek),
    );
  }, [selectedBranch]);

  const handleSelectBranch = (branch: BranchItem) => {
    setSelectedBranchId(branch.id);
    setErrorMsg(null);
    const activeDays = new Set(
      branch.schedules.filter((s) => s.isActive).map((s) => s.dayOfWeek),
    );
    const currentDayOfWeek = ymdToLocalDate(selectedDateStr).getDay();
    if (!activeDays.has(currentDayOfWeek)) {
      const nextOpen = findNextOpenDate(branch, todayStr);
      if (nextOpen) {
        setSelectedDateStr(nextOpen);
      }
    }
  };

  const isDateDisabled = (day: Date) => {
    const ymd = localDateToYmd(day);
    if (ymd < todayStr) return true;
    if (!selectedBranch) return false;
    return !activeWeekdays.has(day.getDay());
  };

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedBranch) {
      setErrorMsg("Please select a clinic branch.");
      return;
    }

    if (!selectedBranch.isOpenOnDate) {
      setErrorMsg(
        `${selectedBranch.name} is closed on ${selectedDateStr}. Please choose an open day.`,
      );
      return;
    }

    try {
      const res = await createToken.mutateAsync({
        branchId: selectedBranch.id,
        appointmentDate: selectedDateStr,
        chiefComplaint: chiefComplaint.trim() || null,
      });

      setActiveBranchId(selectedBranch.id);
      setActiveDate(selectedDateStr);
      setBookedToken(res.data);

      toast.add({
        title: `Token #${res.data.tokenNumber} booked!`,
        description: `${selectedBranch.name} on ${selectedDateStr} (est. ${formatTime12h(res.data.scheduledTime, locale)})`,
        type: "success",
      });
    } catch (error) {
      const msg = getBookingErrorMessage(error, locale);
      setErrorMsg(msg);
      toast.add({
        title: "Booking failed",
        description: msg,
        type: "error",
      });
    }
  };

  if (meLoading || (branchesLoading && !branchesRes)) {
    return (
      <Loader
        label={
          locale === "bn"
            ? "বুকিং তথ্য লোড হচ্ছে..."
            : "Loading branches and schedules..."
        }
      />
    );
  }

  // Gate if profile is incomplete
  if (!meRes?.meta?.profileCompleted || !meRes.data.profile) {
    return (
      <div className="mx-auto max-w-xl">
        <Card className="border-primary/30">
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <UserCheckIcon className="size-6" />
            </div>
            <CardTitle>Complete Your Profile First</CardTitle>
            <CardDescription>
              Before booking your first chamber token, please enter your phone
              number, age, and gender so we can issue your Patient Code.
            </CardDescription>
          </CardHeader>
          <CardFooter className="justify-center">
            <Link
              href="/patient/profile"
              className={buttonVariants({ className: "gap-1.5" })}
            >
              <UserCheckIcon className="size-4" />
              Go to Profile Setup
            </Link>
          </CardFooter>
        </Card>
      </div>
    );
  }

  // Booking Confirmation Screen
  if (bookedToken) {
    return (
      <div className="mx-auto max-w-lg">
        <Card className="border-emerald-200 bg-card shadow-sm">
          <CardHeader className="items-center text-center">
            <div className="mb-2 flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
              <CheckCircle2Icon className="size-8" />
            </div>
            <CardTitle className="text-2xl">Appointment Confirmed</CardTitle>
            <CardDescription>
              Your live token has been reserved. Keep track of the queue from
              your dashboard.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-2xl border border-primary/25 bg-primary/5 p-5 text-center">
              <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                Your Token Number
              </p>
              <p className="mt-1 font-mono text-5xl font-extrabold text-primary tabular-nums">
                #
                {formatNumber(bookedToken.tokenNumber, locale, { padStart: 2 })}
              </p>
              <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-foreground">
                <ClockIcon className="size-4 text-primary" />
                Est. Turn: {formatTime12h(bookedToken.scheduledTime, locale)}
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-4 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Branch</span>
                <span className="font-medium text-right">
                  {bookedToken.branch.name}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Address</span>
                <span className="text-right text-xs text-foreground">
                  {bookedToken.branch.address}, {bookedToken.branch.city}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Date</span>
                <span className="font-mono font-medium">
                  {bookedToken.appointmentDate.slice(0, 10)}
                </span>
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-2 sm:flex-row">
            <Link
              href="/patient"
              className={buttonVariants({ className: "w-full gap-1.5" })}
            >
              <TicketIcon className="size-4" />
              Track Live Queue
            </Link>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => {
                setBookedToken(null);
                setChiefComplaint("");
              }}
            >
              Book Another Date
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  const remaining = selectedBranch?.dailyStats?.remainingTokens ?? 0;
  const booked = selectedBranch?.dailyStats?.bookedCount ?? 0;
  const limit = selectedBranch?.dailyTokenLimit ?? 0;
  const isFull = selectedBranch ? remaining <= 0 : false;
  const canSubmit = Boolean(
    selectedBranch && selectedBranch.isOpenOnDate && !isFull,
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {locale === "bn" ? "অনলাইন টোকেন বুকিং" : "Book Appointment Token"}
        </h1>
        <p className="text-sm text-muted-foreground">
          Choose a chamber branch and an open day to reserve your sequential
          token online.
        </p>
      </div>

      {branches.length === 0 ? (
        <Card className="border-dashed">
          <CardHeader className="items-center py-10 text-center">
            <Building2Icon className="mb-2 size-8 text-muted-foreground" />
            <CardTitle className="text-base">
              No active clinic branches available
            </CardTitle>
            <CardDescription>
              Please check back later or contact the clinic directly.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <form onSubmit={handleBook} className="space-y-6">
          {/* Step 1: Select Branch */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                1. Select Chamber Branch
              </CardTitle>
              <CardDescription>
                Pick the chamber location you want to visit.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {branches.map((branch) => {
                const isSelected = branch.id === effectiveBranchId;
                const openDays = branch.schedules.filter((s) => s.isActive);
                const lunchSchedules = openDays.filter(
                  (schedule) =>
                    schedule.lunchStartTime && schedule.lunchEndTime,
                );

                return (
                  <button
                    key={branch.id}
                    type="button"
                    onClick={() => handleSelectBranch(branch)}
                    className={cn(
                      "flex flex-col justify-between gap-3 rounded-xl border p-4 text-left transition-all",
                      isSelected
                        ? "border-primary bg-primary/5 ring-2 ring-primary/25"
                        : "border-border bg-card hover:border-primary/40",
                    )}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">
                          {branch.name}
                        </span>
                        {isSelected && (
                          <Badge className="bg-primary text-primary-foreground text-[10px]">
                            Selected
                          </Badge>
                        )}
                      </div>
                      <p className="flex items-center gap-1 text-xs text-muted-foreground">
                        <MapPinIcon className="size-3.5 shrink-0" />
                        <span>
                          {branch.address}, {branch.city}
                        </span>
                      </p>
                      <p className="flex items-center gap-1 text-xs text-muted-foreground">
                        <PhoneIcon className="size-3 shrink-0" />
                        <span>{branch.contactPhone}</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {openDays.length === 0 ? (
                        <span className="text-[11px] text-muted-foreground">
                          No weekly hours configured
                        </span>
                      ) : (
                        openDays.map((s) => (
                          <Badge
                            key={s.dayOfWeek}
                            variant="secondary"
                            className="bg-primary/10 text-primary text-[10px]"
                          >
                            {WEEKDAY_LABELS[locale][s.dayOfWeek]}
                          </Badge>
                        ))
                      )}
                    </div>

                    {lunchSchedules.length > 0 && (
                      <div className="space-y-1.5 border-t border-border/70 pt-2">
                        <p className="flex items-center gap-1 text-[11px] font-medium text-amber-800">
                          <CoffeeIcon className="size-3.5 shrink-0" />
                          {locale === "bn"
                            ? "মধ্যাহ্ন বিরতি:"
                            : "Lunch breaks:"}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {lunchSchedules.map((schedule) => (
                            <Badge
                              key={schedule.dayOfWeek}
                              variant="outline"
                              className="border-amber-200 bg-amber-50 text-[10px] font-normal text-amber-900"
                            >
                              {WEEKDAY_LABELS[locale][schedule.dayOfWeek]}{" "}
                              {formatTime12h(schedule.lunchStartTime, locale)}–
                              {formatTime12h(schedule.lunchEndTime, locale)}
                            </Badge>
                          ))}
                        </div>
                        <p className="text-[10px] text-muted-foreground">
                          {locale === "bn"
                            ? "এই সময়ে কোনো পরামর্শ দেওয়া হবে না।"
                            : "No consultations are scheduled during these times."}
                        </p>
                      </div>
                    )}
                  </button>
                );
              })}
            </CardContent>
          </Card>

          {/* Step 2 & 3: Calendar + Summary & Confirm */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CalendarIcon className="size-4 text-primary" />
                  <span>2. Choose an Open Chamber Day</span>
                </CardTitle>
                <CardDescription>
                  Closed weekdays and past dates are automatically disabled.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex justify-center">
                <Calendar
                  mode="single"
                  selected={ymdToLocalDate(selectedDateStr)}
                  onSelect={(day) => {
                    if (day) {
                      setSelectedDateStr(localDateToYmd(day));
                      setErrorMsg(null);
                    }
                  }}
                  disabled={isDateDisabled}
                  className="rounded-xl border border-border"
                />
              </CardContent>
            </Card>

            <Card className="flex flex-col justify-between lg:col-span-6">
              <CardHeader>
                <CardTitle className="text-base">
                  3. Review &amp; Confirm Booking
                </CardTitle>
                <CardDescription>
                  Live availability for{" "}
                  <strong>{selectedBranch?.name ?? "selected branch"}</strong>{" "}
                  on <strong>{selectedDateStr}</strong>.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                {selectedBranch && (
                  <div className="space-y-2 rounded-xl border border-border bg-muted/35 p-3.5 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">
                        Chamber Status
                      </span>
                      {selectedBranch.isOpenOnDate ? (
                        <Badge className="bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
                          Open (
                          {formatTime12h(
                            selectedBranch.scheduleForDate?.startTime,
                            locale,
                          )}{" "}
                          –{" "}
                          {formatTime12h(
                            selectedBranch.scheduleForDate?.endTime,
                            locale,
                          )}
                          )
                        </Badge>
                      ) : (
                        <Badge variant="destructive">
                          Closed on {selectedDateStr}
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">
                        Tokens Remaining
                      </span>
                      <span
                        className={cn(
                          "font-semibold",
                          isFull ? "text-destructive" : "text-primary",
                        )}
                      >
                        {formatNumber(remaining, locale)} of{" "}
                        {formatNumber(limit, locale)} available (
                        {formatNumber(booked, locale)} booked)
                      </span>
                    </div>
                  </div>
                )}

                {selectedBranch?.isOpenOnDate &&
                  selectedBranch.scheduleForDate?.lunchStartTime &&
                  selectedBranch.scheduleForDate.lunchEndTime && (
                    <div
                      role="note"
                      className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-950"
                    >
                      <CoffeeIcon className="mt-0.5 size-4 shrink-0 text-amber-700" />
                      <div>
                        <p className="font-semibold">
                          {locale === "bn"
                            ? "মধ্যাহ্ন বিরতি"
                            : "Lunch break"}
                          :{" "}
                          {formatTime12h(
                            selectedBranch.scheduleForDate.lunchStartTime,
                            locale,
                          )}{" "}
                          –{" "}
                          {formatTime12h(
                            selectedBranch.scheduleForDate.lunchEndTime,
                            locale,
                          )}
                        </p>
                        <p className="text-xs text-amber-900/80">
                          {locale === "bn"
                            ? "এই সময়ে কোনো পরামর্শের সময় নির্ধারিত হবে না।"
                            : "No consultations are scheduled during this time."}
                        </p>
                      </div>
                    </div>
                  )}

                <Field>
                  <FieldLabel htmlFor="book-complaint">
                    Chief Complaint / Reason for Visit (optional)
                  </FieldLabel>
                  <Textarea
                    id="book-complaint"
                    rows={3}
                    maxLength={500}
                    value={chiefComplaint}
                    onChange={(e) => setChiefComplaint(e.target.value)}
                    placeholder="Briefly describe your main symptoms or follow-up reason..."
                  />
                </Field>

                {errorMsg && (
                  <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    {errorMsg}
                  </p>
                )}
              </CardContent>

              <CardFooter>
                <Button
                  type="submit"
                  className="w-full gap-1.5"
                  disabled={!canSubmit || createToken.isPending}
                >
                  <TicketIcon className="size-4" />
                  <span>
                    {createToken.isPending
                      ? "Booking Token..."
                      : isFull
                        ? "Daily Limit Reached"
                        : "Confirm Appointment Token"}
                  </span>
                </Button>
              </CardFooter>
            </Card>
          </div>
        </form>
      )}
    </div>
  );
}
