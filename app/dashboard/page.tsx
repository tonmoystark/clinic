import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/require-auth";

async function DashboardContent() {
  const session = await requireAuth();

  if (!session) {
    redirect("/login");
  }

  return <div>Welcome to dashboard, {session.user?.name}</div>;
}

const DashboardPage = () => {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <DashboardContent />
    </Suspense>
  );
};

export default DashboardPage;
