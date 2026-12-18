"use client";

import { useState } from "react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import {
  AppSidebar,
  AppSidebarContent,
} from "@/components/layout/AppSidebar";
import { TopHeader, type ShellUser } from "@/components/layout/TopHeader";
import { LiveQueueSyncProvider } from "@/components/layout/LiveQueueSyncProvider";
import { PatientSearchCommand } from "@/components/patients/PatientSearchCommand";

interface DashboardShellProps {
  user: ShellUser;
  children: React.ReactNode;
}

export function DashboardShell({ user, children }: DashboardShellProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <LiveQueueSyncProvider role={user.role} userId={user.id} />

      <AppSidebar role={user.role} />

      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent side="left" className="w-64 p-0" showCloseButton={false}>
          <AppSidebarContent
            role={user.role}
            onNavigate={() => setMobileNavOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeader
          user={user}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
        />
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>

      <PatientSearchCommand
        role={user.role}
        open={searchOpen}
        onOpenChange={setSearchOpen}
      />
    </div>
  );
}
