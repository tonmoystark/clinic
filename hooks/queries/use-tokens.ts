"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import { queryKeys } from "@/hooks/queries/keys";
import type {
  MaskedQueueToken,
  PublicQueueMeta,
  StaffTokenItem,
  StaffTokensListMeta,
  TokenStatsPayload,
  TokenStatus,
} from "@/hooks/queries/types";
import type {
  CreateTokenInput,
  ShiftBranchInput,
  UpdateTokenStatusInput,
} from "@/lib/validations";

export function useTokens(options: {
  branchId: string | null | undefined;
  date: string;
  status?: TokenStatus;
  enabled?: boolean;
}) {
  const { branchId, date, status, enabled = true } = options;

  return useQuery({
    queryKey: queryKeys.tokens(branchId ?? "", date, status),
    queryFn: () =>
      apiFetch<StaffTokenItem[], StaffTokensListMeta>("/api/tokens", {
        params: {
          branchId: branchId ?? undefined,
          date,
          status,
        },
      }),
    enabled: Boolean(branchId) && Boolean(date) && enabled,
  });
}

export function usePublicQueue(options: {
  branchId: string | null | undefined;
  date: string;
  status?: TokenStatus;
  enabled?: boolean;
  refetchInterval?: number | false;
}) {
  const { branchId, date, status, enabled = true, refetchInterval } = options;

  return useQuery({
    queryKey: queryKeys.publicQueue(branchId ?? "", date, status),
    queryFn: () =>
      apiFetch<MaskedQueueToken[], PublicQueueMeta>("/api/tokens/queue", {
        params: {
          branchId: branchId ?? undefined,
          date,
          status,
        },
      }),
    enabled: Boolean(branchId) && Boolean(date) && enabled,
    refetchInterval,
  });
}

export function useTokenStats(options?: {
  branchId?: string | null;
  date?: string;
  enabled?: boolean;
}) {
  const { branchId, date, enabled = true } = options ?? {};

  return useQuery({
    queryKey: queryKeys.tokenStats(branchId ?? undefined, date),
    queryFn: () =>
      apiFetch<TokenStatsPayload>("/api/tokens/stats", {
        params: {
          branchId: branchId ?? undefined,
          date,
        },
      }),
    enabled,
  });
}

export function useCreateToken() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateTokenInput) =>
      apiFetch<
        StaffTokenItem,
        {
          date: string;
          dailyTokenLimit: number;
          bookedCount: number;
          remainingTokens: number;
        }
      >("/api/tokens", {
        method: "POST",
        body: input,
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tokensAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.publicQueueAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tokenStatsAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.branchesAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.patientMe });
      if (res.data.patientId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.patientDetail(res.data.patientId),
        });
      }
    },
  });
}

export function useUpdateTokenStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: UpdateTokenStatusInput;
    }) =>
      apiFetch<
        StaffTokenItem,
        {
          changed: boolean;
          previousStatus: TokenStatus;
          newStatus: TokenStatus;
          date: string;
        }
      >(`/api/tokens/${id}/status`, {
        method: "PATCH",
        body: data,
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tokensAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.publicQueueAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tokenStatsAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.branchesAll });
      if (res.data.patientId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.patientDetail(res.data.patientId),
        });
      }
    },
  });
}

export function useShiftTokenBranch() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: ShiftBranchInput }) =>
      apiFetch<
        { previousToken: StaffTokenItem; newToken: StaffTokenItem },
        {
          fromBranchId: string;
          toBranchId: string;
          fromDate: string;
          toDate: string;
          dailyTokenLimit: number;
          bookedCount: number;
          remainingTokens: number;
        }
      >(`/api/tokens/${id}/shift-branch`, {
        method: "PATCH",
        body: data,
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tokensAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.publicQueueAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tokenStatsAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.branchesAll });
      if (res.data.newToken.patientId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.patientDetail(res.data.newToken.patientId),
        });
      }
    },
  });
}
