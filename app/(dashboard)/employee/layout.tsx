import { Suspense } from "react";
import { requireRole } from "@/lib/require-auth";

async function EmployeeGuard({ children }: { children: React.ReactNode }) {
  await requireRole(["EMPLOYEE"]);
  return <>{children}</>;
}

export default function EmployeeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={null}>
      <EmployeeGuard>{children}</EmployeeGuard>
    </Suspense>
  );
}
