import { Suspense } from "react";
import { requireActiveAuth } from "@/lib/require-auth";
import { QueueDisplayBoard } from "@/components/tokens/QueueDisplayBoard";
import Loader from "@/components/Loader";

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
        <Loader
          fullScreen
          label="Loading Waiting Room Display..."
          className="bg-slate-950 text-slate-300"
        />
      }
    >
      <QueueDisplayGate params={params} />
    </Suspense>
  );
}
