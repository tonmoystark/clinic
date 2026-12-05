import { Suspense } from "react";
import { requireRole } from "@/lib/require-auth";
import Loader from "@/components/Loader";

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
    <Suspense fallback={<Loader label="Loading doctor workspace..." />}>
      <DoctorGuard>{children}</DoctorGuard>
    </Suspense>
  );
}
