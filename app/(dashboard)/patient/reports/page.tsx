"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
  EyeIcon,
  FileTextIcon,
  FolderHeartIcon,
  PlusIcon,
  SearchIcon,
  StethoscopeIcon,
  UploadCloudIcon,
  UserCheckIcon,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import Loader from "@/components/Loader";
import {
  getReportTypeMeta,
  ReportUploadDropzone,
} from "@/components/reports/ReportUploadDropzone";
import { ReportPreviewModal } from "@/components/reports/ReportPreviewModal";
import { usePatientMe, useReports } from "@/hooks/queries";
import type { MedicalReportItem, ReportType } from "@/hooks/queries/types";
import { useAppStore } from "@/stores/use-app-store";
import { formatNumber } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type ReportFilterTab = "ALL" | ReportType;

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

export default function PatientReportsPage() {
  const locale = useAppStore((state) => state.locale);
  const [activeTab, setActiveTab] = useState<ReportFilterTab>("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);

  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [previewReport, setPreviewReport] = useState<MedicalReportItem | null>(
    null,
  );
  const [previewOpen, setPreviewOpen] = useState(false);

  const { data: meRes, isLoading: meLoading } = usePatientMe();
  const profileCompleted = Boolean(
    meRes?.meta?.profileCompleted && meRes?.data?.profile,
  );

  const {
    data: reportsRes,
    isLoading: reportsLoading,
    isError,
    refetch,
  } = useReports({
    reportType: activeTab === "ALL" ? undefined : activeTab,
    search: appliedSearch || undefined,
    page,
    limit: 12,
    enabled: !meLoading,
  });

  const reports = reportsRes?.data ?? [];
  const meta = reportsRes?.meta;
  const counts = meta?.countsByType ?? {
    LAB: 0,
    IMAGING: 0,
    PREVIOUS_RX: 0,
    all: 0,
  };
  const totalPages = meta?.totalPages ?? 1;

  const handleTabChange = (value: string) => {
    setActiveTab(value as ReportFilterTab);
    setPage(1);
  };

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

  const handleOpenPreview = (report: MedicalReportItem) => {
    setPreviewReport(report);
    setPreviewOpen(true);
  };

  if (meLoading || (reportsLoading && !reportsRes)) {
    return (
      <Loader
        label={
          locale === "bn"
            ? "মেডিকেল রিপোর্ট লোড হচ্ছে..."
            : "Loading your medical reports..."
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
              {locale === "bn" ? "মেডিকেল রিপোর্ট" : "Medical Reports"}
            </h1>
            <Badge variant="secondary" className="font-mono">
              {formatNumber(counts.all, locale)}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {locale === "bn"
              ? "আপনার ল্যাব টেস্ট, এক্স-রে/স্ক্যান এবং পূর্বের প্রেসক্রিপশন আপলোড ও সংরক্ষণ করুন।"
              : "Upload and organize your lab tests, imaging scans, and previous prescriptions for your doctor."}
          </p>
        </div>

        <Button
          size="sm"
          disabled={!profileCompleted}
          onClick={() => setUploadDialogOpen(true)}
          className="gap-1.5 self-start sm:self-auto"
        >
          <PlusIcon className="size-4" />
          <span>{locale === "bn" ? "রিপোর্ট আপলোড" : "Upload Report"}</span>
        </Button>
      </div>

      {/* Incomplete Profile Banner */}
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
                    : "Complete Your Patient Profile First"}
                </CardTitle>
                <CardDescription>
                  {locale === "bn"
                    ? "রিপোর্ট আপলোড করার আগে আপনার প্রোফাইল তথ্য সংরক্ষণ করুন।"
                    : "Please set up your patient profile before uploading diagnostic reports."}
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

      {/* Inline Dropzone when patient has 0 reports and profile is ready */}
      {profileCompleted && counts.all === 0 && !appliedSearch && !isError && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UploadCloudIcon className="size-4 text-primary" />
              <span>
                {locale === "bn"
                  ? "আপনার প্রথম মেডিকেল রিপোর্ট আপলোড করুন"
                  : "Upload Your First Medical Report"}
              </span>
            </CardTitle>
            <CardDescription>
              {locale === "bn"
                ? "চেম্বারে দেখানোর আগে রিপোর্ট আপলোড করলে ডাক্তার দ্রুত আপনার ইতিহাস দেখতে পারবেন।"
                : "Upload blood tests, scans, or past prescriptions ahead of your chamber visit so your doctor can review them immediately."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ReportUploadDropzone />
          </CardContent>
        </Card>
      )}

      {/* Filter Tabs & Search */}
      {(counts.all > 0 || appliedSearch) && (
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <Tabs value={activeTab} onValueChange={handleTabChange}>
            <TabsList className="flex-wrap h-auto">
              <TabsTrigger value="ALL" className="gap-1.5">
                <span>{locale === "bn" ? "সব" : "All"}</span>
                <span className="rounded bg-background/80 px-1.5 font-mono text-[11px]">
                  {formatNumber(counts.all, locale)}
                </span>
              </TabsTrigger>
              <TabsTrigger value="LAB" className="gap-1.5">
                <span>{locale === "bn" ? "ল্যাব" : "Lab"}</span>
                <span className="rounded bg-background/80 px-1.5 font-mono text-[11px]">
                  {formatNumber(counts.LAB, locale)}
                </span>
              </TabsTrigger>
              <TabsTrigger value="IMAGING" className="gap-1.5">
                <span>{locale === "bn" ? "ইমেজিং" : "Imaging"}</span>
                <span className="rounded bg-background/80 px-1.5 font-mono text-[11px]">
                  {formatNumber(counts.IMAGING, locale)}
                </span>
              </TabsTrigger>
              <TabsTrigger value="PREVIOUS_RX" className="gap-1.5">
                <span>{locale === "bn" ? "পূর্বের Rx" : "Previous Rx"}</span>
                <span className="rounded bg-background/80 px-1.5 font-mono text-[11px]">
                  {formatNumber(counts.PREVIOUS_RX, locale)}
                </span>
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <form
            onSubmit={handleSearchSubmit}
            className="flex items-center gap-2 lg:w-80"
          >
            <div className="relative flex-1">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={
                  locale === "bn" ? "রিপোর্ট খুঁজুন..." : "Search reports..."
                }
                className="pl-9"
              />
            </div>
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
          </form>
        </div>
      )}

      {/* Error State */}
      {isError && (
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle className="text-base text-destructive">
              {locale === "bn"
                ? "রিপোর্ট লোড করা যায়নি"
                : "Could not load your medical reports"}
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

      {/* Empty Filtered State */}
      {!isError &&
        reports.length === 0 &&
        (counts.all > 0 || appliedSearch || !profileCompleted) && (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
              <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <FolderHeartIcon className="size-6" />
              </div>
              <div className="space-y-1">
                <p className="font-semibold">
                  {appliedSearch
                    ? locale === "bn"
                      ? "কোনো রিপোর্ট পাওয়া যায়নি"
                      : "No matching reports"
                    : locale === "bn"
                      ? "এই বিভাগে কোনো রিপোর্ট নেই"
                      : "No reports in this category"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {appliedSearch
                    ? `No reports matched "${appliedSearch}".`
                    : "Upload a report or switch to another category tab."}
                </p>
              </div>
              {appliedSearch ? (
                <Button variant="outline" size="sm" onClick={handleClearSearch}>
                  {locale === "bn" ? "অনুসন্ধান মুছুন" : "Clear search"}
                </Button>
              ) : activeTab !== "ALL" ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleTabChange("ALL")}
                >
                  {locale === "bn" ? "সব রিপোর্ট দেখুন" : "Show all reports"}
                </Button>
              ) : null}
            </CardContent>
          </Card>
        )}

      {/* Report Gallery Grid */}
      {!isError && reports.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {reports.map((report) => {
            const isPdf = report.fileFormat.toLowerCase() === "pdf";
            const typeMeta = getReportTypeMeta(report.reportType);

            return (
              <Card
                key={report.id}
                className="flex flex-col overflow-hidden transition-colors hover:border-primary/40"
              >
                {/* Visual Preview Thumbnail */}
                <button
                  type="button"
                  onClick={() => handleOpenPreview(report)}
                  className="group relative flex h-40 w-full items-center justify-center overflow-hidden border-b bg-muted/40 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {isPdf ? (
                    <div className="flex flex-col items-center gap-2 text-rose-600 dark:text-rose-400">
                      <div className="flex size-14 items-center justify-center rounded-2xl bg-rose-100/90 transition-transform group-hover:scale-105 dark:bg-rose-950/70">
                        <FileTextIcon className="size-7" />
                      </div>
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-wider">
                        PDF Document
                      </span>
                    </div>
                  ) : (
                    <Image
                      src={report.cloudinaryUrl}
                      alt={report.title}
                      fill
                      unoptimized
                      className="object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  )}
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    <Badge
                      variant="outline"
                      className={cn(
                        "bg-background/90 text-[11px] backdrop-blur-xs",
                        typeMeta.badgeClass,
                      )}
                    >
                      {locale === "bn" ? typeMeta.labelBn : typeMeta.label}
                    </Badge>
                  </div>
                  <Badge
                    variant="secondary"
                    className="absolute top-2.5 right-2.5 bg-background/90 font-mono text-[10px] uppercase backdrop-blur-xs"
                  >
                    {report.fileFormat}
                  </Badge>
                </button>

                <CardHeader className="pb-2">
                  <CardTitle className="line-clamp-2 text-sm leading-snug">
                    {report.title}
                  </CardTitle>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    {report.testDate && (
                      <span className="inline-flex items-center gap-1">
                        <CalendarIcon className="size-3" />
                        <span>{formatShortDate(report.testDate)}</span>
                      </span>
                    )}
                    <span>
                      {locale === "bn" ? "আপলোড:" : "Added"}{" "}
                      {formatShortDate(report.uploadedAt)}
                    </span>
                  </div>
                </CardHeader>

                {report.doctorNotes && (
                  <CardContent className="pt-0 pb-2">
                    <div className="rounded-md bg-muted/50 px-2.5 py-1.5 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1 font-medium text-foreground">
                        <StethoscopeIcon className="size-3 text-primary" />
                        <span>Doctor note:</span>
                      </span>{" "}
                      <span className="line-clamp-2">{report.doctorNotes}</span>
                    </div>
                  </CardContent>
                )}

                <CardFooter className="mt-auto flex items-center justify-between gap-2 border-t pt-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleOpenPreview(report)}
                    className="flex-1 gap-1.5"
                  >
                    <EyeIcon className="size-3.5" />
                    <span>{locale === "bn" ? "দেখুন" : "Preview"}</span>
                  </Button>
                  <a
                    href={report.cloudinaryUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      buttonVariants({ variant: "outline", size: "icon-sm" }),
                    )}
                    title="Open in new tab"
                    aria-label={`Open ${report.title} in new tab`}
                  >
                    <ExternalLinkIcon className="size-3.5" />
                  </a>
                </CardFooter>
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

      {/* Upload Report Modal */}
      <Dialog open={uploadDialogOpen} onOpenChange={setUploadDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UploadCloudIcon className="size-4 text-primary" />
              <span>
                {locale === "bn"
                  ? "মেডিকেল রিপোর্ট আপলোড করুন"
                  : "Upload Medical Report"}
              </span>
            </DialogTitle>
            <DialogDescription>
              {locale === "bn"
                ? "PDF বা ছবির ফাইল (JPG, PNG, WEBP) আপলোড করুন।"
                : "Upload a PDF or image scan (JPG, PNG, WEBP) to attach to your clinical dossier."}
            </DialogDescription>
          </DialogHeader>
          <ReportUploadDropzone
            disabled={!profileCompleted}
            onSuccess={() => setUploadDialogOpen(false)}
          />
        </DialogContent>
      </Dialog>

      {/* PDF / Image Preview Modal */}
      <ReportPreviewModal
        report={previewReport}
        open={previewOpen}
        onOpenChange={setPreviewOpen}
      />
    </div>
  );
}
