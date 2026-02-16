import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { queryKeys } from "../keys";
import { api } from "../client";
import type { Template, CreateTemplateInput } from "../types";

export function useTemplates() {
  const queryClient = useQueryClient();
  const router = useRouter();

  const query = useQuery<Template[]>({
    queryKey: queryKeys.templates.all,
    queryFn: () => api.templates.list(),
  });

  const create = useMutation({
    mutationFn: (input: CreateTemplateInput) => api.templates.create(input),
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
    mutationFn: (templateId: string) =>
      api.workouts.create({ templateId }),
    onSuccess: (workout) => {
      router.push(`/workout/${workout.id}/live`);
    },
  });

  return {
    data: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    create,
    remove,
    startWorkout,
  };
}
