import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ShieldAlertIcon } from "lucide-react";
import {
  getRoleHomePath,
  isEmployeePending,
  isUserSuspended,
  requireAuth,
} from "@/lib/require-auth";
import { LogoutButton } from "@/components/LogoutButton";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

async function DashboardRouter() {
  const authSession = await requireAuth();

  if (!authSession) {
    redirect("/login");
  }

  const { user } = authSession;

  if (isUserSuspended(user)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md border-destructive/30">
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <ShieldAlertIcon className="size-5" />
            </div>
            <CardTitle className="text-xl">Account Suspended</CardTitle>
            <CardDescription>
              {user.banReason
                ? `Your account has been suspended: ${user.banReason}`
                : "Your account has been suspended by the clinic administrator."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-center text-xs text-muted-foreground">
              Please contact the Shuvo Clinic administrator if you believe this
              is a mistake.
            </p>
            <LogoutButton className="w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isEmployeePending(user)) {
    redirect("/pending-approval");
  }

  redirect(getRoleHomePath(user.role));
}

function DashboardLoadingFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
      Redirecting to your workspace...
    </div>
  );
}

const DashboardPage = () => {
  return (
    <Suspense fallback={<DashboardLoadingFallback />}>
      <DashboardRouter />
    </Suspense>
  );
};

export default DashboardPage;
