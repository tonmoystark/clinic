"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import { queryKeys } from "@/hooks/queries/keys";
import type {
  AnalyticsOverviewFilters,
  AnalyticsOverviewPayload,
} from "@/hooks/queries/types";

export function useAnalyticsOverview(
  filters: AnalyticsOverviewFilters = {},
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.analyticsOverview(filters),
    queryFn: () =>
      apiFetch<AnalyticsOverviewPayload>(
        "/api/analytics/overview",
        { params: filters },
      ),
    enabled,
  });
}
