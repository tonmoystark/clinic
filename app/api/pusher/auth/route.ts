import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth-guard";
import { ApiError, handleApiError } from "@/lib/api-response";
import {
  getNotificationChannelName,
  pusherServer,
} from "@/lib/pusher-server";

export async function POST(req: NextRequest) {
  try {
    const authResult = await withAuth(req);
    if (!authResult.ok) return authResult.response;

    if (!pusherServer) {
      throw new ApiError(
        "INTERNAL_SERVER_ERROR",
        "Pusher is not configured.",
        500,
      );
    }

    const formData = await req.formData();
    const socketId = String(formData.get("socket_id") ?? "").trim();
    const channelName = String(formData.get("channel_name") ?? "").trim();

    if (!socketId || !channelName) {
      throw new ApiError(
        "VALIDATION_ERROR",
        "Pusher socket_id and channel_name are required.",
        400,
      );
    }

    const expectedChannel = getNotificationChannelName(authResult.user.id);
    if (channelName !== expectedChannel) {
      throw new ApiError(
        "FORBIDDEN",
        "You cannot authorize this notification channel.",
        403,
      );
    }

    const auth = pusherServer.authenticate(channelName, socketId);
    return NextResponse.json(auth);
  } catch (error) {
    return handleApiError(error);
  }
}
