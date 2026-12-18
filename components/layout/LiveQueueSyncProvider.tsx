"use client";

import { useLiveQueueSync } from "@/hooks/use-live-queue-sync";
import { useLiveNotifications } from "@/hooks/use-live-notifications";
import { useAppStore } from "@/stores/use-app-store";
import type { UserRole } from "@/hooks/queries/types";

interface LiveQueueSyncProviderProps {
  role: UserRole;
  userId: string;
}

export function LiveQueueSyncProvider({
  role,
  userId,
}: LiveQueueSyncProviderProps) {
  const activeBranchId = useAppStore((state) => state.activeBranchId);
  const activeDate = useAppStore((state) => state.activeDate);

  useLiveQueueSync({
    branchId: activeBranchId,
    date: activeDate,
    playChimeOnInRoom: role !== "PATIENT",
  });
  useLiveNotifications({ userId });

  return null;
}
