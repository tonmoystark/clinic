"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getNotificationChannelName,
  getPusherClient,
} from "@/lib/pusher-client";
import { queryKeys } from "@/hooks/queries/keys";
import { toast } from "@/components/ui/toast";
import type { NotificationRealtimePayload } from "@/hooks/queries/types";

interface UseLiveNotificationsOptions {
  userId: string | null | undefined;
}

export function useLiveNotifications({
  userId,
}: UseLiveNotificationsOptions): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!userId) return;

    const pusher = getPusherClient();
    if (!pusher) return;

    const channelName = getNotificationChannelName(userId);
    const channel = pusher.subscribe(channelName);

    const handleNewNotification = (payload: NotificationRealtimePayload) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.notificationsAll,
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.notificationUnreadCount,
      });

      toast.add({
        title: payload.title,
        description: payload.message,
        type: "info",
        timeout: 5000,
      });
    };

    channel.bind("notification:new", handleNewNotification);

    return () => {
      channel.unbind("notification:new", handleNewNotification);
      pusher.unsubscribe(channelName);
    };
  }, [userId, queryClient]);
}
