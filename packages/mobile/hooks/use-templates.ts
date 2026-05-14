import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getServices } from "../lib/services";
import { useUserId } from "../lib/user-context";
import { queryKeys } from "../lib/query-keys";
import { optimistic } from "../lib/optimistic";
import type { CreateTemplateDto } from "@skwotty/core";

export function useTemplates() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  const services = getServices();

  const query = useQuery({
    queryKey: queryKeys.templates.all,
    queryFn: () => services.templates.list(userId),
  });

  const create = useMutation({
    mutationFn: (input: CreateTemplateDto) =>
      services.templates.create(userId, input),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.templates.all });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => services.templates.delete(userId, id),
    ...optimistic(queryClient, queryKeys.templates.all, (old: any[], vars: string) =>
      old.filter((t) => t.id !== vars)
    ),
  });

  const startWorkout = useMutation({
    mutationFn: (templateId: string) =>
      services.workouts.create(userId, {
        sourceBlueprintId: templateId,
        status: "in_progress",
      }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.templates.all });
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
