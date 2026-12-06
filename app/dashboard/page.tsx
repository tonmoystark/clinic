import { Suspense } from "react";
import { redirect } from "next/navigation";
import {
  getAuthenticatedRedirectPath,
  requireAuth,
} from "@/lib/require-auth";
import Loader from "@/components/Loader";

async function DashboardRoleRouter(): Promise<React.ReactNode> {
  const session = await requireAuth();

  if (!session) {
    redirect("/login");
  }

  redirect(getAuthenticatedRedirectPath(session.user));
}

export default function DashboardRedirectPage() {
  return (
    <Suspense
      fallback={<Loader fullScreen label="Redirecting to your workspace..." />}
    >
      <DashboardRoleRouter />
    </Suspense>
  );
}
