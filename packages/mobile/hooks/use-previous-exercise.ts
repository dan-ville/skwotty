import { useQuery } from "@tanstack/react-query";
import { getServices } from "../lib/services";
import { useUserId } from "../lib/user-context";
import { queryKeys } from "../lib/query-keys";

export function usePreviousExercise(exerciseId: string) {
  const userId = useUserId();
  const services = getServices();

  const query = useQuery({
    queryKey: queryKeys.workouts.previousExercise(exerciseId),
    queryFn: () => services.workouts.getPreviousSets(userId, { exerciseId }),
    enabled: !!exerciseId,
  });

  return {
    data: query.data ?? [],
    isLoading: query.isLoading,
  };
}
