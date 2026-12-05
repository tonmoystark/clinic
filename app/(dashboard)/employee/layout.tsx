import { Suspense } from "react";
import { requireRole } from "@/lib/require-auth";
import Loader from "@/components/Loader";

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
    <Suspense fallback={<Loader label="Loading staff workspace..." />}>
      <EmployeeGuard>{children}</EmployeeGuard>
    </Suspense>
  );
}
