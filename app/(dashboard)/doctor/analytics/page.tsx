"use client";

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
import { useAnalyticsOverview } from "@/hooks/queries";
import { useAppStore } from "@/stores/use-app-store";

export default function DoctorAnalyticsPage() {
  const locale = useAppStore((state) => state.locale);
  const analytics = useAnalyticsOverview();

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
            {locale === "bn" ? "এনালিটিক্স ওভারভিউ" : "Analytics Overview"}
          </CardTitle>
          <CardDescription>
            {locale === "bn"
              ? "সর্বশেষ ৭ দিনের ডিফল্ট ডেটা"
              : "Default view: the latest 7 inclusive days"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {analytics.isLoading ? (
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
