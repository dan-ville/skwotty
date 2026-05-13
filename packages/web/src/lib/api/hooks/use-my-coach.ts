import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { queryKeys } from "../keys"
import { api } from "../client"
import type { MyCoachResponse } from "../types"

export function useMyCoach() {
  const queryClient = useQueryClient()

  const query = useQuery<MyCoachResponse | null>({
    queryKey: queryKeys.coaching.myCoach,
    queryFn: () => api.coaching.getMyCoach(),
  })

  const startWorkout = useMutation<{ workout: { id: string; status: string } }, Error, string>({
    mutationFn: (programWorkoutId: string) => api.programs.startProgramWorkout(programWorkoutId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.coaching.myCoach })
      queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all })
    },
  })

  return {
    data: query.data ?? null,
    isLoading: query.isLoading,
    error: query.error,
    startWorkout,
  }
}
