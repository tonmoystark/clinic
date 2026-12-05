import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ClockIcon, ShieldAlertIcon } from "lucide-react";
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

async function PendingApprovalContent() {
  const authSession = await requireAuth();

  if (!authSession) {
    redirect("/login");
  }

  const { user } = authSession;
  const suspended = isUserSuspended(user);
  const pending = isEmployeePending(user);

  if (!suspended && !pending) {
    redirect(getRoleHomePath(user.role));
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card
        className={
          suspended
            ? "w-full max-w-md border-destructive/30"
            : "w-full max-w-md border-amber-300/60"
        }
      >
        <CardHeader className="text-center">
          <div
            className={
              suspended
                ? "mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive"
                : "mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-amber-50 text-amber-700"
            }
          >
            {suspended ? (
              <ShieldAlertIcon className="size-6" />
            ) : (
              <ClockIcon className="size-6" />
            )}
          </div>
          <CardTitle className="text-xl">
            {suspended ? "Account Suspended" : "Approval Pending"}
          </CardTitle>
          <CardDescription>
            {suspended
              ? user.banReason
                ? `Your account has been suspended: ${user.banReason}`
                : "Your account has been suspended by the clinic administrator."
              : `Hi ${user.name}, your staff account is waiting for approval from the clinic doctor/admin.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="text-center text-xs text-muted-foreground">
            {suspended
              ? "Please contact the Shuvo Clinic administrator if you believe this is a mistake."
              : "Once approved and assigned to a branch, refresh or log back in to access your reception workspace."}
          </p>
          <LogoutButton className="w-full" />
        </CardContent>
      </Card>
    </div>
  );
}

export default function PendingApprovalPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
          Checking account status...
        </div>
      }
    >
      <PendingApprovalContent />
    </Suspense>
  );
}
