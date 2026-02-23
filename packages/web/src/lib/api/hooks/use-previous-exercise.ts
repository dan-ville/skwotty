import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "../keys";
import { api } from "../client";
import type { PreviousSetData } from "../types";

export function usePreviousExercise(exerciseId: string) {
  return useQuery<PreviousSetData[]>({
    queryKey: queryKeys.workouts.previousExercise(exerciseId),
    queryFn: () => api.workouts.getPrevious(exerciseId),
    staleTime: 5 * 60 * 1000,
  });
}
