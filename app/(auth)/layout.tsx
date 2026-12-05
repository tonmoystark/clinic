import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/require-auth";
import Loader from "@/components/Loader";

async function GuestGuard({ children }: { children: React.ReactNode }) {
  const session = await requireAuth();

  if (session) {
    redirect("/dashboard");
  }

  return <>{children}</>;
}

const AuthLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-900 p-4 sm:p-6">
      <div className="w-full max-w-md">
        <Suspense
          fallback={
            <Loader
              label="Checking session..."
              className="min-h-[260px] text-slate-300"
            />
          }
        >
          <GuestGuard>{children}</GuestGuard>
        </Suspense>
      </div>
    </div>
  );
};

export default AuthLayout;
