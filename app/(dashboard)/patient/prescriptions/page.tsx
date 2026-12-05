"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Building2Icon,
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  FileTextIcon,
  FlaskConicalIcon,
  LockIcon,
  PillIcon,
  PrinterIcon,
  SearchIcon,
  TicketIcon,
  UserCheckIcon,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import Loader from "@/components/Loader";
import { PrescriptionPrintModal } from "@/components/prescriptions/PrescriptionPrintA4";
import { usePatientMe, usePrescriptions } from "@/hooks/queries";
import type { PrescriptionDetail } from "@/hooks/queries/types";
import { useAppStore } from "@/stores/use-app-store";
import { formatNumber } from "@/lib/i18n";
import { cn } from "@/lib/utils";

function formatShortDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  }).format(date);
}

export default function PatientPrescriptionsPage() {
  const locale = useAppStore((state) => state.locale);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedRx, setSelectedRx] = useState<PrescriptionDetail | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const { data: meRes, isLoading: meLoading } = usePatientMe();
  const profileCompleted = Boolean(
    meRes?.meta?.profileCompleted && meRes?.data?.profile,
  );

  const {
    data: rxRes,
    isLoading: rxLoading,
    isError,
    refetch,
  } = usePrescriptions({
    search: appliedSearch || undefined,
    page,
    limit: 10,
    enabled: !meLoading,
  });

  const prescriptions = rxRes?.data ?? [];
  const meta = rxRes?.meta;
  const total = meta?.total ?? prescriptions.length;
  const totalPages = meta?.totalPages ?? 1;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  };

  const handleClearSearch = () => {
    setSearchInput("");
    setAppliedSearch("");
    setPage(1);
  };

  const handleOpenPrescription = (rx: PrescriptionDetail) => {
    setSelectedRx(rx);
    setModalOpen(true);
  };

  if (meLoading || (rxLoading && !rxRes)) {
    return (
      <Loader
        label={
          locale === "bn"
            ? "আপনার প্রেসক্রিপশন লোড হচ্ছে..."
            : "Loading your prescriptions..."
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              {locale === "bn" ? "আমার প্রেসক্রিপশন" : "My Prescriptions"}
            </h1>
            <Badge variant="secondary" className="font-mono">
              {formatNumber(total, locale)}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {locale === "bn"
              ? "আপনার সকল ডিজিটাল প্রেসক্রিপশন দেখুন এবং যেকোনো সময় A4 কপি প্রিন্ট করুন।"
              : "Review your past clinical prescriptions and print clean A4 copies anytime."}
          </p>
        </div>
        <Link
          href="/patient/book"
          className={cn(
            buttonVariants({ variant: "default", size: "sm" }),
            "gap-1.5 self-start sm:self-auto",
          )}
        >
          <TicketIcon className="size-4" />
          <span>{locale === "bn" ? "নতুন টোকেন বুক করুন" : "Book Token"}</span>
        </Link>
      </div>

      {/* Incomplete profile prompt */}
      {!profileCompleted && (
        <Card className="border-primary/30 bg-primary/5">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                <UserCheckIcon className="size-5" />
              </div>
              <div>
                <CardTitle className="text-base">
                  {locale === "bn"
                    ? "প্রথমে আপনার প্রোফাইল সম্পূর্ণ করুন"
                    : "Complete Your Patient Profile"}
                </CardTitle>
                <CardDescription>
                  {locale === "bn"
                    ? "আপনার ডিজিটাল প্রেসক্রিপশন এবং ভিজিট ইতিহাস পেতে প্রোফাইল সেটআপ করুন।"
                    : "Set up your patient profile to receive and archive digital prescriptions."}
                </CardDescription>
              </div>
            </div>
            <Link
              href="/patient/profile"
              className={cn(
                buttonVariants({ variant: "default", size: "sm" }),
                "shrink-0",
              )}
            >
              {locale === "bn" ? "প্রোফাইল সেটআপ" : "Setup Profile"}
            </Link>
          </CardHeader>
        </Card>
      )}

      {/* Search Bar */}
      <form
        onSubmit={handleSearchSubmit}
        className="flex flex-col gap-2 sm:flex-row sm:items-center"
      >
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={
              locale === "bn"
                ? "প্রেসক্রিপশন কোড (RX-...) বা রোগের নাম দিয়ে খুঁজুন..."
                : "Search by prescription code (RX-...) or diagnosis..."
            }
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-2">
          <Button type="submit" size="sm" variant="secondary">
            {locale === "bn" ? "খুঁজুন" : "Search"}
          </Button>
          {appliedSearch && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={handleClearSearch}
            >
              {locale === "bn" ? "মুছুন" : "Clear"}
            </Button>
          )}
        </div>
      </form>

      {/* Error State */}
      {isError && (
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle className="text-base text-destructive">
              {locale === "bn"
                ? "প্রেসক্রিপশন লোড করা যায়নি"
                : "Could not load your prescriptions"}
            </CardTitle>
            <CardDescription>
              {locale === "bn"
                ? "অনুগ্রহ করে ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।"
                : "Please check your connection and try again."}
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              {locale === "bn" ? "আবার চেষ্টা করুন" : "Retry"}
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* Empty State */}
      {!isError && prescriptions.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <FileTextIcon className="size-6" />
            </div>
            <div className="space-y-1">
              <p className="font-semibold">
                {appliedSearch
                  ? locale === "bn"
                    ? "কোনো প্রেসক্রিপশন পাওয়া যায়নি"
                    : "No matching prescriptions"
                  : locale === "bn"
                    ? "এখনো কোনো ডিজিটাল প্রেসক্রিপশন নেই"
                    : "No digital prescriptions yet"}
              </p>
              <p className="max-w-md text-sm text-muted-foreground">
                {appliedSearch
                  ? locale === "bn"
                    ? `"${appliedSearch}" এর জন্য কোনো ফলাফল নেই।`
                    : `No prescriptions matched "${appliedSearch}".`
                  : locale === "bn"
                    ? "ডাক্তার দেখানোর পর আপনার প্রেসক্রিপশন স্বয়ংক্রিয়ভাবে এখানে সংরক্ষিত হবে।"
                    : "After your doctor completes a consultation, your digital prescription will appear here automatically."}
              </p>
            </div>
            {appliedSearch ? (
              <Button variant="outline" size="sm" onClick={handleClearSearch}>
                {locale === "bn" ? "সব দেখুন" : "Show all prescriptions"}
              </Button>
            ) : (
              <Link
                href="/patient/book"
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "mt-1",
                )}
              >
                {locale === "bn" ? "অ্যাপয়েন্টমেন্ট বুক করুন" : "Book an Appointment"}
              </Link>
            )}
          </CardContent>
        </Card>
      )}

      {/* Prescriptions List */}
      {!isError && prescriptions.length > 0 && (
        <div className="grid gap-4">
          {prescriptions.map((rx) => {
            const visibleMeds = rx.medicines.slice(0, 3);
            const extraMedCount = Math.max(0, rx.medicines.length - 3);
            const visitDate = formatShortDate(
              rx.token?.appointmentDate ?? rx.createdAt,
            );
            const followUp = rx.followUpDate
              ? formatShortDate(rx.followUpDate)
              : null;

            return (
              <Card
                key={rx.id}
                className="transition-colors hover:border-primary/40"
              >
                <CardHeader className="pb-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="outline"
                          className="border-primary/30 bg-primary/5 font-mono text-primary"
                        >
                          {rx.prescriptionCode}
                        </Badge>
                        {rx.token && (
                          <Badge variant="secondary" className="font-mono">
                            {locale === "bn" ? "টোকেন" : "Token"} #
                            {formatNumber(rx.token.tokenNumber, locale, {
                              padStart: 2,
                            })}
                          </Badge>
                        )}
                        {rx.effectiveIsLocked && (
                          <Badge
                            variant="outline"
                            className="gap-1 text-muted-foreground"
                          >
                            <LockIcon className="size-3" />
                            <span>{locale === "bn" ? "চূড়ান্ত" : "Finalized"}</span>
                          </Badge>
                        )}
                      </div>
                      <CardTitle className="text-base leading-snug">
                        {rx.diagnosis}
                      </CardTitle>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <CalendarIcon className="size-3.5" />
                          <span>{visitDate}</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Building2Icon className="size-3.5" />
                          <span>
                            {rx.branch.name}, {rx.branch.city}
                          </span>
                        </span>
                      </div>
                    </div>

                    <Button
                      size="sm"
                      onClick={() => handleOpenPrescription(rx)}
                      className="gap-1.5 self-start shrink-0"
                    >
                      <PrinterIcon className="size-4" />
                      <span>
                        {locale === "bn" ? "দেখুন ও প্রিন্ট (A4)" : "View & Print A4"}
                      </span>
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 pt-0">
                  {/* Medicines Preview */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground mr-1">
                      <PillIcon className="size-3.5 text-primary" />
                      <span>
                        {formatNumber(rx.medicines.length, locale)}{" "}
                        {locale === "bn" ? "ওষুধ:" : "Rx:"}
                      </span>
                    </span>
                    {visibleMeds.map((med) => (
                      <Badge
                        key={med.id}
                        variant="secondary"
                        className="font-normal"
                      >
                        <span className="font-medium">{med.medicineName}</span>
                        <span className="ml-1 font-mono text-[11px] text-muted-foreground">
                          ({med.dosage})
                        </span>
                      </Badge>
                    ))}
                    {extraMedCount > 0 && (
                      <Badge variant="outline" className="text-xs">
                        +{formatNumber(extraMedCount, locale)}{" "}
                        {locale === "bn" ? "আরো" : "more"}
                      </Badge>
                    )}
                  </div>

                  {/* Tests & Follow-up strip */}
                  {(rx.recommendedTests.length > 0 || followUp) && (
                    <div className="flex flex-wrap items-center gap-3 border-t pt-2.5 text-xs">
                      {rx.recommendedTests.length > 0 && (
                        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                          <FlaskConicalIcon className="size-3.5 text-sky-600" />
                          <span>
                            {formatNumber(rx.recommendedTests.length, locale)}{" "}
                            {locale === "bn"
                              ? "টি টেস্ট পরামর্শ"
                              : rx.recommendedTests.length === 1
                                ? "advised test"
                                : "advised tests"}
                          </span>
                        </span>
                      )}
                      {followUp && (
                        <span className="inline-flex items-center gap-1.5 font-medium text-primary">
                          <CalendarIcon className="size-3.5" />
                          <span>
                            {locale === "bn" ? "পরবর্তী ফলো-আপ:" : "Follow-up:"}{" "}
                            {followUp}
                          </span>
                        </span>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {!isError && totalPages > 1 && (
        <div className="flex items-center justify-between border-t pt-4 text-sm">
          <p className="text-muted-foreground">
            {locale === "bn"
              ? `পৃষ্ঠা ${formatNumber(page, locale)} / ${formatNumber(totalPages, locale)}`
              : `Page ${page} of ${totalPages}`}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="gap-1"
            >
              <ChevronLeftIcon className="size-4" />
              <span>{locale === "bn" ? "পূর্ববর্তী" : "Previous"}</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="gap-1"
            >
              <span>{locale === "bn" ? "পরবর্তী" : "Next"}</span>
              <ChevronRightIcon className="size-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Reusable A4 Print Sheet Modal */}
      <PrescriptionPrintModal
        prescriptionId={selectedRx?.id ?? null}
        fallbackPrescription={selectedRx}
        open={modalOpen}
        onOpenChange={setModalOpen}
      />
    </div>
  );
}
