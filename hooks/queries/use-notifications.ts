"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import { queryKeys } from "@/hooks/queries/keys";
import type {
  MarkAllNotificationsReadData,
  MarkAllNotificationsReadMeta,
  MarkNotificationReadMeta,
  NotificationItem,
  NotificationType,
  NotificationsListMeta,
  NotificationUnreadCount,
} from "@/hooks/queries/types";

export interface UseNotificationsFilters {
  isRead?: boolean;
  type?: NotificationType;
  entityType?: string;
  entityId?: string;
  page?: number;
  limit?: number;
  enabled?: boolean;
}

export function useNotifications(filters?: UseNotificationsFilters) {
  const { enabled = true, ...params } = filters ?? {};

  return useQuery({
    queryKey: queryKeys.notifications(params),
    queryFn: () =>
      apiFetch<NotificationItem[], NotificationsListMeta>(
        "/api/notifications",
        { params },
      ),
    enabled,
  });
}

export function useUnreadNotificationCount(enabled = true) {
  return useQuery({
    queryKey: queryKeys.notificationUnreadCount,
    queryFn: () =>
      apiFetch<NotificationUnreadCount, NotificationUnreadCount>(
        "/api/notifications/unread-count",
      ),
    enabled,
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<NotificationItem, MarkNotificationReadMeta>(
        `/api/notifications/${id}/read`,
        { method: "PATCH" },
      ),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.notificationsAll,
      });
      if (result.meta) {
        queryClient.setQueryData(queryKeys.notificationUnreadCount, {
          data: { unreadCount: result.meta.unreadCount },
          meta: { unreadCount: result.meta.unreadCount },
        });
      }
    },
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () =>
      apiFetch<
        MarkAllNotificationsReadData,
        MarkAllNotificationsReadMeta
      >("/api/notifications/read-all", { method: "PATCH" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.notificationsAll,
      });
      queryClient.setQueryData(queryKeys.notificationUnreadCount, {
        data: { unreadCount: 0 },
        meta: { unreadCount: 0 },
      });
    },
  });
}
