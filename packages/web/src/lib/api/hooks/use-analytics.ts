import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "../keys";
import { api } from "../client";
import type { AnalyticsData } from "../types";

export function useAnalytics() {
  const query = useQuery<AnalyticsData>({
    queryKey: queryKeys.analytics.all,
    queryFn: () => api.analytics.getAll(),
  });

  return {
    data: query.data,
    isLoading: query.isLoading,
    error: query.error,
  };
}
