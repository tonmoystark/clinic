"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeftIcon, ChartNoAxesCombinedIcon } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAnalyticsOverview, useBranches } from "@/hooks/queries";
import { useAppStore } from "@/stores/use-app-store";
import { formatDhakaDateString } from "@/lib/date";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function addDateDays(dateStr: string, days: number): string {
  const date = new Date(`${dateStr}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function getRangeError(from: string, to: string): string | null {
  if (!from || !to) return "Both start and end dates are required.";
  if (from > to) return "`from` must be on or before `to`.";

  const start = new Date(`${from}T00:00:00.000Z`);
  const end = new Date(`${to}T00:00:00.000Z`);
  const days =
    Math.floor((end.getTime() - start.getTime()) / MS_PER_DAY) + 1;
  if (days > 90) return "Analytics date range cannot exceed 90 days.";
  return null;
}

export default function DoctorAnalyticsPage() {
  const locale = useAppStore((state) => state.locale);
  const today = useMemo(() => formatDhakaDateString(), []);
  const [from, setFrom] = useState(() => addDateDays(today, -6));
  const [to, setTo] = useState(today);
  const [branchId, setBranchId] = useState("all");

  const rangeError = getRangeError(from, to);
  const analytics = useAnalyticsOverview(
    {
      from,
      to,
      branchId,
    },
    rangeError === null,
  );
  const branches = useBranches({ includeInactive: false });
  const branchItems = branches.data?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <ChartNoAxesCombinedIcon className="size-6 text-primary" />
            {locale === "bn" ? "অপারেশনাল এনালিটিক্স" : "Operational Analytics"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {locale === "bn"
              ? "শাখা ও তারিখ অনুযায়ী ক্লিনিকের কার্যক্রম"
              : "Clinic operations by branch and date range"}
          </p>
        </div>

        <Link
          href="/doctor"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <ArrowLeftIcon />
          {locale === "bn" ? "লাইভ কিউ" : "Live Queue"}
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            {locale === "bn" ? "ফিল্টার" : "Filters"}
          </CardTitle>
          <CardDescription>
            {locale === "bn"
              ? "তারিখ ও শাখা নির্বাচন করুন"
              : "Choose a date range and branch"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="grid gap-1.5 text-sm">
              <span>{locale === "bn" ? "শুরুর তারিখ" : "From"}</span>
              <Input
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                aria-invalid={Boolean(rangeError)}
              />
            </label>
            <label className="grid gap-1.5 text-sm">
              <span>{locale === "bn" ? "শেষ তারিখ" : "To"}</span>
              <Input
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                aria-invalid={Boolean(rangeError)}
              />
            </label>
            <label className="grid gap-1.5 text-sm">
              <span>{locale === "bn" ? "শাখা" : "Branch"}</span>
              <Select value={branchId} onValueChange={(value) => setBranchId(value ?? "all")}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {locale === "bn" ? "সব সক্রিয় শাখা" : "All active branches"}
                  </SelectItem>
                  {branchItems.map((branch) => (
                    <SelectItem key={branch.id} value={branch.id}>
                      {branch.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <div className="flex items-end">
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => {
                  setFrom(addDateDays(today, -6));
                  setTo(today);
                  setBranchId("all");
                }}
              >
                {locale === "bn" ? "ডিফল্টে ফিরুন" : "Reset filters"}
              </Button>
            </div>
          </div>
          {rangeError && (
            <p className="mt-3 text-sm text-destructive">{rangeError}</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            {locale === "bn" ? "এনালিটিক্স ওভারভিউ" : "Analytics Overview"}
          </CardTitle>
          <CardDescription>
            {locale === "bn"
              ? "সর্বশেষ ৭ দিনের ডিফল্ট ডেটা"
              : "Default view: the latest 7 inclusive days"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {rangeError ? (
            <p className="text-sm text-muted-foreground">
              {locale === "bn"
                ? "অ্যানালিটিক্স দেখতে ফিল্টার সংশোধন করুন"
                : "Correct the filters to load analytics"}
            </p>
          ) : analytics.isLoading ? (
            <p className="text-sm text-muted-foreground">
              {locale === "bn" ? "ডেটা লোড হচ্ছে..." : "Loading analytics..."}
            </p>
          ) : analytics.isError ? (
            <div className="space-y-3">
              <p className="text-sm text-destructive">
                {analytics.error.message}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void analytics.refetch()}
              >
                {locale === "bn" ? "আবার চেষ্টা করুন" : "Try again"}
              </Button>
            </div>
          ) : analytics.data ? (
            <AnalyticsSections
              data={analytics.data.data}
              locale={locale}
            />
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

function AnalyticsSections({
  data,
  locale,
}: {
  data: NonNullable<
    ReturnType<typeof useAnalyticsOverview>["data"]
  >["data"];
  locale: "en" | "bn";
}) {
  const kpis = [
    {
      label: locale === "bn" ? "মোট বুকিং" : "Total Booked",
      value: data.kpis.totalBooked,
    },
    {
      label: locale === "bn" ? "পরীক্ষিত" : "Checked",
      value: data.kpis.checked,
    },
    {
      label: locale === "bn" ? "অনুপস্থিত" : "Absent",
      value: data.kpis.absent,
    },
    {
      label: locale === "bn" ? "বাতিল" : "Failed",
      value: data.kpis.failed,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((metric) => (
          <Metric key={metric.label} label={metric.label} value={metric.value} />
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              {locale === "bn" ? "দৈনিক প্রবণতা" : "Daily Trends"}
            </CardTitle>
            <CardDescription>
              {locale === "bn"
                ? "বুকিং, পরীক্ষিত এবং প্রেসক্রিপশন"
                : "Bookings, checked visits, and prescriptions"}
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.dailyTimeSeries}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="booked"
                  name={locale === "bn" ? "বুকিং" : "Booked"}
                  stroke="#0f766e"
                />
                <Line
                  type="monotone"
                  dataKey="checked"
                  name={locale === "bn" ? "পরীক্ষিত" : "Checked"}
                  stroke="#2563eb"
                />
                <Line
                  type="monotone"
                  dataKey="prescriptionsCreated"
                  name={locale === "bn" ? "প্রেসক্রিপশন" : "Prescriptions"}
                  stroke="#7c3aed"
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              {locale === "bn" ? "শাখা ব্যবহার" : "Branch Utilization"}
            </CardTitle>
            <CardDescription>
              {locale === "bn"
                ? "বুক করা শাখা ও ধারণক্ষমতা"
                : "Booked volume and capacity reached"}
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.branchUtilization}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="branchName" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Bar
                  dataKey="bookedCount"
                  name={locale === "bn" ? "বুকিং" : "Booked"}
                  fill="#0f766e"
                />
                <Bar
                  dataKey="dailyTokenLimit"
                  name={locale === "bn" ? "দৈনিক সীমা" : "Daily Limit"}
                  fill="#94a3b8"
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <SummaryCard
          title={locale === "bn" ? "লাঞ্চ-ব্রেক প্রভাব" : "Lunch-Break Impact"}
          rows={[
            [
              locale === "bn" ? "লাঞ্চসহ টোকেন" : "Tokens on lunch days",
              data.lunchBreakImpact.lunchBreakTokenCount,
            ],
            [
              locale === "bn" ? "লাঞ্চের আগে" : "Pre-lunch",
              data.lunchBreakImpact.preLunchCount,
            ],
            [
              locale === "bn" ? "লাঞ্চের পরে" : "Post-lunch",
              data.lunchBreakImpact.postLunchCount,
            ],
          ]}
        />
        <SummaryCard
          title={locale === "bn" ? "শাখা স্থানান্তর" : "Cross-Branch Mobility"}
          rows={[
            [
              locale === "bn" ? "অন্তর্মুখী" : "Incoming",
              data.crossBranchMobility.incomingCount,
            ],
            [
              locale === "bn" ? "বহির্মুখী" : "Outgoing",
              data.crossBranchMobility.outgoingCount,
            ],
            [
              locale === "bn" ? "শাখা জোড়" : "Branch pairs",
              data.crossBranchMobility.pairs.length,
            ],
          ]}
        />
        <SummaryCard
          title={locale === "bn" ? "ক্লিনিক্যাল সম্পূর্ণতা" : "Clinical Completeness"}
          rows={[
            [
              locale === "bn" ? "পরীক্ষিত" : "Checked",
              data.clinicalCompleteness.checkedCount,
            ],
            [
              locale === "bn" ? "প্রেসক্রিপশনসহ" : "With prescription",
              data.clinicalCompleteness.checkedWithPrescriptionCount,
            ],
            [
              locale === "bn" ? "প্রেসক্রিপশনহীন" : "Missing prescription",
              data.clinicalCompleteness.checkedWithoutPrescriptionCount,
            ],
            [
              locale === "bn" ? "রূপান্তর %" : "Conversion %",
              data.clinicalCompleteness.checkedToPrescriptionConversionRate,
            ],
          ]}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            {locale === "bn" ? "গভর্নেন্স ও অডিট" : "Governance & Audit"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-3">
            <Metric
              label={
                locale === "bn"
                  ? "অমীমাংসিত তথ্য পরিবর্তন"
                  : "Pending edit requests"
              }
              value={data.governance.pendingEditRequestCount}
            />
            <Metric
              label={
                locale === "bn" ? "অমীমাংসিত কর্মচারী" : "Pending employees"
              }
              value={data.governance.pendingEmployeeCount}
            />
            <Metric
              label={
                locale === "bn" ? "পুরাতনতম বয়স (দিন)" : "Oldest pending (days)"
              }
              value={data.governance.oldestPendingAgeDays}
            />
          </div>
          <SummaryList
            title={locale === "bn" ? "অডিট কার্যক্রম" : "Audit actions"}
            values={data.governance.auditLogCounts.byAction}
          />
        </CardContent>
      </Card>
    </div>
  );
}

function SummaryCard({
  title,
  rows,
}: {
  title: string;
  rows: Array<[string, number]>;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex items-center justify-between gap-3 text-sm"
          >
            <span className="text-muted-foreground">{label}</span>
            <span className="font-medium">{value}</span>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function SummaryList({
  title,
  values,
}: {
  title: string;
  values: Record<string, number>;
}) {
  const entries = Object.entries(values);
  return (
    <div className="mt-4">
      <p className="mb-2 text-sm font-medium">{title}</p>
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">—</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map(([key, value]) => (
            <div
              key={key}
              className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm"
            >
              <span className="truncate text-muted-foreground">{key}</span>
              <span className="font-medium">{value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border bg-muted/20 p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </div>
  );
}
