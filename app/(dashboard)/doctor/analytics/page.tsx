"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeftIcon, ChartNoAxesCombinedIcon } from "lucide-react";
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
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Metric
                label={locale === "bn" ? "মোট বুকিং" : "Total Booked"}
                value={analytics.data.data.kpis.totalBooked}
              />
              <Metric
                label={locale === "bn" ? "পরীক্ষিত" : "Checked"}
                value={analytics.data.data.kpis.checked}
              />
              <Metric
                label={locale === "bn" ? "অনুপস্থিত" : "Absent"}
                value={analytics.data.data.kpis.absent}
              />
              <Metric
                label={locale === "bn" ? "বাতিল" : "Failed"}
                value={analytics.data.data.kpis.failed}
              />
            </div>
          ) : null}
        </CardContent>
      </Card>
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
