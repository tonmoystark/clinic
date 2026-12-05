import { Suspense } from "react";
import { requireActiveAuth } from "@/lib/require-auth";
import { DashboardShell } from "@/components/layout/DashboardShell";

async function AuthenticatedShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = await requireActiveAuth();

  return (
    <DashboardShell
      user={{
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        employeeBranchId: user.employeeProfile?.branchId ?? null,
        designation: user.employeeProfile?.designation ?? null,
        patientCode: user.patientProfile?.patientCode ?? null,
      }}
    >
      {children}
    </DashboardShell>
  );
}

function DashboardShellSkeleton() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
      Loading workspace...
    </div>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<DashboardShellSkeleton />}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
