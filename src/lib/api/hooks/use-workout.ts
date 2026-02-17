import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "../keys";
import { api } from "../client";
import { optimistic } from "./optimistic";
import { v4 as uuid } from "uuid";
import type { WorkoutData, UpdateSetInput } from "../types";

type UseWorkoutOptions = {
  onComplete?: (data: WorkoutData) => void;
  onCancel?: () => void;
  onDelete?: () => void;
  onError?: (action: string, err: Error) => void;
};

export function useWorkout(id: string, options?: UseWorkoutOptions) {
  const queryClient = useQueryClient();
  const key = queryKeys.workouts.detail(id);

  const query = useQuery<WorkoutData>({
    queryKey: key,
    queryFn: () => api.workouts.getById(id),
    refetchInterval: 30000,
  });

  const updateSet = useMutation({
    mutationFn: ({
      exerciseId,
      setId,
      data,
    }: {
      exerciseId: string;
      setId: string;
      data: UpdateSetInput;
    }) => api.workouts.updateSet(id, exerciseId, setId, data),
    ...optimistic<WorkoutData, { exerciseId: string; setId: string; data: UpdateSetInput }>(
      queryClient,
      key,
      (old, vars) => ({
        ...old,
        exercises: old.exercises.map((ex) =>
          ex.id === vars.exerciseId
            ? {
                ...ex,
                sets: ex.sets.map((s) =>
                  s.id === vars.setId ? { ...s, ...vars.data } : s,
                ),
              }
            : ex,
        ),
      }),
    ),
    onError: (err) => options?.onError?.("update set", err),
  });

  const addSet = useMutation({
    mutationFn: ({
      exerciseId,
      isBodyweight,
      setCount,
    }: {
      exerciseId: string;
      isBodyweight: boolean;
      setCount: number;
    }) =>
      api.workouts.addSet(id, exerciseId, {
        setNumber: setCount + 1,
        setType: "working",
        isBodyweight,
      }),
    ...optimistic<WorkoutData, { exerciseId: string; isBodyweight: boolean; setCount: number }>(
      queryClient,
      key,
      (old, vars) => ({
        ...old,
        exercises: old.exercises.map((ex) =>
          ex.id === vars.exerciseId
            ? {
                ...ex,
                sets: [
                  ...ex.sets,
                  {
                    id: `temp-${uuid()}`,
                    setNumber: vars.setCount + 1,
                    setType: "working",
                    weight: null,
                    reps: null,
                    rpe: null,
                    rir: null,
                    completed: false,
                    isBodyweight: vars.isBodyweight,
                  },
                ],
              }
            : ex,
        ),
      }),
    ),
    onError: (err) => options?.onError?.("add set", err),
  });

  const deleteSet = useMutation({
    mutationFn: ({
      exerciseId,
      setId,
    }: {
      exerciseId: string;
      setId: string;
    }) => api.workouts.deleteSet(id, exerciseId, setId),
    ...optimistic<WorkoutData, { exerciseId: string; setId: string }>(
      queryClient,
      key,
      (old, vars) => ({
        ...old,
        exercises: old.exercises.map((ex) =>
          ex.id === vars.exerciseId
            ? { ...ex, sets: ex.sets.filter((s) => s.id !== vars.setId) }
            : ex,
        ),
      }),
    ),
    onError: (err) => options?.onError?.("delete set", err),
  });

  const addExercise = useMutation({
    mutationFn: ({
      exerciseId,
    }: {
      exerciseId: string;
      exerciseInfo: {
        id: string;
        name: string;
        equipment: string;
        isBodyweight?: boolean;
      };
    }) =>
      api.workouts.addExercise(id, {
        exerciseId,
        order: query.data?.exercises.length ?? 0,
      }),
    ...optimistic<
      WorkoutData,
      {
        exerciseId: string;
        exerciseInfo: {
          id: string;
          name: string;
          equipment: string;
          isBodyweight?: boolean;
        };
      }
    >(queryClient, key, (old, vars) => ({
      ...old,
      exercises: [
        ...old.exercises,
        {
          id: `temp-${uuid()}`,
          order: old.exercises.length,
          supersetGroup: null,
          notes: "",
          exercise: {
            id: vars.exerciseInfo.id,
            name: vars.exerciseInfo.name,
            equipment: vars.exerciseInfo.equipment,
            isBodyweight: vars.exerciseInfo.isBodyweight ?? false,
          },
          sets: [
            {
              id: `temp-set-${uuid()}`,
              setNumber: 1,
              setType: "working",
              weight: null,
              reps: null,
              rpe: null,
              rir: null,
              completed: false,
              isBodyweight: vars.exerciseInfo.isBodyweight ?? false,
            },
          ],
        },
      ],
    })),
    onError: (err) => options?.onError?.("add exercise", err),
  });

  const removeExercise = useMutation({
    mutationFn: (exerciseEntryId: string) =>
      api.workouts.removeExercise(id, exerciseEntryId),
    ...optimistic<WorkoutData, string>(queryClient, key, (old, entryId) => ({
      ...old,
      exercises: old.exercises.filter((ex) => ex.id !== entryId),
    })),
    onError: (err) => options?.onError?.("remove exercise", err),
  });

  const complete = useMutation({
    mutationFn: () => api.workouts.update(id, { status: "completed" }),
    onSuccess: (data) => {
      queryClient.setQueryData(key, data);
      options?.onComplete?.(data);
    },
    onError: (err) => options?.onError?.("complete workout", err),
  });

  const cancel = useMutation({
    mutationFn: () => api.workouts.remove(id),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: key });
      queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all });
      options?.onCancel?.();
    },
    onError: (err) => options?.onError?.("cancel workout", err),
  });

  const remove = useMutation({
    mutationFn: () => api.workouts.remove(id),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: key });
      queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all });
      options?.onDelete?.();
    },
    onError: (err) => options?.onError?.("delete workout", err),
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
    complete,
    cancel,
    remove,
  };
}
