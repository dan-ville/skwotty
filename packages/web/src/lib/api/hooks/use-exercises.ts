import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { queryKeys } from "../keys";
import { api } from "../client";
import type { Exercise, CreateExerciseInput } from "../types";

type UseExercisesOptions = {
  search?: string;
  category?: string;
  muscle?: string;
  enabled?: boolean;
};

export function useExercises(options?: UseExercisesOptions) {
  const queryClient = useQueryClient();
  const filters = {
    search: options?.search,
    category: options?.category,
    muscle: options?.muscle,
  };

  const key = queryKeys.exercises.filtered(filters);

  const query = useQuery<Exercise[]>({
    queryKey: key,
    queryFn: () => api.exercises.list(filters),
    enabled: options?.enabled,
    placeholderData: keepPreviousData,
  });

  const create = useMutation({
    mutationFn: (input: CreateExerciseInput) => api.exercises.create(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.exercises.all });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.exercises.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.exercises.all });
    },
  });

  return {
    data: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    create,
    remove,
  };
}
