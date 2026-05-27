import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "../keys";
import { api } from "../client";
import { optimistic } from "./optimistic";
import { v4 as uuid } from "uuid";
import type { WorkoutData, UpdateSetInput, UpdateExerciseSettingsInput } from "../types";

type UseWorkoutOptions = {
  onComplete?: (data: WorkoutData) => void;
  onStart?: (data: WorkoutData) => void;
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
      weight,
      reps,
      rpe,
      setType,
    }: {
      exerciseId: string;
      isBodyweight: boolean;
      setCount: number;
      weight?: number | null;
      reps?: number | null;
      rpe?: number | null;
      setType?: string;
    }) =>
      api.workouts.addSet(id, exerciseId, {
        setNumber: setCount + 1,
        setType: setType ?? "working",
        isBodyweight,
        weight,
        reps,
        rpe,
      }),
    ...optimistic<
      WorkoutData,
      {
        exerciseId: string;
        isBodyweight: boolean;
        setCount: number;
        weight?: number | null;
        reps?: number | null;
        rpe?: number | null;
        setType?: string;
      }
    >(queryClient, key, (old, vars) => ({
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
                  setType: vars.setType ?? "working",
                  weight: vars.weight ?? null,
                  reps: vars.reps ?? null,
                  rpe: vars.rpe ?? null,
                  rir: null,
                  prescribedPct1rm: null,
                  durationSec: null,
                  completed: false,
                  isBodyweight: vars.isBodyweight,
                  skipped: false,
                },
              ],
            }
          : ex,
      ),
    })),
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
      isWarmup,
    }: {
      exerciseId: string;
      isWarmup?: boolean;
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
        isWarmup,
      }),
    ...optimistic<
      WorkoutData,
      {
        exerciseId: string;
        isWarmup?: boolean;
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
          isWarmup: vars.isWarmup ?? false,
          restSeconds: null,
          weightUnit: "lbs",
          isBodyweight: vars.exerciseInfo.isBodyweight ?? false,
          trackDuration: false,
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
              prescribedPct1rm: null,
              durationSec: null,
              completed: false,
              isBodyweight: vars.exerciseInfo.isBodyweight ?? false,
              skipped: false,
            },
          ],
        },
      ],
    })),
    onError: (err) => options?.onError?.("add exercise", err),
  });

  const updateExerciseSettings = useMutation({
    mutationFn: ({
      exerciseEntryId,
      data,
    }: {
      exerciseEntryId: string;
      data: UpdateExerciseSettingsInput;
    }) => api.workouts.updateExerciseSettings(id, exerciseEntryId, data),
    ...optimistic<
      WorkoutData,
      { exerciseEntryId: string; data: UpdateExerciseSettingsInput }
    >(queryClient, key, (old, vars) => ({
      ...old,
      exercises: old.exercises.map((ex) =>
        ex.id === vars.exerciseEntryId
          ? {
              ...ex,
              ...(vars.data.restSeconds !== undefined && {
                restSeconds: vars.data.restSeconds,
              }),
              ...(vars.data.weightUnit !== undefined && {
                weightUnit: vars.data.weightUnit,
              }),
              ...(vars.data.notes !== undefined && {
                notes: vars.data.notes,
              }),
              ...(vars.data.isBodyweight !== undefined && {
                isBodyweight: vars.data.isBodyweight,
              }),
              ...(vars.data.trackDuration !== undefined && {
                trackDuration: vars.data.trackDuration,
              }),
            }
          : ex,
      ),
    })),
    onError: (err) => options?.onError?.("update exercise settings", err),
  });

  const reorderExercises = useMutation({
    mutationFn: (exerciseIds: string[]) =>
      api.workouts.reorderExercises(id, exerciseIds),
    ...optimistic<WorkoutData, string[]>(queryClient, key, (old, ids) => ({
      ...old,
      exercises: ids
        .map((eid, index) => {
          const ex = old.exercises.find((e) => e.id === eid);
          return ex ? { ...ex, order: index } : undefined;
        })
        .filter(Boolean) as WorkoutData["exercises"],
    })),
    onError: (err) => options?.onError?.("reorder exercises", err),
  });

  const reorderSets = useMutation({
    mutationFn: ({
      exerciseId,
      setIds,
    }: {
      exerciseId: string;
      setIds: string[];
    }) => api.workouts.reorderSets(id, exerciseId, setIds),
    ...optimistic<WorkoutData, { exerciseId: string; setIds: string[] }>(
      queryClient,
      key,
      (old, vars) => ({
        ...old,
        exercises: old.exercises.map((ex) =>
          ex.id === vars.exerciseId
            ? {
                ...ex,
                sets: vars.setIds
                  .map((setId, index) => {
                    const s = ex.sets.find((s) => s.id === setId);
                    return s ? { ...s, setNumber: index + 1 } : undefined;
                  })
                  .filter(Boolean) as typeof ex.sets,
              }
            : ex,
        ),
      }),
    ),
    onError: (err) => options?.onError?.("reorder sets", err),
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

  const start = useMutation({
    mutationFn: () => api.workouts.update(id, { status: "in_progress" }),
    onSuccess: (data) => {
      queryClient.setQueryData(key, data);
      queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all });
      options?.onStart?.(data);
    },
    onError: (err) => options?.onError?.("start workout", err),
  });

  const complete = useMutation({
    mutationFn: () => api.workouts.update(id, { status: "completed" }),
    onSuccess: (data) => {
      queryClient.setQueryData(key, data);
      queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all });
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
    reorderExercises,
    reorderSets,
    updateExerciseSettings,
    start,
    complete,
    cancel,
    remove,
  };
}
