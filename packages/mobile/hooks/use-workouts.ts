import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getServices } from "../lib/services";
import { useUserId } from "../lib/user-context";
import { queryKeys } from "../lib/query-keys";

export function useWorkouts() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  const services = getServices();

  const query = useQuery({
    queryKey: queryKeys.workouts.all,
    queryFn: () => services.workouts.list(userId, {}),
  });

  const create = useMutation({
    mutationFn: (input?: { name?: string; sourceBlueprintId?: string }) =>
      services.workouts.create(userId, {
        status: "in_progress",
        ...input,
      }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all });
    },
  });

  return {
    data: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    create,
  };
}
