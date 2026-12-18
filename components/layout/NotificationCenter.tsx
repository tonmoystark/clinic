"use client";

import { useState } from "react";
import { BellIcon, CheckCheckIcon, CircleIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useUnreadNotificationCount,
} from "@/hooks/queries";
import { useAppStore } from "@/stores/use-app-store";
import { formatNumber } from "@/lib/i18n";
import type { NotificationItem } from "@/hooks/queries/types";

function formatNotificationTime(
  value: string,
  locale: "en" | "bn",
): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.max(Math.floor(diffMs / 60000), 0);
  if (diffMinutes < 1) return locale === "bn" ? "এইমাত্র" : "Just now";
  if (diffMinutes < 60) {
    return locale === "bn"
      ? `${formatNumber(diffMinutes, locale)} মিনিট আগে`
      : `${diffMinutes}m ago`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return locale === "bn"
      ? `${formatNumber(diffHours, locale)} ঘণ্টা আগে`
      : `${diffHours}h ago`;
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) {
    return locale === "bn"
      ? `${formatNumber(diffDays, locale)} দিন আগে`
      : `${diffDays}d ago`;
  }

  return date.toLocaleDateString(locale === "bn" ? "bn-BD" : "en-US", {
    month: "short",
    day: "numeric",
  });
}

function NotificationRow({
  notification,
  locale,
  onMarkRead,
  isPending,
}: {
  notification: NotificationItem;
  locale: "en" | "bn";
  onMarkRead: (id: string) => void;
  isPending: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        if (!notification.isRead) onMarkRead(notification.id);
      }}
      disabled={isPending}
      className={
        notification.isRead
          ? "flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-muted/70"
          : "flex w-full items-start gap-2.5 rounded-lg border border-primary/15 bg-primary/5 px-2.5 py-2 text-left hover:bg-primary/10"
      }
    >
      <span className="mt-1.5 shrink-0">
        {notification.isRead ? (
          <CircleIcon className="size-2.5 text-muted-foreground/40" />
        ) : (
          <CircleIcon className="size-2.5 fill-primary text-primary" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span className="text-sm font-medium leading-tight">
            {notification.title}
          </span>
          <span className="shrink-0 text-[10px] text-muted-foreground">
            {formatNotificationTime(notification.createdAt, locale)}
          </span>
        </span>
        <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
          {notification.message}
        </span>
        {notification.entityType && notification.entityId && (
          <Badge variant="outline" className="mt-1.5 text-[10px]">
            {notification.entityType}
          </Badge>
        )}
      </span>
    </button>
  );
}

export function NotificationCenter() {
  const locale = useAppStore((state) => state.locale);
  const [filter, setFilter] = useState<"ALL" | "UNREAD">("ALL");
  const [page, setPage] = useState(1);
  const limit = 10;

  const unreadQuery = useUnreadNotificationCount();
  const notificationsQuery = useNotifications({
    isRead: filter === "UNREAD" ? false : undefined,
    page,
    limit,
  });
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const unreadCount =
    notificationsQuery.data?.meta?.unreadCount ??
    unreadQuery.data?.data?.unreadCount ??
    0;
  const notifications = notificationsQuery.data?.data ?? [];
  const meta = notificationsQuery.data?.meta;

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="relative"
            aria-label="Open notifications"
            title="Notifications"
          />
        }
      >
        <BellIcon className="size-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] leading-4 text-white">
            {formatNumber(unreadCount > 99 ? 99 : unreadCount, locale)}
          </span>
        )}
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[calc(100vw-1.5rem)] max-w-[380px] p-0 sm:w-[380px]"
      >
        <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
          <div>
            <p className="text-sm font-semibold">
              {locale === "bn" ? "নোটিফিকেশন" : "Notifications"}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {formatNumber(unreadCount, locale)}{" "}
              {locale === "bn" ? "টি পড়া বাকি" : "unread"}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={unreadCount === 0 || markAllRead.isPending}
            onClick={() => markAllRead.mutate()}
            className="gap-1.5 text-xs"
          >
            <CheckCheckIcon className="size-3.5" />
            {locale === "bn" ? "সব পড়া" : "Mark all read"}
          </Button>
        </div>

        <div className="flex gap-1.5 px-3 py-2">
          {(["ALL", "UNREAD"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => {
                setFilter(option);
                setPage(1);
              }}
              className={
                filter === option
                  ? "rounded-md bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground"
                  : "rounded-md border border-border px-2.5 py-1 text-[11px] text-muted-foreground"
              }
            >
              {option === "ALL"
                ? locale === "bn"
                  ? "সব"
                  : "All"
                : locale === "bn"
                  ? "পড়া বাকি"
                  : "Unread"}
            </button>
          ))}
        </div>

        <div className="max-h-[420px] overflow-y-auto px-1.5 pb-1.5">
          {notificationsQuery.isLoading ? (
            <div className="space-y-2 p-1.5">
              {[1, 2, 3].map((item) => (
                <Skeleton key={item} className="h-16 w-full rounded-lg" />
              ))}
            </div>
          ) : notificationsQuery.isError ? (
            <div className="px-3 py-8 text-center text-xs text-destructive">
              {locale === "bn"
                ? "নোটিফিকেশন লোড করা যায়নি"
                : "Could not load notifications"}
            </div>
          ) : notifications.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-muted-foreground">
              {locale === "bn"
                ? "কোনো নোটিফিকেশন নেই"
                : "No notifications"}
            </div>
          ) : (
            <div className="space-y-0.5">
              {notifications.map((notification) => (
                <NotificationRow
                  key={notification.id}
                  notification={notification}
                  locale={locale}
                  onMarkRead={(id) => markRead.mutate(id)}
                  isPending={markRead.isPending}
                />
              ))}
            </div>
          )}
        </div>

        {meta && meta.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
            <span>
              {formatNumber(meta.page, locale)} /{" "}
              {formatNumber(meta.totalPages, locale)}
            </span>
            <div className="flex gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(current - 1, 1))}
              >
                {locale === "bn" ? "আগে" : "Previous"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                {locale === "bn" ? "পরের" : "Next"}
              </Button>
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
