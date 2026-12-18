"use client";

import { useEffect, useMemo } from "react";
import {
  Building2Icon,
  CalendarIcon,
  LanguagesIcon,
  MenuIcon,
  SearchIcon,
  Volume2Icon,
  VolumeXIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LogoutButton } from "@/components/LogoutButton";
import { NotificationCenter } from "@/components/layout/NotificationCenter";
import { useBranches } from "@/hooks/queries";
import { useAppStore } from "@/stores/use-app-store";
import { formatDhakaDateString } from "@/lib/date";
import { t } from "@/lib/i18n";
import type { UserRole } from "@/hooks/queries/types";

export interface ShellUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  employeeBranchId: string | null;
  designation: string | null;
  patientCode: string | null;
}

interface TopHeaderProps {
  user: ShellUser;
  onOpenMobileNav: () => void;
  onOpenSearch: () => void;
}

const ROLE_BADGE_LABELS: Record<UserRole, string> = {
  DOCTOR_ADMIN: "Doctor Admin",
  EMPLOYEE: "Staff",
  PATIENT: "Patient",
};

export function TopHeader({
  user,
  onOpenMobileNav,
  onOpenSearch,
}: TopHeaderProps) {
  const activeBranchId = useAppStore((state) => state.activeBranchId);
  const setActiveBranchId = useAppStore((state) => state.setActiveBranchId);
  const activeDate = useAppStore((state) => state.activeDate);
  const setActiveDate = useAppStore((state) => state.setActiveDate);
  const resetDateToToday = useAppStore((state) => state.resetDateToToday);
  const locale = useAppStore((state) => state.locale);
  const toggleLocale = useAppStore((state) => state.toggleLocale);
  const soundEnabled = useAppStore((state) => state.soundEnabled);
  const setSoundEnabled = useAppStore((state) => state.setSoundEnabled);

  const { data: branchesRes } = useBranches({ date: activeDate });
  const branches = useMemo(() => branchesRes?.data ?? [], [branchesRes?.data]);

  // Ensure a valid branch is selected automatically (preferring staff's assigned branch).
  useEffect(() => {
    if (branches.length === 0) return;

    const currentValid = branches.some((b) => b.id === activeBranchId);
    if (currentValid) return;

    const assignedValid =
      user.employeeBranchId &&
      branches.some((b) => b.id === user.employeeBranchId);

    setActiveBranchId(
      assignedValid ? user.employeeBranchId : (branches[0]?.id ?? null),
    );
  }, [activeBranchId, branches, setActiveBranchId, user.employeeBranchId]);

  const todayStr = formatDhakaDateString();
  const isToday = activeDate === todayStr;

  const initials = user.name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-border bg-card/95 px-3 backdrop-blur-xs sm:px-6">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="lg:hidden"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
        >
          <MenuIcon className="size-5" />
        </Button>

        {/* Persistent Branch Switcher */}
        <div className="relative flex items-center">
          <Building2Icon className="pointer-events-none absolute left-2.5 size-4 text-primary" />
          <select
            aria-label={t(locale, "selectBranch")}
            value={activeBranchId ?? ""}
            onChange={(e) => setActiveBranchId(e.target.value || null)}
            className="h-8 max-w-[165px] cursor-pointer truncate rounded-lg border border-border bg-background pr-7 pl-8 text-xs font-medium text-foreground transition-colors outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 sm:max-w-[220px] sm:text-sm"
          >
            {branches.length === 0 ? (
              <option value="">{t(locale, "selectBranch")}</option>
            ) : (
              branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))
            )}
          </select>
        </div>

        {/* Persistent Date Picker */}
        <div className="hidden items-center gap-1.5 sm:flex">
          <div className="relative flex items-center">
            <CalendarIcon className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
            <input
              type="date"
              aria-label="Active appointment date"
              value={activeDate}
              onChange={(e) => {
                if (e.target.value) setActiveDate(e.target.value);
              }}
              className="h-8 rounded-lg border border-border bg-background pr-2.5 pl-8 text-xs font-medium text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
          {!isToday && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={resetDateToToday}
            >
              {t(locale, "today")}
            </Button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        <NotificationCenter />
        {user.role !== "PATIENT" && (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenSearch}
              className="gap-2 text-muted-foreground"
            >
              <SearchIcon className="size-3.5" />
              <span className="hidden md:inline">
                {t(locale, "searchPatients")}
              </span>
              <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground md:inline">
                Ctrl K
              </kbd>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setSoundEnabled(!soundEnabled)}
              title={
                soundEnabled
                  ? "Mute queue alert chime"
                  : "Enable queue alert chime"
              }
              aria-label={
                soundEnabled
                  ? "Mute queue alert chime"
                  : "Enable queue alert chime"
              }
            >
              {soundEnabled ? (
                <Volume2Icon className="size-4 text-primary" />
              ) : (
                <VolumeXIcon className="size-4 text-muted-foreground" />
              )}
            </Button>
          </>
        )}

        {/* Language Toggle (EN / বাংলা) */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={toggleLocale}
          className="gap-1.5 font-medium"
          title="Switch language"
        >
          <LanguagesIcon className="size-3.5 text-primary" />
          <span>{locale === "en" ? "বাংলা" : "EN"}</span>
        </Button>

        {/* User Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 gap-2 px-2"
              />
            }
          >
            <div className="flex size-7 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
              {initials || "U"}
            </div>
            <div className="hidden text-left md:block">
              <p className="max-w-[120px] truncate text-xs leading-tight font-medium">
                {user.name}
              </p>
              <p className="text-[10px] leading-tight text-muted-foreground">
                {ROLE_BADGE_LABELS[user.role]}
              </p>
            </div>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60 p-2">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="px-2 py-1.5">
                <p className="truncate text-sm font-medium text-foreground">
                  {user.name}
                </p>
                <p className="truncate text-xs font-normal text-muted-foreground">
                  {user.email}
                </p>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <Badge variant="secondary" className="text-[10px]">
                    {ROLE_BADGE_LABELS[user.role]}
                  </Badge>
                  {user.patientCode && (
                    <Badge
                      variant="outline"
                      className="font-mono text-[10px]"
                    >
                      {user.patientCode}
                    </Badge>
                  )}
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator className="my-2" />
            <LogoutButton className="w-full" size="sm">
              {t(locale, "logout")}
            </LogoutButton>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
