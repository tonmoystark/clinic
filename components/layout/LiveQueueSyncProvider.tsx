"use client";

import { useLiveQueueSync } from "@/hooks/use-live-queue-sync";
import { useAppStore } from "@/stores/use-app-store";
import type { UserRole } from "@/hooks/queries/types";

interface LiveQueueSyncProviderProps {
  role: UserRole;
}

export function LiveQueueSyncProvider({ role }: LiveQueueSyncProviderProps) {
  const activeBranchId = useAppStore((state) => state.activeBranchId);
  const activeDate = useAppStore((state) => state.activeDate);

  useLiveQueueSync({
    branchId: activeBranchId,
    date: activeDate,
    playChimeOnInRoom: role !== "PATIENT",
  });

  return null;
}
