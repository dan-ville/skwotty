import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { useUserId } from "../lib/user-context"
import { getServices } from "../lib/services"
import { queryKeys } from "../lib/query-keys"

export function useProgram(id: string) {
  const userId = useUserId()
  const queryClient = useQueryClient()
  const { programs } = getServices()

  const query = useQuery({
    queryKey: queryKeys.programs.detail(id),
    queryFn: () => programs.getById(userId, id),
  })

  const update = useMutation({
    mutationFn: (input: any) => programs.update(userId, id, input),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.programs.detail(id) })
      queryClient.invalidateQueries({ queryKey: queryKeys.programs.all })
    },
  })

  const startWorkout = useMutation({
    mutationFn: (programWorkoutId: string) =>
      programs.startWorkout(userId, id, { programWorkoutId }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.programs.detail(id) })
      queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all })
    },
  })

  return {
    data: query.data,
    isLoading: query.isLoading,
    error: query.error,
    update,
    startWorkout,
  }
}
