"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2Icon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardCheckIcon,
  ClockIcon,
  UsersIcon,
  XCircleIcon,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import Loader from "@/components/Loader";
import { EditDiffReviewCard } from "@/components/patients/EditDiffReviewCard";
import { useEditRequests } from "@/hooks/queries";
import type { RequestStatus } from "@/hooks/queries/types";
import { useAppStore } from "@/stores/use-app-store";
import { formatNumber } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type StatusTab = "PENDING" | "APPROVED" | "REJECTED" | "ALL";

export default function DoctorEditRequestsPage() {
  const locale = useAppStore((state) => state.locale);
  const [activeTab, setActiveTab] = useState<StatusTab>("PENDING");
  const [page, setPage] = useState(1);

  const statusFilter: RequestStatus | undefined =
    activeTab === "ALL" ? undefined : activeTab;

  const {
    data: requestsRes,
    isLoading,
    isError,
    refetch,
  } = useEditRequests({
    status: statusFilter,
    page,
    limit: 15,
  });

  const requests = requestsRes?.data ?? [];
  const meta = requestsRes?.meta;
  const counts = meta?.counts ?? {
    pending: 0,
    approved: 0,
    rejected: 0,
    all: 0,
  };
  const totalPages = meta?.totalPages ?? 1;

  const handleTabChange = (value: string) => {
    setActiveTab(value as StatusTab);
    setPage(1);
  };

  if (isLoading && !requestsRes) {
    return <Loader label="Loading patient edit requests..." />;
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              {locale === "bn"
                ? "তথ্য পরিবর্তনের অনুরোধ"
                : "Patient Edit Approvals"}
            </h1>
            {counts.pending > 0 && (
              <Badge variant="destructive" className="font-mono">
                {formatNumber(counts.pending, locale)} pending
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Review reception-submitted patient demographic changes side-by-side
            before merging them into clinical records.
          </p>
        </div>

        <Link
          href="/doctor/patients"
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "gap-1.5 self-start sm:self-auto",
          )}
        >
          <UsersIcon className="size-4" />
          <span>Patient Directory</span>
        </Link>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-3 gap-3">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Pending Review
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-amber-600">
                {formatNumber(counts.pending, locale)}
              </p>
            </div>
            <ClockIcon className="size-5 text-amber-600" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Approved
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-600">
                {formatNumber(counts.approved, locale)}
              </p>
            </div>
            <CheckCircle2Icon className="size-5 text-emerald-600" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Rejected
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-rose-600">
                {formatNumber(counts.rejected, locale)}
              </p>
            </div>
            <XCircleIcon className="size-5 text-rose-600" />
          </CardContent>
        </Card>
      </div>

      {/* Status Filter Tabs */}
      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="PENDING" className="gap-1.5">
            <span>Pending</span>
            <span className="rounded bg-background/80 px-1.5 font-mono text-[11px]">
              {formatNumber(counts.pending, locale)}
            </span>
          </TabsTrigger>
          <TabsTrigger value="APPROVED" className="gap-1.5">
            <span>Approved</span>
            <span className="rounded bg-background/80 px-1.5 font-mono text-[11px]">
              {formatNumber(counts.approved, locale)}
            </span>
          </TabsTrigger>
          <TabsTrigger value="REJECTED" className="gap-1.5">
            <span>Rejected</span>
            <span className="rounded bg-background/80 px-1.5 font-mono text-[11px]">
              {formatNumber(counts.rejected, locale)}
            </span>
          </TabsTrigger>
          <TabsTrigger value="ALL" className="gap-1.5">
            <span>All</span>
            <span className="rounded bg-background/80 px-1.5 font-mono text-[11px]">
              {formatNumber(counts.all, locale)}
            </span>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Error State */}
      {isError && (
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle className="text-base text-destructive">
              Could not load edit requests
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
      )}

      {/* Empty State */}
      {!isError && requests.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-2 py-14 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <ClipboardCheckIcon className="size-6" />
            </div>
            <p className="font-semibold">
              {activeTab === "PENDING"
                ? "All caught up — no pending edit requests"
                : `No ${activeTab.toLowerCase()} edit requests`}
            </p>
            <p className="max-w-md text-sm text-muted-foreground">
              {activeTab === "PENDING"
                ? "When reception staff request demographic corrections for a patient, they will appear here for your approval."
                : "Switch tabs above to view other request statuses."}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Review Cards List */}
      {!isError && requests.length > 0 && (
        <div className="space-y-4">
          {requests.map((request) => (
            <EditDiffReviewCard key={request.id} request={request} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {!isError && totalPages > 1 && (
        <div className="flex items-center justify-between border-t pt-4 text-sm">
          <p className="text-muted-foreground">
            Page {page} of {totalPages}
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
              <span>Previous</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="gap-1"
            >
              <span>Next</span>
              <ChevronRightIcon className="size-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
