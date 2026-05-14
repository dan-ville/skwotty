import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { queryKeys } from "../keys"
import { api } from "../client"
import type { ProgramWorkoutListItem, ProgramWorkoutsResponse } from "../types"

export function useProgramWorkouts(programId: string | undefined) {
  const queryClient = useQueryClient()

  const query = useQuery<ProgramWorkoutsResponse>({
    queryKey: programId ? queryKeys.coaching.programWorkouts(programId) : ["coaching", "programs", "none", "workouts"],
    queryFn: () => api.programs.listProgramWorkouts(programId!),
    enabled: !!programId,
  })

  function invalidate() {
    if (!programId) return
    queryClient.invalidateQueries({ queryKey: queryKeys.coaching.programWorkouts(programId) })
    queryClient.invalidateQueries({ queryKey: ["coaching", "clients"] })
  }

  const create = useMutation({
    mutationFn: (input: { weekNumber: number; dayOfWeek: number; name: string; workoutType: string; notes?: string }) =>
      api.programs.createProgramWorkout(programId!, input),
    onSuccess: (data) => {
      // Inject the new workout into the cache synchronously so callers that
      // open the drawer in their own onSuccess can find it via pw.data before
      // the invalidate-triggered refetch completes (race fix).
      if (programId) {
        queryClient.setQueryData<ProgramWorkoutsResponse>(
          queryKeys.coaching.programWorkouts(programId),
          (prev) => ({
            workouts: [
              ...(prev?.workouts ?? []),
              { ...data.programWorkout, exercises: [] } as ProgramWorkoutListItem,
            ],
          }),
        )
      }
      invalidate()
    },
  })

  const update = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: { name?: string; weekNumber?: number; dayOfWeek?: number; workoutType?: string; notes?: string } }) =>
      api.programs.updateProgramWorkout(id, patch),
    onSuccess: invalidate,
  })

  const remove = useMutation({
    mutationFn: (id: string) => api.programs.deleteProgramWorkout(id),
    onSuccess: invalidate,
  })

  const expand = useMutation({
    mutationFn: (additionalWeeks: number) => api.programs.expandProgram(programId!, additionalWeeks),
    onSuccess: invalidate,
  })

  return {
    data: query.data?.workouts ?? [],
    isLoading: query.isLoading,
    error: query.error,
    create,
    update,
    remove,
    expand,
  }
}
