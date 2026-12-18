import Pusher from "pusher";
import type { TokenStatus, VisitType } from "@/lib/generated/prisma/client";

export interface BranchEventPayloadMap {
  "token:created": {
    tokenId: string;
    tokenNumber: number;
    status: TokenStatus;
    visitType: VisitType;
  };
  "token:updated": {
    tokenId: string;
    tokenNumber: number;
    previousStatus: TokenStatus;
    newStatus: TokenStatus;
  };
  "token:shifted": {
    tokenId: string;
    fromBranchId: string;
    toBranchId: string;
    newTokenNumber: number;
  };
}

export type BranchRealtimeEvent = keyof BranchEventPayloadMap;

const globalForPusher = globalThis as unknown as {
  pusherServer: Pusher | null | undefined;
};

function createPusherServer(): Pusher | null {
  const appId = process.env.PUSHER_APP_ID;
  const key = process.env.PUSHER_KEY;
  const secret = process.env.PUSHER_SECRET;
  const cluster = process.env.PUSHER_CLUSTER ?? "ap2";

  if (!appId || !key || !secret) {
    return null;
  }

  return new Pusher({
    appId,
    key,
    secret,
    cluster,
    useTLS: true,
  });
}

export const pusherServer: Pusher | null =
  globalForPusher.pusherServer !== undefined
    ? globalForPusher.pusherServer
    : createPusherServer();

if (process.env.NODE_ENV !== "production") {
  globalForPusher.pusherServer = pusherServer;
}

export function getBranchChannelName(branchId: string, dateStr: string): string {
  return `branch-${branchId}-${dateStr}`;
}

export function getNotificationChannelName(userId: string): string {
  return `private-notifications-${userId}`;
}

export interface NotificationRealtimePayload {
  notificationId: string;
  type: string;
  title: string;
  message: string;
  entityType: string | null;
  entityId: string | null;
  payload: unknown;
  createdAt: string;
}

export async function broadcastNotificationEvent(
  userId: string,
  payload: NotificationRealtimePayload,
): Promise<boolean> {
  if (!pusherServer) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(
        `[PUSHER_SKIPPED] Missing Pusher env vars; skipped "notification:new" for user ${userId}.`,
      );
    }
    return false;
  }

  const channel = getNotificationChannelName(userId);

  try {
    await pusherServer.trigger(channel, "notification:new", payload);
    return true;
  } catch (error) {
    console.error(
      `[PUSHER_ERROR] Failed to broadcast "notification:new" on ${channel}:`,
      error,
    );
    return false;
  }
}

/**
 * Broadcasts a real-time event to `branch-{branchId}-{YYYY-MM-DD}`.
 * Never throws so a Pusher outage or unconfigured env in local dev
 * cannot break committed database mutations.
 */
export async function broadcastBranchEvent<E extends BranchRealtimeEvent>(
  branchId: string,
  dateStr: string,
  event: E,
  payload: BranchEventPayloadMap[E],
): Promise<boolean> {
  if (!pusherServer) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(
        `[PUSHER_SKIPPED] Missing Pusher env vars; skipped "${event}" on ${getBranchChannelName(branchId, dateStr)}.`,
      );
    }
    return false;
  }

  const channel = getBranchChannelName(branchId, dateStr);

  try {
    await pusherServer.trigger(channel, event, payload);
    return true;
  } catch (error) {
    console.error(`[PUSHER_ERROR] Failed to broadcast "${event}" on ${channel}:`, error);
    return false;
  }
}
