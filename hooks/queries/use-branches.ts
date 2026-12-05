"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import { queryKeys } from "@/hooks/queries/keys";
import type {
  BranchItem,
  BranchScheduleItem,
  BranchScheduleMeta,
  BranchesListMeta,
} from "@/hooks/queries/types";
import type {
  CreateBranchInput,
  UpdateBranchInput,
  UpsertScheduleInput,
} from "@/lib/validations";

export function useBranches(options?: {
  date?: string;
  includeInactive?: boolean;
  enabled?: boolean;
}) {
  const { date, includeInactive, enabled = true } = options ?? {};

  return useQuery({
    queryKey: queryKeys.branches(date, includeInactive),
    queryFn: () =>
      apiFetch<BranchItem[], BranchesListMeta>("/api/branches", {
        params: {
          date,
          includeInactive: includeInactive ? "true" : undefined,
        },
      }),
    enabled,
  });
}

export function useBranchDetail(
  id: string | null | undefined,
  options?: { date?: string; enabled?: boolean },
) {
  const { date, enabled = true } = options ?? {};

  return useQuery({
    queryKey: queryKeys.branchDetail(id ?? "", date),
    queryFn: () =>
      apiFetch<BranchItem>(`/api/branches/${id}`, {
        params: { date },
      }),
    enabled: Boolean(id) && enabled,
  });
}

export function useBranchSchedule(
  id: string | null | undefined,
  options?: { enabled?: boolean },
) {
  const { enabled = true } = options ?? {};

  return useQuery({
    queryKey: queryKeys.branchSchedule(id ?? ""),
    queryFn: () =>
      apiFetch<BranchScheduleItem[], BranchScheduleMeta>(
        `/api/branches/${id}/schedule`,
      ),
    enabled: Boolean(id) && enabled,
  });
}

export function useCreateBranch() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateBranchInput) =>
      apiFetch<BranchItem>("/api/branches", {
        method: "POST",
        body: input,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.branchesAll });
    },
  });
}

export function useUpdateBranch() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateBranchInput }) =>
      apiFetch<BranchItem>(`/api/branches/${id}`, {
        method: "PATCH",
        body: data,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.branchesAll });
    },
  });
}

export function useUpsertBranchSchedule() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      branchId,
      data,
    }: {
      branchId: string;
      data: UpsertScheduleInput;
    }) =>
      apiFetch<BranchScheduleItem[], BranchScheduleMeta>(
        `/api/branches/${branchId}/schedule`,
        {
          method: "PUT",
          body: data,
        },
      ),
    onSuccess: (_res, variables) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.branchesAll });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.branchSchedule(variables.branchId),
      });
    },
  });
}
