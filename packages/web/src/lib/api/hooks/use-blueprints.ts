import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { useRouter } from "@tanstack/react-router"
import { queryKeys } from "../keys"
import { api } from "../client"
import type {
  BlueprintListItem,
  CreateBlueprintInput,
  UpdateBlueprintInput,
  WorkoutListItem,
} from "../types"

export function useBlueprints() {
  const queryClient = useQueryClient()
  const router = useRouter()

  const query = useQuery<BlueprintListItem[]>({
    queryKey: queryKeys.blueprints.all,
    queryFn: () => api.blueprints.list(),
  })

  const create = useMutation({
    mutationFn: (input: CreateBlueprintInput) => api.blueprints.create(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.blueprints.all })
    },
  })

  const update = useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateBlueprintInput }) =>
      api.blueprints.update(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.blueprints.all })
    },
  })

  const remove = useMutation({
    mutationFn: (id: string) => api.blueprints.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.blueprints.all })
    },
  })

  const startWorkout = useMutation({
    mutationFn: (sourceBlueprintId: string) => {
      const cached = queryClient.getQueryData<WorkoutListItem[]>(queryKeys.workouts.all)
      if (cached?.some((w) => w.status === "in_progress")) {
        throw new Error("A workout is already in progress")
      }
      return api.workouts.create({ sourceBlueprintId })
    },
    onSuccess: (workout) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.blueprints.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all })
      router.navigate({ to: "/workout/$id/live", params: { id: workout.id } })
    },
  })

  return {
    data: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    create,
    update,
    remove,
    startWorkout,
  }
}
