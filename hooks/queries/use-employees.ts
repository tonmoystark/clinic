"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import { queryKeys } from "@/hooks/queries/keys";
import type {
  EmployeeItem,
  EmployeeStatus,
  EmployeesListMeta,
} from "@/hooks/queries/types";
import type {
  CreateEmployeeInput,
  UpdateEmployeeStatusInput,
} from "@/lib/validations";

export interface UseEmployeesFilters {
  status?: EmployeeStatus;
  branchId?: string;
  search?: string;
  page?: number;
  limit?: number;
  enabled?: boolean;
}

export function useEmployees(filters?: UseEmployeesFilters) {
  const { enabled = true, ...params } = filters ?? {};

  return useQuery({
    queryKey: queryKeys.employees(params),
    queryFn: () =>
      apiFetch<EmployeeItem[], EmployeesListMeta>("/api/employees", {
        params,
      }),
    enabled,
  });
}

export function useCreateEmployee() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateEmployeeInput) =>
      apiFetch<EmployeeItem>("/api/employees", {
        method: "POST",
        body: input,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.employeesAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.branchesAll });
    },
  });
}

export function useUpdateEmployeeStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: UpdateEmployeeStatusInput;
    }) =>
      apiFetch<
        EmployeeItem,
        {
          previousStatus: EmployeeStatus;
          newStatus: EmployeeStatus;
          revokedSessionsCount: number;
        }
      >(`/api/employees/${id}/status`, {
        method: "PATCH",
        body: data,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.employeesAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.branchesAll });
    },
  });
}
