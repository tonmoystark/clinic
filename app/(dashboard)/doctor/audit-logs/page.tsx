"use client";

import { useMemo, useState } from "react";
import {
  ActivityIcon,
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Code2Icon,
  CopyIcon,
  FilterXIcon,
  GlobeIcon,
  LayersIcon,
  ShieldCheckIcon,
  UserIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import Loader from "@/components/Loader";
import { formatDhakaDateString } from "@/lib/date";
import { formatNumber } from "@/lib/i18n";
import { useAuditLogs } from "@/hooks/queries";
import type { AuditLogItem, UserRole } from "@/hooks/queries/types";
import { useAppStore } from "@/stores/use-app-store";
import { cn } from "@/lib/utils";

const KNOWN_ENTITY_TYPES = [
  "Token",
  "Prescription",
  "PatientProfile",
  "PatientEditRequest",
  "MedicalReport",
  "Branch",
  "BranchSchedule",
  "EmployeeProfile",
  "User",
];

const ROLE_BADGE_STYLES: Record<UserRole, string> = {
  DOCTOR_ADMIN:
    "border-primary/30 bg-primary/10 text-primary",
  EMPLOYEE:
    "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-300",
  PATIENT:
    "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900 dark:bg-violet-950/60 dark:text-violet-300",
};

function getActionBadgeStyle(action: string): string {
  const upper = action.toUpperCase();
  if (
    upper.includes("REJECT") ||
    upper.includes("SUSPEND") ||
    upper.includes("DELETE") ||
    upper.includes("FAIL")
  ) {
    return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300";
  }
  if (
    upper.includes("APPROV") ||
    upper.includes("CREAT") ||
    upper.includes("CHECKED")
  ) {
    return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300";
  }
  if (upper.includes("LOCK") || upper.includes("SHIFT")) {
    return "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300";
  }
  return "border-border bg-muted/60 text-foreground";
}

function formatDhakaTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
    timeZone: "Asia/Dhaka",
  }).format(date);
}

function subtractDaysYmd(baseYmd: string, days: number): string {
  const [y, m, d] = baseYmd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

function getChangedKeys(
  beforeState: unknown,
  afterState: unknown,
): Array<{ key: string; before: unknown; after: unknown }> {
  if (!isPlainObject(beforeState) || !isPlainObject(afterState)) return [];
  const allKeys = Array.from(
    new Set([...Object.keys(beforeState), ...Object.keys(afterState)]),
  );
  const diffs: Array<{ key: string; before: unknown; after: unknown }> = [];
  for (const key of allKeys) {
    const b = beforeState[key];
    const a = afterState[key];
    if (JSON.stringify(b) !== JSON.stringify(a)) {
      diffs.push({ key, before: b, after: a });
    }
  }
  return diffs;
}

function formatJson(value: unknown): string {
  if (value === null || value === undefined) return "null";
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export default function DoctorAuditLogsPage() {
  const locale = useAppStore((state) => state.locale);
  const todayStr = formatDhakaDateString();

  const [actorRole, setActorRole] = useState<UserRole | "">("");
  const [entityType, setEntityType] = useState("");
  const [actionInput, setActionInput] = useState("");
  const [appliedAction, setAppliedAction] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);

  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const dateRangeInvalid = Boolean(fromDate && toDate && toDate < fromDate);

  const {
    data: auditRes,
    isLoading,
    isError,
    refetch,
  } = useAuditLogs({
    actorRole: actorRole || undefined,
    entityType: entityType || undefined,
    action: appliedAction || undefined,
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
    page,
    limit: 25,
    enabled: !dateRangeInvalid,
  });

  const logs = auditRes?.data ?? [];
  const meta = auditRes?.meta;
  const total = meta?.total ?? logs.length;
  const totalPages = meta?.totalPages ?? 1;
  const summary = meta?.summary;

  const entityOptions = useMemo(() => {
    const set = new Set<string>(KNOWN_ENTITY_TYPES);
    if (summary?.byEntityType) {
      for (const key of Object.keys(summary.byEntityType)) {
        set.add(key);
      }
    }
    return Array.from(set).sort();
  }, [summary]);

  const hasActiveFilters = Boolean(
    actorRole || entityType || appliedAction || fromDate || toDate,
  );

  const handleResetFilters = () => {
    setActorRole("");
    setEntityType("");
    setActionInput("");
    setAppliedAction("");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  const handleApplyActionSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedAction(actionInput.trim());
    setPage(1);
  };

  const handleQuickDatePreset = (preset: "today" | "7d" | "all") => {
    if (preset === "today") {
      setFromDate(todayStr);
      setToDate(todayStr);
    } else if (preset === "7d") {
      setFromDate(subtractDaysYmd(todayStr, 6));
      setToDate(todayStr);
    } else {
      setFromDate("");
      setToDate("");
    }
    setPage(1);
  };

  const handleCopyJson = async (label: string, payload: unknown) => {
    try {
      await navigator.clipboard.writeText(formatJson(payload));
      toast.add({
        title: `${label} copied`,
        description: "JSON payload copied to clipboard.",
        type: "success",
      });
    } catch {
      toast.add({
        title: "Copy failed",
        description: "Clipboard access was blocked by the browser.",
        type: "error",
      });
    }
  };

  const selectedDiffs = useMemo(
    () =>
      selectedLog
        ? getChangedKeys(selectedLog.beforeState, selectedLog.afterState)
        : [],
    [selectedLog],
  );

  if (isLoading && !auditRes) {
    return <Loader label="Loading compliance audit trail..." />;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              {locale === "bn" ? "অডিট লগ" : "Audit & Compliance Logs"}
            </h1>
            <Badge variant="secondary" className="font-mono">
              {formatNumber(total, locale)}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Immutable trail of clinical, reception, and governance actions
            recorded across all branches (Asia/Dhaka time).
          </p>
        </div>

        {/* Quick Date Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant={
              fromDate === todayStr && toDate === todayStr
                ? "default"
                : "outline"
            }
            size="sm"
            onClick={() => handleQuickDatePreset("today")}
          >
            Today
          </Button>
          <Button
            type="button"
            variant={
              fromDate === subtractDaysYmd(todayStr, 6) && toDate === todayStr
                ? "default"
                : "outline"
            }
            size="sm"
            onClick={() => handleQuickDatePreset("7d")}
          >
            Last 7 Days
          </Button>
          <Button
            type="button"
            variant={!fromDate && !toDate ? "default" : "outline"}
            size="sm"
            onClick={() => handleQuickDatePreset("all")}
          >
            All Time
          </Button>
          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleResetFilters}
              className="gap-1 text-muted-foreground"
            >
              <FilterXIcon className="size-3.5" />
              <span>Reset</span>
            </Button>
          )}
        </div>
      </div>

      {/* Summary KPI Cards */}
      {summary && (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Card>
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  Matching Events
                </p>
                <p className="mt-1 font-mono text-2xl font-bold">
                  {formatNumber(total, locale)}
                </p>
              </div>
              <ShieldCheckIcon className="size-5 text-primary" />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <UserIcon className="size-3.5" />
                <span>By Actor Role</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(["DOCTOR_ADMIN", "EMPLOYEE", "PATIENT"] as UserRole[]).map(
                  (role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => {
                        setActorRole(actorRole === role ? "" : role);
                        setPage(1);
                      }}
                      className={cn(
                        "rounded-md border px-2 py-0.5 font-mono text-[11px] transition-opacity",
                        ROLE_BADGE_STYLES[role],
                        actorRole && actorRole !== role && "opacity-45",
                      )}
                    >
                      {role.replace("_ADMIN", "")}:{" "}
                      {formatNumber(summary.byActorRole[role] ?? 0, locale)}
                    </button>
                  ),
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <LayersIcon className="size-3.5" />
                <span>Top Entities</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {Object.entries(summary.byEntityType)
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 4)
                  .map(([entity, count]) => (
                    <button
                      key={entity}
                      type="button"
                      onClick={() => {
                        setEntityType(entityType === entity ? "" : entity);
                        setPage(1);
                      }}
                      className={cn(
                        "rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors",
                        entityType === entity
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-muted/40 hover:bg-muted",
                      )}
                    >
                      {entity}: {count}
                    </button>
                  ))}
                {Object.keys(summary.byEntityType).length === 0 && (
                  <span className="text-xs text-muted-foreground">—</span>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <ActivityIcon className="size-3.5" />
                <span>Top Actions</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {summary.topActions.slice(0, 3).map((item) => (
                  <button
                    key={item.action}
                    type="button"
                    onClick={() => {
                      const next =
                        appliedAction === item.action ? "" : item.action;
                      setActionInput(next);
                      setAppliedAction(next);
                      setPage(1);
                    }}
                    className={cn(
                      "max-w-full truncate rounded-md border px-2 py-0.5 font-mono text-[10px] transition-colors",
                      appliedAction === item.action
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-muted/40 hover:bg-muted",
                    )}
                    title={`${item.action} (${item.count})`}
                  >
                    {item.action} ({item.count})
                  </button>
                ))}
                {summary.topActions.length === 0 && (
                  <span className="text-xs text-muted-foreground">—</span>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filter Controls Card */}
      <Card>
        <CardContent className="pt-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Field>
              <FieldLabel htmlFor="audit-role" className="text-xs">
                Actor Role
              </FieldLabel>
              <select
                id="audit-role"
                value={actorRole}
                onChange={(e) => {
                  setActorRole(e.target.value as UserRole | "");
                  setPage(1);
                }}
                className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">All Roles</option>
                <option value="DOCTOR_ADMIN">DOCTOR_ADMIN</option>
                <option value="EMPLOYEE">EMPLOYEE</option>
                <option value="PATIENT">PATIENT</option>
              </select>
            </Field>

            <Field>
              <FieldLabel htmlFor="audit-entity" className="text-xs">
                Entity Type
              </FieldLabel>
              <select
                id="audit-entity"
                value={entityType}
                onChange={(e) => {
                  setEntityType(e.target.value);
                  setPage(1);
                }}
                className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">All Entities</option>
                {entityOptions.map((ent) => (
                  <option key={ent} value={ent}>
                    {ent}
                  </option>
                ))}
              </select>
            </Field>

            <form
              onSubmit={handleApplyActionSearch}
              className="flex items-end gap-1.5"
            >
              <Field className="flex-1">
                <FieldLabel htmlFor="audit-action" className="text-xs">
                  Exact Action
                </FieldLabel>
                <Input
                  id="audit-action"
                  value={actionInput}
                  onChange={(e) => setActionInput(e.target.value)}
                  placeholder="e.g. TOKEN_STATUS_UPDATED"
                  className="h-9 font-mono text-xs"
                />
              </Field>
              <Button type="submit" size="sm" variant="secondary" className="h-9">
                Go
              </Button>
            </form>

            <Field>
              <FieldLabel htmlFor="audit-from" className="text-xs">
                From Date (Dhaka)
              </FieldLabel>
              <div className="relative">
                <CalendarIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="audit-from"
                  type="date"
                  max={todayStr}
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value);
                    setPage(1);
                  }}
                  className="h-9 pl-8 font-mono text-xs"
                />
              </div>
            </Field>

            <Field>
              <FieldLabel htmlFor="audit-to" className="text-xs">
                To Date (Dhaka)
              </FieldLabel>
              <div className="relative">
                <CalendarIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="audit-to"
                  type="date"
                  max={todayStr}
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value);
                    setPage(1);
                  }}
                  className="h-9 pl-8 font-mono text-xs"
                />
              </div>
            </Field>
          </div>

          {dateRangeInvalid && (
            <p className="mt-2 text-xs text-destructive">
              &quot;To Date&quot; must be on or after &quot;From Date&quot;.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Error State */}
      {isError && (
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle className="text-base text-destructive">
              Could not load audit logs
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
      {!isError && !dateRangeInvalid && logs.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-2 py-14 text-center">
            <ShieldCheckIcon className="size-8 text-muted-foreground" />
            <p className="font-semibold">No audit logs found</p>
            <p className="text-sm text-muted-foreground">
              {hasActiveFilters
                ? "Try broadening your role, entity, action, or date range filters."
                : "System actions will be logged here automatically."}
            </p>
            {hasActiveFilters && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleResetFilters}
                className="mt-2"
              >
                Reset Filters
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Compliance Table */}
      {!isError && !dateRangeInvalid && logs.length > 0 && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/40 text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">Timestamp (Dhaka)</th>
                  <th className="px-4 py-3 font-semibold">Actor</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Entity</th>
                  <th className="px-4 py-3 font-semibold">IP</th>
                  <th className="px-4 py-3 text-right font-semibold">
                    Payload
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {logs.map((log) => (
                  <tr
                    key={log.id}
                    className="transition-colors hover:bg-muted/30"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-muted-foreground">
                      {formatDhakaTimestamp(log.createdAt)}
                    </td>

                    <td className="px-4 py-3">
                      <div className="space-y-0.5">
                        <p className="font-medium text-foreground">
                          {log.actor.name}
                        </p>
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className={cn(
                              "h-4 px-1.5 font-mono text-[9px]",
                              ROLE_BADGE_STYLES[log.actorRole],
                            )}
                          >
                            {log.actorRole}
                          </Badge>
                          <span className="max-w-[150px] truncate text-[11px] text-muted-foreground">
                            {log.actor.email}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <Badge
                        variant="outline"
                        className={cn(
                          "font-mono text-[10px]",
                          getActionBadgeStyle(log.action),
                        )}
                      >
                        {log.action}
                      </Badge>
                    </td>

                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">
                        {log.entityType}
                      </p>
                      <p className="max-w-[160px] truncate font-mono text-[10px] text-muted-foreground">
                        {log.entityId}
                      </p>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-muted-foreground">
                      {log.ipAddress ?? "—"}
                    </td>

                    <td className="px-4 py-3 text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSelectedLog(log);
                          setDrawerOpen(true);
                        }}
                        className="h-7 gap-1 px-2.5 text-[11px]"
                      >
                        <Code2Icon className="size-3.5" />
                        <span>Inspect</span>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Pagination */}
      {!isError && !dateRangeInvalid && totalPages > 1 && (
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

      {/* JSON Before/After Diff Drawer */}
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
        >
          {selectedLog && (
            <>
              <SheetHeader className="border-b bg-card px-5 py-4 pr-12">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant="outline"
                    className={cn(
                      "font-mono text-[11px]",
                      getActionBadgeStyle(selectedLog.action),
                    )}
                  >
                    {selectedLog.action}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={cn(
                      "font-mono text-[10px]",
                      ROLE_BADGE_STYLES[selectedLog.actorRole],
                    )}
                  >
                    {selectedLog.actorRole}
                  </Badge>
                </div>
                <SheetTitle className="mt-1 text-base">
                  {selectedLog.entityType}{" "}
                  <span className="font-mono text-xs font-normal text-muted-foreground">
                    ({selectedLog.entityId})
                  </span>
                </SheetTitle>
                <SheetDescription className="text-xs">
                  {formatDhakaTimestamp(selectedLog.createdAt)} · by{" "}
                  {selectedLog.actor.name} ({selectedLog.actor.email})
                </SheetDescription>
              </SheetHeader>

              <div className="flex-1 space-y-5 overflow-y-auto p-5">
                {/* Metadata Strip */}
                <div className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/30 p-3 text-xs">
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-muted-foreground">
                      Log ID
                    </p>
                    <p className="truncate font-mono text-[11px]">
                      {selectedLog.id}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-muted-foreground">
                      Client IP Address
                    </p>
                    <p className="inline-flex items-center gap-1 font-mono text-[11px]">
                      <GlobeIcon className="size-3 text-muted-foreground" />
                      <span>{selectedLog.ipAddress ?? "Unknown"}</span>
                    </p>
                  </div>
                </div>

                {/* Changed Fields Diff Summary */}
                {selectedDiffs.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Changed Fields ({selectedDiffs.length})
                    </h3>
                    <div className="overflow-hidden rounded-lg border">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b bg-muted/40 text-[10px] uppercase text-muted-foreground">
                          <tr>
                            <th className="px-3 py-2 font-semibold">Key</th>
                            <th className="px-3 py-2 font-semibold">Before</th>
                            <th className="px-3 py-2 font-semibold">After</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y font-mono text-[11px]">
                          {selectedDiffs.map((diff) => (
                            <tr key={diff.key} className="align-top">
                              <td className="px-3 py-2 font-semibold text-foreground">
                                {diff.key}
                              </td>
                              <td className="max-w-[180px] break-all px-3 py-2 text-rose-700 dark:text-rose-300">
                                {JSON.stringify(diff.before)}
                              </td>
                              <td className="max-w-[180px] break-all px-3 py-2 text-emerald-700 dark:text-emerald-300">
                                {JSON.stringify(diff.after)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Before State JSON */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                      beforeState
                    </h3>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        handleCopyJson("beforeState", selectedLog.beforeState)
                      }
                      className="h-6 gap-1 px-2 text-[11px]"
                    >
                      <CopyIcon className="size-3" />
                      <span>Copy</span>
                    </Button>
                  </div>
                  <pre className="max-h-72 overflow-auto rounded-lg border border-rose-200/70 bg-rose-50/40 p-3 font-mono text-[11px] leading-relaxed text-slate-900 dark:border-rose-950 dark:bg-rose-950/20 dark:text-slate-100">
                    {formatJson(selectedLog.beforeState)}
                  </pre>
                </div>

                {/* After State JSON */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      afterState
                    </h3>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        handleCopyJson("afterState", selectedLog.afterState)
                      }
                      className="h-6 gap-1 px-2 text-[11px]"
                    >
                      <CopyIcon className="size-3" />
                      <span>Copy</span>
                    </Button>
                  </div>
                  <pre className="max-h-72 overflow-auto rounded-lg border border-emerald-200/70 bg-emerald-50/40 p-3 font-mono text-[11px] leading-relaxed text-slate-900 dark:border-emerald-950 dark:bg-emerald-950/20 dark:text-slate-100">
                    {formatJson(selectedLog.afterState)}
                  </pre>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
