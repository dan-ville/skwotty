import { useQuery, useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { queryKeys } from "../keys";
import { api } from "../client";
import type { WorkoutListItem, CreateWorkoutInput } from "../types";

export function useWorkouts() {
  const router = useRouter();

  const query = useQuery<WorkoutListItem[]>({
    queryKey: queryKeys.workouts.all,
    queryFn: () => api.workouts.list(),
  });

  const create = useMutation({
    mutationFn: (input: CreateWorkoutInput) => api.workouts.create(input),
    onSuccess: (workout) => {
      router.push(`/workout/${workout.id}/live`);
    },
  });

  const plan = useMutation({
    mutationFn: (input: CreateWorkoutInput) =>
      api.workouts.create({ ...input, status: "planned" }),
    onSuccess: (workout) => {
      router.push(`/workout/${workout.id}/edit`);
    },
  });

  return {
    data: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    create,
    plan,
  };
}
