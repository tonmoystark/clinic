"use client";

import { usePathname } from "next/navigation";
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
  const pathname = usePathname();
  const activeBranchId = useAppStore((state) => state.activeBranchId);
  const activeDate = useAppStore((state) => state.activeDate);
  const isAnalyticsPage = pathname === "/doctor/analytics";

  useLiveQueueSync({
    branchId: activeBranchId,
    date: activeDate,
    enabled: !isAnalyticsPage,
    playChimeOnInRoom: role !== "PATIENT",
  });
  useLiveNotifications({ userId });

  return null;
}
