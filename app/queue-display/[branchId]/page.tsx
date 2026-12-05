import { Suspense } from "react";
import { requireActiveAuth } from "@/lib/require-auth";
import { QueueDisplayBoard } from "@/components/tokens/QueueDisplayBoard";

async function QueueDisplayGate({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  await requireActiveAuth();
  const { branchId } = await params;

  return <QueueDisplayBoard branchId={branchId} />;
}

export default function QueueDisplayPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">
          Loading Waiting Room Display...
        </div>
      }
    >
      <QueueDisplayGate params={params} />
    </Suspense>
  );
}
