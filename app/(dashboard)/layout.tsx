import { Suspense } from "react";
import { requireActiveAuth } from "@/lib/require-auth";
import { DashboardShell } from "@/components/layout/DashboardShell";
import Loader from "@/components/Loader";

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

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<Loader fullScreen label="Loading workspace..." />}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
