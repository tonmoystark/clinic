"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { apiFetch, type ApiResponse } from "@/lib/api-client";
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
    placeholderData: keepPreviousData,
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

const STATUS_COUNT_KEY: Record<
  TokenStatus,
  "upcoming" | "inRoom" | "checked" | "absent" | "failed"
> = {
  UPCOMING: "upcoming",
  IN_ROOM: "inRoom",
  CHECKED: "checked",
  ABSENT: "absent",
  FAILED: "failed",
};

type TokensListResponse = ApiResponse<StaffTokenItem[], StaffTokensListMeta>;
type TokenStatsResponse = ApiResponse<TokenStatsPayload>;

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
    onMutate: async ({ id, data }) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: queryKeys.tokensAll }),
        queryClient.cancelQueries({ queryKey: queryKeys.tokenStatsAll }),
      ]);

      const previousTokenQueries = queryClient.getQueriesData<TokensListResponse>(
        { queryKey: queryKeys.tokensAll },
      );
      const previousStatQueries = queryClient.getQueriesData<TokenStatsResponse>(
        { queryKey: queryKeys.tokenStatsAll },
      );

      let matchedToken: StaffTokenItem | null = null;
      let matchedBranchId: string | null = null;
      let matchedDate: string | null = null;

      for (const [key, snapshot] of previousTokenQueries) {
        const found = snapshot?.data.find((item) => item.id === id);
        if (found) {
          matchedToken = found;
          matchedBranchId = typeof key[1] === "string" ? key[1] : found.branchId;
          matchedDate = typeof key[2] === "string" ? key[2] : null;
          break;
        }
      }

      if (!matchedToken || matchedToken.status === data.status) {
        return {
          previousTokenQueries,
          previousStatQueries,
          previousStatus: matchedToken?.status ?? null,
          nextStatus: data.status,
          matchedBranchId,
          matchedDate,
        };
      }

      const previousStatus = matchedToken.status;
      const nextStatus = data.status;
      const nowIso = new Date().toISOString();

      const optimisticToken: StaffTokenItem = {
        ...matchedToken,
        status: nextStatus,
        checkedInAt:
          nextStatus === "IN_ROOM" || nextStatus === "CHECKED"
            ? (matchedToken.checkedInAt ?? nowIso)
            : matchedToken.checkedInAt,
        completedAt:
          nextStatus === "CHECKED"
            ? nowIso
            : nextStatus === "IN_ROOM" || nextStatus === "UPCOMING"
              ? null
              : matchedToken.completedAt,
        updatedAt: nowIso,
      };

      const prevBucket = STATUS_COUNT_KEY[previousStatus];
      const nextBucket = STATUS_COUNT_KEY[nextStatus];

      // Update every cached tokens query for the affected branch & date
      for (const [key, snapshot] of previousTokenQueries) {
        if (!snapshot) continue;
        const keyBranchId = typeof key[1] === "string" ? key[1] : null;
        const keyDate = typeof key[2] === "string" ? key[2] : null;
        const keyStatus = typeof key[3] === "string" ? key[3] : "ALL";

        if (matchedBranchId && keyBranchId && keyBranchId !== matchedBranchId) {
          continue;
        }
        if (matchedDate && keyDate && keyDate !== matchedDate) {
          continue;
        }

        let nextItems: StaffTokenItem[];
        if (keyStatus === "ALL") {
          nextItems = snapshot.data.map((item) =>
            item.id === id ? optimisticToken : item,
          );
        } else if (keyStatus === nextStatus) {
          const exists = snapshot.data.some((item) => item.id === id);
          nextItems = exists
            ? snapshot.data.map((item) =>
                item.id === id ? optimisticToken : item,
              )
            : [...snapshot.data, optimisticToken].sort(
                (a, b) => a.tokenNumber - b.tokenNumber,
              );
        } else {
          nextItems = snapshot.data.filter((item) => item.id !== id);
        }

        let nextMeta = snapshot.meta;
        if (snapshot.meta) {
          const nextCounts = {
            ...snapshot.meta.counts,
            [prevBucket]: Math.max(0, snapshot.meta.counts[prevBucket] - 1),
            [nextBucket]: snapshot.meta.counts[nextBucket] + 1,
          };

          let nextServing = snapshot.meta.currentlyServingTokenNumber;
          if (nextStatus === "IN_ROOM") {
            nextServing = optimisticToken.tokenNumber;
          } else if (
            previousStatus === "IN_ROOM" &&
            nextServing === optimisticToken.tokenNumber
          ) {
            nextServing = null;
          }

          nextMeta = {
            ...snapshot.meta,
            counts: nextCounts,
            currentlyServingTokenNumber: nextServing,
          };
        }

        queryClient.setQueryData<TokensListResponse>(key, {
          ...snapshot,
          data: nextItems,
          meta: nextMeta,
        });
      }

      // Update cached KPI stats for the same branch & date
      for (const [key, snapshot] of previousStatQueries) {
        if (!snapshot) continue;
        const keyBranchId = typeof key[1] === "string" ? key[1] : null;
        const keyDate = typeof key[2] === "string" ? key[2] : null;

        if (
          matchedBranchId &&
          keyBranchId &&
          keyBranchId !== "all" &&
          keyBranchId !== matchedBranchId
        ) {
          continue;
        }
        if (
          matchedDate &&
          keyDate &&
          keyDate !== "today" &&
          keyDate !== matchedDate
        ) {
          continue;
        }

        let nextServing = snapshot.data.currentlyServingTokenNumber;
        if (nextStatus === "IN_ROOM") {
          nextServing = optimisticToken.tokenNumber;
        } else if (
          previousStatus === "IN_ROOM" &&
          nextServing === optimisticToken.tokenNumber
        ) {
          nextServing = null;
        }

        queryClient.setQueryData<TokenStatsResponse>(key, {
          ...snapshot,
          data: {
            ...snapshot.data,
            [prevBucket]: Math.max(0, snapshot.data[prevBucket] - 1),
            [nextBucket]: snapshot.data[nextBucket] + 1,
            currentlyServingTokenNumber: nextServing,
          },
        });
      }

      return {
        previousTokenQueries,
        previousStatQueries,
        previousStatus,
        nextStatus,
        matchedBranchId,
        matchedDate,
      };
    },
    onError: (_err, _variables, context) => {
      if (!context) return;
      for (const [key, snapshot] of context.previousTokenQueries) {
        queryClient.setQueryData(key, snapshot);
      }
      for (const [key, snapshot] of context.previousStatQueries) {
        queryClient.setQueryData(key, snapshot);
      }
    },
    onSettled: (res, _err, variables, context) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tokensAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.publicQueueAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tokenStatsAll });

      const touchedFailed =
        variables.data.status === "FAILED" ||
        context?.previousStatus === "FAILED" ||
        res?.meta?.previousStatus === "FAILED";

      if (touchedFailed) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.branchesAll });
      }

      if (res?.data.patientId) {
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
