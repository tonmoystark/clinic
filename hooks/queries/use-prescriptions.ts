"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import { queryKeys } from "@/hooks/queries/keys";
import type {
  PrescriptionDetail,
  PrescriptionsListMeta,
} from "@/hooks/queries/types";
import type {
  CreatePrescriptionInput,
  UpdatePrescriptionInput,
} from "@/lib/validations";

export interface UsePrescriptionsFilters {
  patientId?: string;
  branchId?: string;
  search?: string;
  page?: number;
  limit?: number;
  enabled?: boolean;
}

export function usePrescriptions(filters?: UsePrescriptionsFilters) {
  const { enabled = true, ...params } = filters ?? {};

  return useQuery({
    queryKey: queryKeys.prescriptions(params),
    queryFn: () =>
      apiFetch<PrescriptionDetail[], PrescriptionsListMeta>(
        "/api/prescriptions",
        { params },
      ),
    enabled,
  });
}

export function usePrescriptionDetail(
  id: string | null | undefined,
  options?: { enabled?: boolean },
) {
  const { enabled = true } = options ?? {};

  return useQuery({
    queryKey: queryKeys.prescriptionDetail(id ?? ""),
    queryFn: () =>
      apiFetch<
        PrescriptionDetail,
        { medicineCount: number; recommendedTestsCount: number }
      >(`/api/prescriptions/${id}`),
    enabled: Boolean(id) && enabled,
  });
}

export function useCreatePrescription() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreatePrescriptionInput) =>
      apiFetch<PrescriptionDetail>("/api/prescriptions", {
        method: "POST",
        body: input,
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.prescriptionsAll,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tokensAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tokenStatsAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.patientMe });
      if (res.data.patientId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.patientDetail(res.data.patientId),
        });
      }
    },
  });
}

export function useUpdatePrescription() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: UpdatePrescriptionInput;
    }) =>
      apiFetch<
        PrescriptionDetail,
        { medicineCount: number; recommendedTestsCount: number }
      >(`/api/prescriptions/${id}`, {
        method: "PATCH",
        body: data,
      }),
    onSuccess: (res, variables) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.prescriptionsAll,
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.prescriptionDetail(variables.id),
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tokensAll });
      if (res.data.patientId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.patientDetail(res.data.patientId),
        });
      }
    },
  });
}
