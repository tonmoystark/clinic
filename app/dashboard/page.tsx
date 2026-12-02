import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/require-auth";
import { LogoutButton } from "@/components/LogoutButton";

async function DashboardContent() {
  const session = await requireAuth();

  if (!session) {
    redirect("/login");
  }

  return (
    <div>
      <h1>Welcome to dashboard, {session.user?.name}</h1>
      <LogoutButton />
    </div>
  );
}

const DashboardPage = () => {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <DashboardContent />
    </Suspense>
  );
};

export default DashboardPage;
