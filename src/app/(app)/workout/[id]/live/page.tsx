"use client";

import { use, useState, useCallback, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Timer,
  Check,
  Plus,
  Trash2,
  GripVertical,
  Copy,
  Search,
  X,
  ChevronDown,
  ChevronUp,
  Trophy,
  Pause,
  Link2,
} from "lucide-react";
import { cn, formatDuration, getRpeColor } from "@/lib/utils";
import { useTimer, useRestTimer } from "@/lib/hooks";
import { v4 as uuid } from "uuid";
import { CreateExerciseModal } from "@/components/exercises/create-exercise-modal";
import { useToast } from "@/components/ui/toast";

type SetData = {
  id: string;
  setNumber: number;
  setType: string;
  weight: number | null;
  reps: number | null;
  rpe: number | null;
  rir: number | null;
  completed: boolean;
  isBodyweight: boolean;
};

type WorkoutExerciseData = {
  id: string;
  order: number;
  supersetGroup: number | null;
  notes: string;
  exercise: {
    id: string;
    name: string;
    equipment: string;
    isBodyweight: boolean;
  };
  sets: SetData[];
};

type WorkoutData = {
  id: string;
  name: string;
  status: string;
  startedAt: string;
  exercises: WorkoutExerciseData[];
};

function SetRow({
  set,
  exerciseId,
  workoutId,
  previousSet,
  onComplete,
  onDelete,
  isBodyweight,
}: {
  set: SetData;
  exerciseId: string;
  workoutId: string;
  previousSet?: { weight: number | null; reps: number | null };
  onComplete: () => void;
  onDelete: () => void;
  isBodyweight: boolean;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [weight, setWeight] = useState(set.weight ?? previousSet?.weight ?? 0);
  const [reps, setReps] = useState(set.reps ?? previousSet?.reps ?? 0);
  const [rpe, setRpe] = useState<number | null>(set.rpe);
  const [showRpe, setShowRpe] = useState(false);

  const updateSet = useMutation({
    mutationFn: async (data: Partial<SetData>) => {
      const res = await fetch(
        `/api/workouts/${workoutId}/exercises/${exerciseId}/sets/${set.id}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      );
      if (!res.ok) throw new Error("Failed to update set");
      return res.json();
    },
    onMutate: async (data) => {
      await queryClient.cancelQueries({ queryKey: ["workout", workoutId] });
      const previous = queryClient.getQueryData<WorkoutData>(["workout", workoutId]);
      queryClient.setQueryData<WorkoutData>(["workout", workoutId], (old) => {
        if (!old) return old;
        return {
          ...old,
          exercises: old.exercises.map((ex) =>
            ex.id === exerciseId
              ? {
                  ...ex,
                  sets: ex.sets.map((s) =>
                    s.id === set.id ? { ...s, ...data } : s
                  ),
                }
              : ex
          ),
        };
      });
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["workout", workoutId], context.previous);
      }
      toast("Failed to update set", "error");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["workout", workoutId] });
    },
  });

  function completeSet() {
    updateSet.mutate({
      weight: isBodyweight ? 0 : weight,
      reps,
      rpe,
      completed: !set.completed,
    });
    if (!set.completed) onComplete();
  }

  const typeColors: Record<string, string> = {
    warmup: "text-yellow-500",
    working: "text-blue-500",
    drop: "text-purple-500",
    amrap: "text-orange-500",
    failure: "text-red-500",
  };

  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-lg p-2 transition-colors",
        set.completed && "bg-success/5"
      )}
    >
      <span
        className={cn(
          "w-8 text-center text-xs font-bold",
          typeColors[set.setType] || "text-muted-foreground"
        )}
      >
        {set.setType === "warmup"
          ? "W"
          : set.setType === "drop"
            ? "D"
            : set.setType === "amrap"
              ? "A"
              : set.setNumber}
      </span>

      {previousSet && (
        <span className="hidden w-20 text-center text-xs text-muted-foreground sm:block">
          {previousSet.weight}×{previousSet.reps}
        </span>
      )}

      {!isBodyweight && (
        <input
          type="number"
          value={weight || ""}
          onChange={(e) => setWeight(parseFloat(e.target.value) || 0)}
          onBlur={() => {
            if (weight !== set.weight) updateSet.mutate({ weight });
          }}
          className={cn(
            "h-11 w-20 rounded-lg border bg-secondary px-2 text-center font-mono text-lg outline-none focus:border-primary",
            set.completed ? "border-success/30" : "border-border"
          )}
          placeholder="lbs"
        />
      )}

      <span className="text-muted-foreground">×</span>

      <input
        type="number"
        value={reps || ""}
        onChange={(e) => setReps(parseInt(e.target.value) || 0)}
        onBlur={() => {
          if (reps !== set.reps) updateSet.mutate({ reps });
        }}
        className={cn(
          "h-11 w-16 rounded-lg border bg-secondary px-2 text-center font-mono text-lg outline-none focus:border-primary",
          set.completed ? "border-success/30" : "border-border"
        )}
        placeholder="reps"
      />

      <button
        onClick={() => setShowRpe(!showRpe)}
        className={cn(
          "h-11 w-14 rounded-lg border text-center text-sm font-medium transition-colors",
          rpe ? `${getRpeColor(rpe)} border-current/20` : "border-border text-muted-foreground",
          "hover:bg-secondary"
        )}
      >
        {rpe ? `@${rpe}` : "RPE"}
      </button>

      <button
        onClick={completeSet}
        className={cn(
          "flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg border transition-all",
          set.completed
            ? "border-success bg-success text-white"
            : "border-border text-muted-foreground hover:border-success hover:text-success"
        )}
      >
        <Check className="h-5 w-5" />
      </button>

      <button
        onClick={onDelete}
        className="flex h-11 w-8 flex-shrink-0 items-center justify-center rounded-lg text-muted-foreground/50 transition-colors hover:text-destructive"
        title="Delete set"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>

      {/* RPE Picker */}
      {showRpe && (
        <div className="absolute right-4 z-10 mt-24 rounded-xl border border-border bg-card p-2 shadow-xl">
          <div className="grid grid-cols-5 gap-1">
            {[6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((v) => (
              <button
                key={v}
                onClick={() => {
                  setRpe(v);
                  setShowRpe(false);
                  updateSet.mutate({ rpe: v });
                }}
                className={cn(
                  "rounded-lg px-2 py-1.5 text-sm font-medium",
                  rpe === v
                    ? "bg-primary text-white"
                    : `hover:bg-secondary ${getRpeColor(v)}`
                )}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ExerciseCard({
  exercise,
  workoutId,
  onAddSet,
  onRemove,
  onStartRest,
}: {
  exercise: WorkoutExerciseData;
  workoutId: string;
  onAddSet: () => void;
  onRemove: () => void;
  onStartRest: () => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const addSetMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(
        `/api/workouts/${workoutId}/exercises/${exercise.id}/sets`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            setNumber: exercise.sets.length + 1,
            setType: "working",
            isBodyweight: exercise.exercise.isBodyweight,
          }),
        }
      );
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ["workout", workoutId] });
      const previous = queryClient.getQueryData<WorkoutData>(["workout", workoutId]);
      const tempId = `temp-${uuid()}`;
      queryClient.setQueryData<WorkoutData>(["workout", workoutId], (old) => {
        if (!old) return old;
        return {
          ...old,
          exercises: old.exercises.map((ex) =>
            ex.id === exercise.id
              ? {
                  ...ex,
                  sets: [
                    ...ex.sets,
                    {
                      id: tempId,
                      setNumber: ex.sets.length + 1,
                      setType: "working",
                      weight: null,
                      reps: null,
                      rpe: null,
                      rir: null,
                      completed: false,
                      isBodyweight: ex.exercise.isBodyweight,
                    },
                  ],
                }
              : ex
          ),
        };
      });
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["workout", workoutId], context.previous);
      }
      toast("Failed to add set", "error");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["workout", workoutId] });
    },
  });

  const deleteSetMutation = useMutation({
    mutationFn: async (setId: string) => {
      const res = await fetch(
        `/api/workouts/${workoutId}/exercises/${exercise.id}/sets/${setId}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error("Failed");
    },
    onMutate: async (setId) => {
      await queryClient.cancelQueries({ queryKey: ["workout", workoutId] });
      const previous = queryClient.getQueryData<WorkoutData>(["workout", workoutId]);
      queryClient.setQueryData<WorkoutData>(["workout", workoutId], (old) => {
        if (!old) return old;
        return {
          ...old,
          exercises: old.exercises.map((ex) =>
            ex.id === exercise.id
              ? {
                  ...ex,
                  sets: ex.sets.filter((s) => s.id !== setId),
                }
              : ex
          ),
        };
      });
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["workout", workoutId], context.previous);
      }
      toast("Failed to delete set", "error");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["workout", workoutId] });
    },
  });

  const completedCount = exercise.sets.filter((s) => s.completed).length;

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="flex w-full items-center gap-3 p-4"
      >
        <div className="flex-1 text-left">
          <h3 className="font-semibold">{exercise.exercise.name}</h3>
          <p className="text-xs text-muted-foreground capitalize">
            {exercise.exercise.equipment}
          </p>
        </div>
        <span className="text-sm font-medium text-muted-foreground">
          {completedCount}/{exercise.sets.length}
        </span>
        {collapsed ? (
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        ) : (
          <ChevronUp className="h-4 w-4 text-muted-foreground" />
        )}
      </button>

      {!collapsed && (
        <div className="border-t border-border px-2 pb-3">
          {/* Header */}
          <div className="flex items-center gap-2 px-2 py-2 text-xs font-medium text-muted-foreground">
            <span className="w-8 text-center">Set</span>
            <span className="hidden w-20 text-center sm:block">Previous</span>
            {!exercise.exercise.isBodyweight && (
              <span className="w-20 text-center">Weight</span>
            )}
            <span className="mx-2" />
            <span className="w-16 text-center">Reps</span>
            <span className="w-14 text-center">RPE</span>
            <span className="w-11" />
            <span className="w-8" />
          </div>

          {/* Sets */}
          <div className="relative space-y-1">
            {exercise.sets.map((set) => (
              <SetRow
                key={set.id}
                set={set}
                exerciseId={exercise.id}
                workoutId={workoutId}
                isBodyweight={exercise.exercise.isBodyweight}
                onComplete={onStartRest}
                onDelete={() => deleteSetMutation.mutate(set.id)}
              />
            ))}
          </div>

          {/* Actions */}
          <div className="mt-2 flex gap-2 px-2">
            <button
              onClick={() => addSetMutation.mutate()}
              className="flex h-10 flex-1 items-center justify-center gap-1 rounded-lg border border-dashed border-border text-sm font-medium text-muted-foreground hover:border-primary hover:text-primary"
            >
              <Plus className="h-4 w-4" />
              Add Set
            </button>
            <button
              onClick={onRemove}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-destructive hover:bg-destructive/10"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function LiveWorkoutPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [showExercisePicker, setShowExercisePicker] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showComplete, setShowComplete] = useState(false);
  const [showCreateExercise, setShowCreateExercise] = useState(false);

  const { data: workout, isLoading } = useQuery<WorkoutData>({
    queryKey: ["workout", id],
    queryFn: async () => {
      const res = await fetch(`/api/workouts/${id}`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 30000, // Auto-refresh every 30s
  });

  const isActive = workout?.status === "in_progress";
  const startTime = workout ? new Date(workout.startedAt).getTime() : 0;
  const elapsed = isActive
    ? Math.floor((Date.now() - startTime) / 1000)
    : 0;
  const { seconds: timerSeconds } = useTimer(isActive, elapsed);
  const { restSeconds, isResting, startRest, skipRest } = useRestTimer(90);

  const { data: availableExercises = [] } = useQuery({
    queryKey: ["exercises", searchQuery],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (searchQuery) params.set("search", searchQuery);
      const res = await fetch(`/api/exercises?${params}`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: showExercisePicker,
  });

  const addExerciseMutation = useMutation({
    mutationFn: async ({
      exerciseId,
    }: {
      exerciseId: string;
      exerciseInfo: { id: string; name: string; equipment: string; isBodyweight?: boolean };
    }) => {
      const res = await fetch(`/api/workouts/${id}/exercises`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exerciseId,
          order: (workout?.exercises.length ?? 0),
        }),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onMutate: async ({ exerciseInfo }) => {
      await queryClient.cancelQueries({ queryKey: ["workout", id] });
      const previous = queryClient.getQueryData<WorkoutData>(["workout", id]);
      const tempId = `temp-${uuid()}`;
      queryClient.setQueryData<WorkoutData>(["workout", id], (old) => {
        if (!old) return old;
        return {
          ...old,
          exercises: [
            ...old.exercises,
            {
              id: tempId,
              order: old.exercises.length,
              supersetGroup: null,
              notes: "",
              exercise: {
                id: exerciseInfo.id,
                name: exerciseInfo.name,
                equipment: exerciseInfo.equipment,
                isBodyweight: exerciseInfo.isBodyweight ?? false,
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
                  isBodyweight: exerciseInfo.isBodyweight ?? false,
                },
              ],
            },
          ],
        };
      });
      setShowExercisePicker(false);
      setSearchQuery("");
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["workout", id], context.previous);
      }
      toast("Failed to add exercise", "error");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["workout", id] });
    },
  });

  const removeExerciseMutation = useMutation({
    mutationFn: async (exerciseEntryId: string) => {
      const res = await fetch(
        `/api/workouts/${id}/exercises/${exerciseEntryId}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error("Failed");
    },
    onMutate: async (exerciseEntryId) => {
      await queryClient.cancelQueries({ queryKey: ["workout", id] });
      const previous = queryClient.getQueryData<WorkoutData>(["workout", id]);
      queryClient.setQueryData<WorkoutData>(["workout", id], (old) => {
        if (!old) return old;
        return {
          ...old,
          exercises: old.exercises.filter((ex) => ex.id !== exerciseEntryId),
        };
      });
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["workout", id], context.previous);
      }
      toast("Failed to remove exercise", "error");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["workout", id] });
    },
  });

  const completeWorkout = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/workouts/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "completed" }),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.setQueryData(["workout", id], data);
      router.push(`/workout/${id}`);
    },
    onError: () => {
      toast("Failed to complete workout", "error");
    },
  });

  if (isLoading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!workout) return null;

  return (
    <div className="mx-auto max-w-3xl p-4 pb-32 md:p-6">
      {/* Workout Timer Header */}
      <div className="mb-4 rounded-xl bg-card border border-border p-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold">{workout.name}</h1>
            <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
              <Timer className="h-4 w-4" />
              <span className="font-mono text-lg font-bold text-foreground">
                {formatDuration(timerSeconds)}
              </span>
            </div>
          </div>
          <button
            onClick={() => setShowComplete(true)}
            className="flex h-11 items-center gap-2 rounded-xl bg-success px-4 font-semibold text-white transition-colors hover:bg-success/90"
          >
            <Check className="h-5 w-5" />
            Finish
          </button>
        </div>
      </div>

      {/* Rest Timer */}
      {isResting && (
        <div className="mb-4 flex items-center justify-between rounded-xl bg-blue-500/10 border border-blue-500/20 p-4">
          <div className="flex items-center gap-3">
            <Pause className="h-5 w-5 text-blue-500" />
            <div>
              <p className="text-sm font-medium text-blue-500">Rest Timer</p>
              <p className="font-mono text-2xl font-bold">
                {formatDuration(restSeconds)}
              </p>
            </div>
          </div>
          <button
            onClick={skipRest}
            className="rounded-lg bg-blue-500/20 px-4 py-2 text-sm font-medium text-blue-500"
          >
            Skip
          </button>
        </div>
      )}

      {/* Exercises */}
      <div className="space-y-4">
        {workout.exercises
          .sort((a, b) => a.order - b.order)
          .map((exercise) => (
            <ExerciseCard
              key={exercise.id}
              exercise={exercise}
              workoutId={id}
              onAddSet={() => {}}
              onRemove={() => {
                if (confirm(`Remove ${exercise.exercise.name}?`))
                  removeExerciseMutation.mutate(exercise.id);
              }}
              onStartRest={() => startRest(90)}
            />
          ))}
      </div>

      {/* Add Exercise */}
      <button
        onClick={() => setShowExercisePicker(true)}
        className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border text-lg font-medium text-muted-foreground transition-colors hover:border-primary hover:text-primary"
      >
        <Plus className="h-6 w-6" />
        Add Exercise
      </button>

      {/* Exercise Picker Modal */}
      {showExercisePicker && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:items-center">
          <div className="max-h-[80dvh] w-full overflow-hidden rounded-t-2xl bg-card md:max-w-lg md:rounded-2xl">
            <div className="flex items-center gap-2 border-b border-border p-4">
              <Search className="h-5 w-5 text-muted-foreground" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search exercises..."
                className="flex-1 bg-transparent outline-none"
                autoFocus
              />
              <button
                onClick={() => {
                  setShowExercisePicker(false);
                  setSearchQuery("");
                }}
                className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-secondary"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div
              className="overflow-y-auto p-2"
              style={{ maxHeight: "60dvh" }}
            >
              {availableExercises.length === 0 ? (
                <div className="flex flex-col items-center py-12 text-center">
                  <Search className="mb-3 h-10 w-10 text-muted-foreground/30" />
                  <p className="font-medium text-muted-foreground">
                    No exercises found
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground/70">
                    Try a different search term or create a custom exercise
                  </p>
                  <button
                    onClick={() => setShowCreateExercise(true)}
                    className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                  >
                    <Plus className="h-4 w-4" />
                    Create Exercise
                  </button>
                </div>
              ) : (
                availableExercises.map(
                  (ex: { id: string; name: string; equipment: string; primaryMuscles: string; isBodyweight?: boolean }) => (
                    <button
                      key={ex.id}
                      onClick={() =>
                        addExerciseMutation.mutate({
                          exerciseId: ex.id,
                          exerciseInfo: {
                            id: ex.id,
                            name: ex.name,
                            equipment: ex.equipment,
                            isBodyweight: ex.isBodyweight,
                          },
                        })
                      }
                      className="flex w-full items-center gap-3 rounded-lg p-3 text-left hover:bg-secondary"
                    >
                      <div className="flex-1">
                        <p className="font-medium">{ex.name}</p>
                        <p className="text-xs text-muted-foreground capitalize">
                          {ex.equipment} ·{" "}
                          {JSON.parse(ex.primaryMuscles).join(", ")}
                        </p>
                      </div>
                      <Plus className="h-5 w-5 text-primary" />
                    </button>
                  )
                )
              )}
            </div>
          </div>
        </div>
      )}

      {/* Complete Workout Confirmation */}
      {showComplete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="w-full max-w-sm rounded-2xl bg-card p-6">
            <div className="mb-4 flex justify-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-success/10">
                <Trophy className="h-8 w-8 text-success" />
              </div>
            </div>
            <h2 className="text-center text-lg font-bold">
              Finish Workout?
            </h2>
            <p className="mt-1 text-center text-sm text-muted-foreground">
              Duration: {formatDuration(timerSeconds)}
              {" · "}
              {workout.exercises.reduce(
                (t, e) => t + e.sets.filter((s) => s.completed).length,
                0
              )}{" "}
              sets completed
            </p>
            <div className="mt-6 flex gap-3">
              <button
                onClick={() => setShowComplete(false)}
                className="flex h-12 flex-1 items-center justify-center rounded-xl border border-border font-medium"
              >
                Cancel
              </button>
              <button
                onClick={() => completeWorkout.mutate()}
                disabled={completeWorkout.isPending}
                className="flex h-12 flex-1 items-center justify-center rounded-xl bg-success font-semibold text-white disabled:opacity-50"
              >
                {completeWorkout.isPending ? "Saving..." : "Complete"}
              </button>
            </div>
          </div>
        </div>
      )}

      <CreateExerciseModal
        open={showCreateExercise}
        onClose={() => setShowCreateExercise(false)}
        initialName={searchQuery}
        onCreated={(exercise) => {
          addExerciseMutation.mutate({
            exerciseId: exercise.id,
            exerciseInfo: {
              id: exercise.id,
              name: exercise.name,
              equipment: exercise.equipment ?? "barbell",
              isBodyweight: exercise.isBodyweight,
            },
          });
          setShowCreateExercise(false);
        }}
      />
    </div>
  );
}
