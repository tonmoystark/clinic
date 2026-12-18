"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getNotificationChannelName,
  getPusherClient,
} from "@/lib/pusher-client";
import { queryKeys } from "@/hooks/queries/keys";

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

    const handleNewNotification = () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.notificationsAll,
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.notificationUnreadCount,
      });
    };

    channel.bind("notification:new", handleNewNotification);

    return () => {
      channel.unbind("notification:new", handleNewNotification);
      pusher.unsubscribe(channelName);
    };
  }, [userId, queryClient]);
}
