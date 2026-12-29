"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ActivityIcon,
  Building2Icon,
  CalendarPlusIcon,
  ChartNoAxesCombinedIcon,
  ClipboardCheckIcon,
  FileTextIcon,
  FolderHeartIcon,
  HistoryIcon,
  MonitorIcon,
  StethoscopeIcon,
  UserCogIcon,
  UserIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { t, type TranslationKey } from "@/lib/i18n";
import { useAppStore } from "@/stores/use-app-store";
import type { UserRole } from "@/hooks/queries/types";

interface NavItem {
  href: string;
  labelKey: TranslationKey;
  icon: LucideIcon;
  exact?: boolean;
}

const ROLE_NAV_ITEMS: Record<UserRole, NavItem[]> = {
  DOCTOR_ADMIN: [
    { href: "/doctor", labelKey: "liveQueue", icon: ActivityIcon, exact: true },
    { href: "/doctor/patients", labelKey: "patients", icon: UsersIcon },
    {
      href: "/doctor/edit-requests",
      labelKey: "editRequests",
      icon: ClipboardCheckIcon,
    },
    { href: "/doctor/branches", labelKey: "branches", icon: Building2Icon },
    { href: "/doctor/employees", labelKey: "employees", icon: UserCogIcon },
    { href: "/doctor/audit-logs", labelKey: "auditLogs", icon: HistoryIcon },
    {
      href: "/doctor/analytics",
      labelKey: "analytics",
      icon: ChartNoAxesCombinedIcon,
    },
  ],
  EMPLOYEE: [
    {
      href: "/employee",
      labelKey: "liveQueue",
      icon: ActivityIcon,
      exact: true,
    },
    { href: "/employee/patients", labelKey: "patients", icon: UsersIcon },
  ],
  PATIENT: [
    { href: "/patient", labelKey: "dashboard", icon: ActivityIcon, exact: true },
    { href: "/patient/book", labelKey: "bookToken", icon: CalendarPlusIcon },
    {
      href: "/patient/prescriptions",
      labelKey: "prescriptions",
      icon: FileTextIcon,
    },
    { href: "/patient/reports", labelKey: "reports", icon: FolderHeartIcon },
    { href: "/patient/profile", labelKey: "profile", icon: UserIcon },
  ],
};

const ROLE_SUBTITLE: Record<UserRole, { en: string; bn: string }> = {
  DOCTOR_ADMIN: { en: "Doctor Command", bn: "ডাক্তার প্যানেল" },
  EMPLOYEE: { en: "Reception Desk", bn: "রিসেপশন ডেস্ক" },
  PATIENT: { en: "Patient Portal", bn: "রোগী পোর্টাল" },
};

interface AppSidebarContentProps {
  role: UserRole;
  onNavigate?: () => void;
}

export function AppSidebarContent({
  role,
  onNavigate,
}: AppSidebarContentProps) {
  const pathname = usePathname();
  const locale = useAppStore((state) => state.locale);
  const activeBranchId = useAppStore((state) => state.activeBranchId);

  const navItems = ROLE_NAV_ITEMS[role];

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-16 items-center gap-3 border-b border-sidebar-border px-4">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
          <StethoscopeIcon className="size-5" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight">
            {t(locale, "appName")}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {ROLE_SUBTITLE[role][locale]}
          </p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {navItems.map((item) => {
          const isActive = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-sidebar-accent text-sidebar-accent-foreground ring-1 ring-primary/15"
                  : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
              )}
            >
              <Icon
                className={cn(
                  "size-4 shrink-0",
                  isActive ? "text-primary" : "text-muted-foreground",
                )}
              />
              <span className="truncate">{t(locale, item.labelKey)}</span>
            </Link>
          );
        })}

        {role !== "PATIENT" && activeBranchId && (
          <div className="pt-4">
            <p className="px-3 pb-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              {locale === "bn" ? "ডিসপ্লে" : "Display"}
            </p>
            <Link
              href={`/queue-display/${activeBranchId}`}
              target="_blank"
              onClick={onNavigate}
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
            >
              <MonitorIcon className="size-4 shrink-0 text-primary" />
              <span className="truncate">{t(locale, "queueDisplay")}</span>
            </Link>
          </div>
        )}
      </nav>
    </div>
  );
}

interface AppSidebarProps {
  role: UserRole;
}

export function AppSidebar({ role }: AppSidebarProps) {
  return (
    <aside className="hidden w-64 shrink-0 border-r border-sidebar-border bg-sidebar lg:block">
      <div className="sticky top-0 h-screen">
        <AppSidebarContent role={role} />
      </div>
    </aside>
  );
}
