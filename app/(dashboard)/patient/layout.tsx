import { Suspense } from "react";
import { requireRole } from "@/lib/require-auth";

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
    <Suspense fallback={null}>
      <PatientGuard>{children}</PatientGuard>
    </Suspense>
  );
}
