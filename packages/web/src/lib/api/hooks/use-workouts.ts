import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { queryKeys } from "../keys";
import { api } from "../client";
import { isAuthenticated } from "../../services";
import type { WorkoutListItem, CreateWorkoutInput } from "../types";

export function useWorkouts() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const query = useQuery<WorkoutListItem[]>({
    queryKey: queryKeys.workouts.all,
    queryFn: () => api.workouts.list(),
    enabled: isAuthenticated(),
  });

  function hasActiveWorkout(): boolean {
    const cached = queryClient.getQueryData<WorkoutListItem[]>(queryKeys.workouts.all);
    return !!cached?.some((w) => w.status === "in_progress");
  }

  const create = useMutation({
    mutationFn: (input: CreateWorkoutInput) => {
      if (hasActiveWorkout()) throw new Error("A workout is already in progress");
      return api.workouts.create(input);
    },
    onSuccess: (workout) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all });
      router.navigate({ to: "/workout/$id/live", params: { id: workout.id } });
    },
  });

  const plan = useMutation({
    mutationFn: (input: CreateWorkoutInput) =>
      api.workouts.create({ ...input, status: "planned" }),
    onSuccess: (workout) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all });
      router.navigate({ to: "/workout/$id/edit", params: { id: workout.id } });
    },
  });

  const start = useMutation({
    mutationFn: (id: string) => {
      if (hasActiveWorkout()) throw new Error("A workout is already in progress");
      return api.workouts.update(id, { status: "in_progress" });
    },
    onSuccess: (workout) => {
      queryClient.setQueryData(queryKeys.workouts.detail(workout.id), workout);
      queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all });
      router.navigate({ to: "/workout/$id/live", params: { id: workout.id } });
    },
  });

  const log = useMutation({
    mutationFn: (input: CreateWorkoutInput) =>
      api.workouts.create({ ...input, status: "planned" }),
    onSuccess: (workout) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all });
      router.navigate({ to: "/workout/$id/log", params: { id: workout.id } });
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
