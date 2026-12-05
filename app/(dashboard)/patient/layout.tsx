import { Suspense } from "react";
import { requireRole } from "@/lib/require-auth";
import Loader from "@/components/Loader";

async function PatientGuard({ children }: { children: React.ReactNode }) {
  await requireRole(["PATIENT"]);
  return <>{children}</>;
}

export default function PatientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<Loader label="Loading patient portal..." />}>
      <PatientGuard>{children}</PatientGuard>
    </Suspense>
  );
}
