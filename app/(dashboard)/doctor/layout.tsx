import { Suspense } from "react";
import { requireRole } from "@/lib/require-auth";

async function DoctorGuard({ children }: { children: React.ReactNode }) {
  await requireRole(["DOCTOR_ADMIN"]);
  return <>{children}</>;
}

export default function DoctorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={null}>
      <DoctorGuard>{children}</DoctorGuard>
    </Suspense>
  );
}
