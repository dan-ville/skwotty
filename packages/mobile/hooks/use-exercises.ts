import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getServices } from "../lib/services";
import { useUserId } from "../lib/user-context";
import { queryKeys } from "../lib/query-keys";
import { optimistic } from "../lib/optimistic";
import type { CreateExerciseDto } from "@skwotty/core";

interface UseExercisesOptions {
  search?: string;
  category?: string;
  muscle?: string;
}

export function useExercises(options: UseExercisesOptions = {}) {
  const userId = useUserId();
  const queryClient = useQueryClient();
  const key = queryKeys.exercises.filtered(options);
  const services = getServices();

  const query = useQuery({
    queryKey: key,
    queryFn: () =>
      services.exercises.list(userId, {
        search: options.search,
        category: options.category,
        muscle: options.muscle,
      }),
  });

  const create = useMutation({
    mutationFn: (input: CreateExerciseDto) =>
      services.exercises.create(userId, input),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.exercises.all });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => services.exercises.delete(userId, id),
    ...optimistic(queryClient, key, (old: any[], vars: string) =>
      old.filter((e) => e.id !== vars)
    ),
  });

  return {
    data: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    create,
    remove,
  };
}
