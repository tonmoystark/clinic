"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getBranchChannelName, getPusherClient } from "@/lib/pusher-client";
import { queryKeys } from "@/hooks/queries/keys";
import { useAppStore } from "@/stores/use-app-store";
import type { TokenStatus } from "@/hooks/queries/types";

interface TokenUpdatedEvent {
  tokenId: string;
  tokenNumber: number;
  previousStatus: TokenStatus;
  newStatus: TokenStatus;
}

function playQueueChime(): void {
  if (typeof window === "undefined") return;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Soft two-tone clinical chime (C5 -> E5)
    const tones = [523.25, 659.25];
    tones.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.36);
    });

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 700);
  } catch {
    // Ignore autoplay / audio context restrictions silently
  }
}

export interface UseLiveQueueSyncOptions {
  branchId: string | null | undefined;
  date: string | null | undefined;
  enabled?: boolean;
  playChimeOnInRoom?: boolean;
  onTokenInRoom?: (event: TokenUpdatedEvent) => void;
}

/**
 * Subscribes to Pusher channel `branch-${branchId}-${date}` and invalidates
 * relevant TanStack Query caches on `token:created`, `token:updated`, and `token:shifted`.
 */
export function useLiveQueueSync({
  branchId,
  date,
  enabled = true,
  playChimeOnInRoom = false,
  onTokenInRoom,
}: UseLiveQueueSyncOptions): void {
  const queryClient = useQueryClient();
  const soundEnabled = useAppStore((state) => state.soundEnabled);

  useEffect(() => {
    if (!enabled || !branchId || !date) return;

    const pusher = getPusherClient();
    if (!pusher) return;

    const channelName = getBranchChannelName(branchId, date);
    const channel = pusher.subscribe(channelName);

    const invalidateQueueCaches = () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tokensAll });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.publicQueueAll,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tokenStatsAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.branchesAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.patientMe });
    };

    const handleCreated = () => {
      invalidateQueueCaches();
    };

    const handleUpdated = (payload: TokenUpdatedEvent) => {
      invalidateQueueCaches();
      if (payload.newStatus === "IN_ROOM") {
        if (playChimeOnInRoom && soundEnabled) {
          playQueueChime();
        }
        onTokenInRoom?.(payload);
      }
    };

    const handleShifted = () => {
      invalidateQueueCaches();
    };

    channel.bind("token:created", handleCreated);
    channel.bind("token:updated", handleUpdated);
    channel.bind("token:shifted", handleShifted);

    return () => {
      channel.unbind("token:created", handleCreated);
      channel.unbind("token:updated", handleUpdated);
      channel.unbind("token:shifted", handleShifted);
      pusher.unsubscribe(channelName);
    };
  }, [
    enabled,
    branchId,
    date,
    playChimeOnInRoom,
    soundEnabled,
    onTokenInRoom,
    queryClient,
  ]);
}
