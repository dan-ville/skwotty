import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { queryKeys } from "../keys";
import { api } from "../client";
import type { WorkoutListItem, CreateWorkoutInput, UpdateWorkoutInput } from "../types";

export function useTemplates() {
  const queryClient = useQueryClient();
  const router = useRouter();

  const query = useQuery<WorkoutListItem[]>({
    queryKey: queryKeys.templates.all,
    queryFn: () => api.templates.list(),
  });

  const create = useMutation({
    mutationFn: (input: CreateWorkoutInput) => api.templates.create(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.templates.all });
    },
  });

  const update = useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateWorkoutInput }) =>
      api.templates.update(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.templates.all });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.templates.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.templates.all });
    },
  });

  const startWorkout = useMutation({
    mutationFn: (sourceWorkoutId: string) => {
      const cached = queryClient.getQueryData<WorkoutListItem[]>(queryKeys.workouts.all);
      if (cached?.some((w) => w.status === "in_progress")) {
        throw new Error("A workout is already in progress");
      }
      return api.workouts.create({ sourceWorkoutId });
    },
    onSuccess: (workout) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.templates.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all });
      router.navigate({ to: "/workout/$id/live", params: { id: workout.id } });
    },
  });

  return {
    data: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    create,
    update,
    remove,
    startWorkout,
  };
}
