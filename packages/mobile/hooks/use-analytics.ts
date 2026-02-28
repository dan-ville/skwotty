import { useQuery } from "@tanstack/react-query";
import { getServices } from "../lib/services";
import { useUserId } from "../lib/user-context";
import { queryKeys } from "../lib/query-keys";

export function useAnalytics() {
  const userId = useUserId();
  const services = getServices();

  const query = useQuery({
    queryKey: queryKeys.analytics.all,
    queryFn: () => services.analytics.getAnalytics(userId),
  });

  return {
    data: query.data,
    isLoading: query.isLoading,
    error: query.error,
  };
}
