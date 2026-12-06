import { Suspense } from "react";
import { redirect } from "next/navigation";
import {
  getAuthenticatedRedirectPath,
  requireAuth,
} from "@/lib/require-auth";
import Loader from "@/components/Loader";

async function HomeAuthRedirect(): Promise<React.ReactNode> {
  const session = await requireAuth();

  if (!session) {
    redirect("/login");
  }

  redirect(getAuthenticatedRedirectPath(session.user));
}

export default function HomePage() {
  return (
    <Suspense
      fallback={<Loader fullScreen label="Opening Shuvo Clinic..." />}
    >
      <HomeAuthRedirect />
    </Suspense>
  );
}
