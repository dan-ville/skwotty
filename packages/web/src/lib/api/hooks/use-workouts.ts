import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { queryKeys } from "../keys";
import { api } from "../client";
import type { WorkoutListItem, CreateWorkoutInput } from "../types";

export function useWorkouts() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const query = useQuery<WorkoutListItem[]>({
    queryKey: queryKeys.workouts.all,
    queryFn: () => api.workouts.list(),
  });

  const create = useMutation({
    mutationFn: (input: CreateWorkoutInput) => api.workouts.create(input),
    onSuccess: (workout) => {
      router.navigate({ to: `/workout/${workout.id}/live` });
    },
  });

  const plan = useMutation({
    mutationFn: (input: CreateWorkoutInput) =>
      api.workouts.create({ ...input, status: "planned" }),
    onSuccess: (workout) => {
      router.navigate({ to: `/workout/${workout.id}/edit` });
    },
  });

  const start = useMutation({
    mutationFn: (id: string) =>
      api.workouts.update(id, { status: "in_progress" }),
    onSuccess: (workout) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all });
      router.navigate({ to: `/workout/${workout.id}/live` });
    },
  });

  const log = useMutation({
    mutationFn: (input: CreateWorkoutInput) =>
      api.workouts.create({ ...input, status: "planned" }),
    onSuccess: (workout) => {
      router.navigate({ to: `/workout/${workout.id}/log` });
    },
  });

  return {
    data: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    create,
    plan,
    start,
    log,
  };
}
