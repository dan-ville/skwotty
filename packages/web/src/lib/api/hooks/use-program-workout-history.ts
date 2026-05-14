import { useQuery } from "@tanstack/react-query"
import { queryKeys } from "../keys"
import { api } from "../client"
import type { ProgramWorkoutHistoryResponse } from "../types"

export function useProgramWorkoutHistory(programWorkoutId: string | undefined) {
  return useQuery<ProgramWorkoutHistoryResponse>({
    queryKey: programWorkoutId
      ? queryKeys.coaching.programWorkoutHistory(programWorkoutId)
      : ["coaching", "program-workouts", "none", "history"],
    queryFn: () => api.programs.getProgramWorkoutHistory(programWorkoutId!),
    enabled: !!programWorkoutId,
  })
}
