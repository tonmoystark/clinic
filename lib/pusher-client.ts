"use client";

import Pusher from "pusher-js";

let pusherClientInstance: Pusher | null = null;

/**
 * Returns a browser-only singleton Pusher client, or `null` when
 * `NEXT_PUBLIC_PUSHER_KEY` is not yet configured in `.env`.
 */
export function getPusherClient(): Pusher | null {
  if (typeof window === "undefined") {
    return null;
  }

  const key = process.env.NEXT_PUBLIC_PUSHER_KEY?.trim();
  const cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER?.trim() || "ap2";

  if (!key) {
    return null;
  }

  if (!pusherClientInstance) {
    pusherClientInstance = new Pusher(key, {
      cluster,
      forceTLS: true,
      authEndpoint: "/api/pusher/auth",
    });
  }

  return pusherClientInstance;
}

export function getBranchChannelName(branchId: string, dateStr: string): string {
  return `branch-${branchId}-${dateStr}`;
}

export function getNotificationChannelName(userId: string): string {
  return `private-notifications-${userId}`;
}
