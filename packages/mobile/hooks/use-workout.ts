import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getServices } from "../lib/services";
import { useUserId } from "../lib/user-context";
import { queryKeys } from "../lib/query-keys";
import { optimistic } from "../lib/optimistic";
import type { UpdateSetDto, UpdateWorkoutExerciseDto } from "@skwotty/core";

interface UseWorkoutOptions {
  onComplete?: () => void;
  onError?: (action: string, err: Error) => void;
}

export function useWorkout(id: string, options?: UseWorkoutOptions) {
  const userId = useUserId();
  const queryClient = useQueryClient();
  const services = getServices();
  const key = queryKeys.workouts.detail(id);

  // ── Main query ──

  const query = useQuery({
    queryKey: key,
    queryFn: () => services.workouts.getById(userId, id),
  });

  // ── Mutations ──

  const updateSet = useMutation({
    mutationFn: ({
      exerciseId,
      setId,
      data,
    }: {
      exerciseId: string;
      setId: string;
      data: UpdateSetDto;
    }) => services.workouts.updateSet(userId, id, exerciseId, setId, data),
    ...optimistic(queryClient, key, (old: any, vars) => ({
      ...old,
      exercises: old.exercises.map((ex: any) =>
        ex.id === vars.exerciseId
          ? {
              ...ex,
              sets: ex.sets.map((s: any) =>
                s.id === vars.setId ? { ...s, ...vars.data } : s
              ),
            }
          : ex
      ),
    })),
  });

  const addSet = useMutation({
    mutationFn: ({ exerciseId }: { exerciseId: string }) => {
      const workout = queryClient.getQueryData<any>(key);
      const exercise = workout?.exercises?.find(
        (ex: any) => ex.id === exerciseId
      );
      const maxSetNumber = exercise?.sets?.length
        ? Math.max(...exercise.sets.map((s: any) => s.setNumber))
        : 0;

      return services.workouts.addSet(userId, id, exerciseId, {
        setNumber: maxSetNumber + 1,
        setType: "working",
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  const deleteSet = useMutation({
    mutationFn: ({
      exerciseId,
      setId,
    }: {
      exerciseId: string;
      setId: string;
    }) => services.workouts.deleteSet(userId, id, exerciseId, setId),
    ...optimistic(queryClient, key, (old: any, vars) => ({
      ...old,
      exercises: old.exercises.map((ex: any) =>
        ex.id === vars.exerciseId
          ? {
              ...ex,
              sets: ex.sets.filter((s: any) => s.id !== vars.setId),
            }
          : ex
      ),
    })),
  });

  const addExercise = useMutation({
    mutationFn: ({ exerciseId }: { exerciseId: string }) =>
      services.workouts.addExercise(userId, id, { exerciseId }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  const removeExercise = useMutation({
    mutationFn: (exerciseId: string) =>
      services.workouts.deleteExercise(userId, id, exerciseId),
    ...optimistic(queryClient, key, (old: any, vars: string) => ({
      ...old,
      exercises: old.exercises.filter((ex: any) => ex.id !== vars),
    })),
  });

  const reorderExercises = useMutation({
    mutationFn: (exerciseIds: string[]) =>
      services.workouts.reorderExercises(userId, id, { exerciseIds }),
    ...optimistic(queryClient, key, (old: any, vars: string[]) => ({
      ...old,
      exercises: vars
        .map((eid) => old.exercises.find((ex: any) => ex.id === eid))
        .filter(Boolean)
        .map((ex: any, i: number) => ({ ...ex, order: i })),
    })),
  });

  const updateExerciseSettings = useMutation({
    mutationFn: ({
      exerciseId,
      data,
    }: {
      exerciseId: string;
      data: UpdateWorkoutExerciseDto;
    }) => services.workouts.updateExercise(userId, id, exerciseId, data),
    ...optimistic(queryClient, key, (old: any, vars) => ({
      ...old,
      exercises: old.exercises.map((ex: any) =>
        ex.id === vars.exerciseId ? { ...ex, ...vars.data } : ex
      ),
    })),
  });

  const complete = useMutation({
    mutationFn: () =>
      services.workouts.update(userId, id, { status: "completed" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      options?.onComplete?.();
    },
    onError: (err) => options?.onError?.("complete", err as Error),
  });

  const cancel = useMutation({
    mutationFn: () => services.workouts.delete(userId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all });
    },
    onError: (err) => options?.onError?.("cancel", err as Error),
  });

  return {
    data: query.data,
    isLoading: query.isLoading,
    error: query.error,
    updateSet,
    addSet,
    deleteSet,
    addExercise,
    removeExercise,
    reorderExercises,
    updateExerciseSettings,
    complete,
    cancel,
  };
}
