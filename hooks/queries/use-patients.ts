"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import { queryKeys } from "@/hooks/queries/keys";
import type {
  EditRequestItem,
  EditRequestsListMeta,
  PatientDossier,
  PatientDossierMeta,
  PatientMeMeta,
  PatientMePayload,
  PatientProfileSummary,
  PatientsListMeta,
  RequestStatus,
} from "@/hooks/queries/types";
import type {
  CreateEditRequestInput,
  CreateSelfPatientInput,
  CreateWalkInPatientInput,
  ReviewEditRequestInput,
  UpdatePatientInput,
  UpdateSelfPatientInput,
} from "@/lib/validations";

export interface UsePatientsFilters {
  search?: string;
  page?: number;
  limit?: number;
  enabled?: boolean;
}

export function usePatients(filters?: UsePatientsFilters) {
  const { enabled = true, ...params } = filters ?? {};

  return useQuery({
    queryKey: queryKeys.patients(params),
    queryFn: () =>
      apiFetch<PatientProfileSummary[], PatientsListMeta>("/api/patients", {
        params,
      }),
    enabled,
  });
}

export function usePatientDetail(
  id: string | null | undefined,
  options?: { enabled?: boolean },
) {
  const { enabled = true } = options ?? {};

  return useQuery({
    queryKey: queryKeys.patientDetail(id ?? ""),
    queryFn: () =>
      apiFetch<PatientDossier, PatientDossierMeta>(`/api/patients/${id}`),
    enabled: Boolean(id) && enabled,
  });
}

export function usePatientMe(options?: { enabled?: boolean }) {
  const { enabled = true } = options ?? {};

  return useQuery({
    queryKey: queryKeys.patientMe,
    queryFn: () =>
      apiFetch<PatientMePayload, PatientMeMeta>("/api/patients/me"),
    enabled,
  });
}

export function useCreateWalkInPatient() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateWalkInPatientInput) =>
      apiFetch<PatientProfileSummary>("/api/patients", {
        method: "POST",
        body: input,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.patientsAll });
    },
  });
}

export function useUpdatePatientMe() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateSelfPatientInput | CreateSelfPatientInput) =>
      apiFetch<
        PatientProfileSummary,
        { profileCompleted: boolean; created: boolean }
      >("/api/patients/me", {
        method: "PATCH",
        body: input,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.patientMe });
    },
  });
}

export function useUpdatePatient() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdatePatientInput }) =>
      apiFetch<PatientProfileSummary>(`/api/patients/${id}`, {
        method: "PATCH",
        body: data,
      }),
    onSuccess: (_res, variables) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.patientsAll });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.patientDetail(variables.id),
      });
    },
  });
}

export interface UseEditRequestsFilters {
  status?: RequestStatus;
  patientId?: string;
  page?: number;
  limit?: number;
  enabled?: boolean;
}

export function useEditRequests(filters?: UseEditRequestsFilters) {
  const { enabled = true, ...params } = filters ?? {};

  return useQuery({
    queryKey: queryKeys.editRequests(params),
    queryFn: () =>
      apiFetch<EditRequestItem[], EditRequestsListMeta>(
        "/api/patients/edit-requests",
        { params },
      ),
    enabled,
  });
}

export function useCreateEditRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateEditRequestInput) =>
      apiFetch<EditRequestItem>("/api/patients/edit-requests", {
        method: "POST",
        body: input,
      }),
    onSuccess: (_res, variables) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.editRequestsAll,
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.patientDetail(variables.patientId),
      });
    },
  });
}

export function useReviewEditRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: ReviewEditRequestInput;
    }) =>
      apiFetch<
        { editRequest: EditRequestItem; patient: PatientProfileSummary },
        { decision: "APPROVED" | "REJECTED"; reviewedAt: string | null }
      >(`/api/patients/edit-requests/${id}/review`, {
        method: "PATCH",
        body: data,
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.editRequestsAll,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.patientsAll });
      if (res.data.patient?.id) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.patientDetail(res.data.patient.id),
        });
      }
    },
  });
}
