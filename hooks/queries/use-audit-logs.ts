"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import { queryKeys } from "@/hooks/queries/keys";
import type {
  AuditLogItem,
  AuditLogsListMeta,
  UserRole,
} from "@/hooks/queries/types";

export interface UseAuditLogsFilters {
  actorId?: string;
  actorRole?: UserRole;
  entityType?: string;
  entityId?: string;
  action?: string;
  date?: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  limit?: number;
  enabled?: boolean;
}

export function useAuditLogs(filters?: UseAuditLogsFilters) {
  const { enabled = true, ...params } = filters ?? {};

  return useQuery({
    queryKey: queryKeys.auditLogs(params),
    queryFn: () =>
      apiFetch<AuditLogItem[], AuditLogsListMeta>("/api/audit-logs", {
        params,
      }),
    enabled,
  });
}
