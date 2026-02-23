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
    mutationFn: (sourceWorkoutId: string) =>
      api.workouts.create({ sourceWorkoutId }),
    onSuccess: (workout) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.templates.all });
      router.navigate({ to: `/workout/${workout.id}/live` });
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
