"use client";

import { useEffect, useState } from "react";
import {
  Building2Icon,
  MailIcon,
  PhoneIcon,
  PlusIcon,
  SearchIcon,
  ShieldBanIcon,
  UserCheckIcon,
  UserCogIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { Skeleton } from "@/components/ui/skeleton";
import { AddEmployeeDialog } from "@/components/employees/AddEmployeeDialog";
import {
  EmployeeActionDialog,
  type EmployeeActionMode,
} from "@/components/employees/EmployeeActionDialog";
import { useBranches, useEmployees } from "@/hooks/queries";
import { useAppStore } from "@/stores/use-app-store";
import { formatNumber } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { EmployeeItem, EmployeeStatus } from "@/hooks/queries/types";

type StatusTab = "ALL" | EmployeeStatus;

const STATUS_BADGE_CLASS: Record<EmployeeStatus, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PENDING: "bg-amber-50 text-amber-800 border-amber-300",
  SUSPENDED: "bg-rose-50 text-rose-700 border-rose-200",
};

export default function DoctorEmployeesPage() {
  const locale = useAppStore((state) => state.locale);
  const [statusTab, setStatusTab] = useState<StatusTab>("ALL");
  const [branchFilter, setBranchFilter] = useState<string>("");
  const [rawSearch, setRawSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);

  const [addOpen, setAddOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<EmployeeItem | null>(
    null,
  );
  const [actionMode, setActionMode] = useState<EmployeeActionMode | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(rawSearch.trim());
      setPage(1);
    }, 220);
    return () => clearTimeout(timer);
  }, [rawSearch]);

  const { data: branchesRes } = useBranches({ includeInactive: true });
  const branches = branchesRes?.data ?? [];

  const {
    data: employeesRes,
    isLoading,
    isError,
    refetch,
  } = useEmployees({
    status: statusTab === "ALL" ? undefined : statusTab,
    branchId: branchFilter || undefined,
    search: debouncedSearch || undefined,
    page,
    limit: 20,
  });

  const employees = employeesRes?.data ?? [];
  const meta = employeesRes?.meta;
  const counts = meta?.counts ?? { pending: 0, active: 0, suspended: 0, all: 0 };

  const tabs: Array<{ key: StatusTab; label: string; count: number }> = [
    { key: "ALL", label: "All Staff", count: counts.all },
    { key: "PENDING", label: "Pending", count: counts.pending },
    { key: "ACTIVE", label: "Active", count: counts.active },
    { key: "SUSPENDED", label: "Suspended", count: counts.suspended },
  ];

  const openAction = (employee: EmployeeItem, mode: EmployeeActionMode) => {
    setSelectedEmployee(employee);
    setActionMode(mode);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {locale === "bn" ? "কর্মচারী ব্যবস্থাপনা" : "Employee Governance"}
          </h1>
          <p className="text-sm text-muted-foreground">
            Create staff accounts, assign clinic branches, approve access, or
            suspend compromised accounts immediately.
          </p>
        </div>

        <Button onClick={() => setAddOpen(true)} className="gap-1.5">
          <PlusIcon className="size-4" />
          <span>Add Employee</span>
        </Button>
      </div>

      {/* Status Filter Tabs + Search/Branch Controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-card p-1">
          {tabs.map((tab) => {
            const active = statusTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setStatusTab(tab.key);
                  setPage(1);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                    active
                      ? "bg-primary-foreground/20 text-primary-foreground"
                      : "bg-muted text-foreground",
                  )}
                >
                  {formatNumber(tab.count, locale)}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={rawSearch}
              onChange={(e) => setRawSearch(e.target.value)}
              placeholder="Search name, email, phone..."
              className="w-full pl-8 sm:w-60"
            />
          </div>

          <select
            aria-label="Filter by branch"
            value={branchFilter}
            onChange={(e) => {
              setBranchFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-border bg-card px-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          >
            <option value="">All Branches</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Error State */}
      {isError && (
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle className="text-base text-destructive">
              Failed to load employees
            </CardTitle>
            <CardDescription>
              Could not fetch employee records from the server.
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardContent className="flex items-center justify-between py-4">
                <div className="space-y-2">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-64" />
                </div>
                <Skeleton className="h-8 w-28" />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !isError && employees.length === 0 && (
        <Card className="border-dashed">
          <CardHeader className="items-center py-10 text-center">
            <div className="mb-2 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <UserCogIcon className="size-6" />
            </div>
            <CardTitle>No employees found</CardTitle>
            <CardDescription className="max-w-sm">
              {statusTab === "ALL" && !debouncedSearch && !branchFilter
                ? "Add your first receptionist or compounder so they can run the live token desk."
                : "No staff members match your current filter criteria."}
            </CardDescription>
            {statusTab === "ALL" && !debouncedSearch && !branchFilter && (
              <div className="pt-3">
                <Button onClick={() => setAddOpen(true)} className="gap-1.5">
                  <PlusIcon className="size-4" />
                  Add First Employee
                </Button>
              </div>
            )}
          </CardHeader>
        </Card>
      )}

      {/* Employee List */}
      {!isLoading && !isError && employees.length > 0 && (
        <Card>
          <CardContent className="divide-y divide-border p-0">
            {employees.map((emp) => (
              <div
                key={emp.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-foreground">
                      {emp.user.name}
                    </p>
                    <Badge variant="outline" className="text-[11px]">
                      {emp.designation}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={cn(
                        "border text-[11px]",
                        STATUS_BADGE_CLASS[emp.status],
                      )}
                    >
                      {emp.status}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <MailIcon className="size-3.5" />
                      {emp.user.email}
                    </span>
                    {emp.user.phone && (
                      <span className="inline-flex items-center gap-1">
                        <PhoneIcon className="size-3.5" />
                        {emp.user.phone}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Building2Icon className="size-3.5 text-primary" />
                      {emp.branch ? (
                        <strong className="font-medium text-foreground">
                          {emp.branch.name}
                        </strong>
                      ) : (
                        <span>Unassigned</span>
                      )}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                    <span>
                      Tokens issued:{" "}
                      <strong className="text-foreground">
                        {formatNumber(
                          emp.user._count?.createdTokens ?? 0,
                          locale,
                        )}
                      </strong>
                    </span>
                    <span>
                      Edit requests:{" "}
                      <strong className="text-foreground">
                        {formatNumber(
                          emp.user._count?.requestedEdits ?? 0,
                          locale,
                        )}
                      </strong>
                    </span>
                    {emp.status === "SUSPENDED" && emp.user.banReason && (
                      <span className="text-destructive">
                        Reason: {emp.user.banReason}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {emp.status === "PENDING" && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => openAction(emp, "approve")}
                        className="gap-1.5"
                      >
                        <UserCheckIcon className="size-3.5" />
                        Approve &amp; Assign
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => openAction(emp, "suspend")}
                        className="gap-1.5"
                      >
                        <ShieldBanIcon className="size-3.5" />
                        Suspend
                      </Button>
                    </>
                  )}

                  {emp.status === "ACTIVE" && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openAction(emp, "approve")}
                      >
                        Assign Branch
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => openAction(emp, "suspend")}
                        className="gap-1.5"
                      >
                        <ShieldBanIcon className="size-3.5" />
                        Suspend
                      </Button>
                    </>
                  )}

                  {emp.status === "SUSPENDED" && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => openAction(emp, "approve")}
                      className="gap-1.5"
                    >
                      <UserCheckIcon className="size-3.5" />
                      Reactivate
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>

          {meta && meta.totalPages > 1 && (
            <CardFooter className="justify-between border-t border-border py-3 text-xs text-muted-foreground">
              <span>
                Page {formatNumber(meta.page, locale)} of{" "}
                {formatNumber(meta.totalPages, locale)} (
                {formatNumber(meta.total, locale)} total)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(p - 1, 1))}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </CardFooter>
          )}
        </Card>
      )}

      {/* Dialogs */}
      <AddEmployeeDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        branches={branches}
      />
      <EmployeeActionDialog
        employee={selectedEmployee}
        mode={actionMode}
        branches={branches}
        onClose={() => {
          setSelectedEmployee(null);
          setActionMode(null);
        }}
      />
    </div>
  );
}
