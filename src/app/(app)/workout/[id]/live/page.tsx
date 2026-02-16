"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Timer,
  Check,
  Plus,
  Trash2,
  Search,
  X,
  ChevronDown,
  ChevronUp,
  Trophy,
  Pause,
} from "lucide-react";
import { cn, formatDuration, getRpeColor } from "@/lib/utils";
import { useTimer, useRestTimer } from "@/lib/hooks";
import { CreateExerciseModal } from "@/components/exercises/create-exercise-modal";
import { useToast } from "@/components/ui/toast";
import {
  useWorkout,
  useExercises,
  type SetData,
  type WorkoutExerciseData,
} from "@/lib/api";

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
  const { toast } = useToast();
  const [weight, setWeight] = useState(set.weight ?? previousSet?.weight ?? 0);
  const [reps, setReps] = useState(set.reps ?? previousSet?.reps ?? 0);
  const [rpe, setRpe] = useState<number | null>(set.rpe);
  const [showRpe, setShowRpe] = useState(false);

  const { updateSet } = useWorkout(workoutId, {
    onError: (action, err) => toast(`Failed to ${action}`, "error"),
  });

  function completeSet() {
    updateSet.mutate({
      exerciseId,
      setId: set.id,
      data: {
        weight: isBodyweight ? 0 : weight,
        reps,
        rpe,
        completed: !set.completed,
      },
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
        set.completed && "bg-success/5",
      )}
    >
      <span
        className={cn(
          "w-8 text-center text-xs font-bold",
          typeColors[set.setType] || "text-muted-foreground",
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

      {!isBodyweight && (
        <input
          type="number"
          value={weight || ""}
          onChange={(e) => setWeight(parseFloat(e.target.value) || 0)}
          onBlur={() => {
            if (weight !== set.weight)
              updateSet.mutate({ exerciseId, setId: set.id, data: { weight } })
          }}
          className={cn(
            "h-11 w-20 rounded-lg border bg-secondary px-2 text-center font-mono text-lg outline-none focus:border-primary",
            set.completed ? "border-success/30" : "border-border",
          )}
          placeholder="lbs"
        />
      )}

      <span className="w-4 text-center text-muted-foreground">×</span>

      <input
        type="number"
        value={reps || ""}
        onChange={(e) => setReps(parseInt(e.target.value) || 0)}
        onBlur={() => {
          if (reps !== set.reps)
            updateSet.mutate({ exerciseId, setId: set.id, data: { reps } })
        }}
        className={cn(
          "h-11 w-16 rounded-lg border bg-secondary px-2 text-center font-mono text-lg outline-none focus:border-primary",
          set.completed ? "border-success/30" : "border-border",
        )}
        placeholder="reps"
      />

      <div className="relative">
        <button
          onClick={() => setShowRpe(!showRpe)}
          className={cn(
            "h-11 w-14 rounded-lg border text-center text-sm font-medium transition-colors",
            rpe
              ? `${getRpeColor(rpe)} border-current/20`
              : "border-border text-muted-foreground",
            "hover:bg-secondary",
          )}
        >
          {rpe ? `@${rpe}` : "RPE"}
        </button>

        {/* RPE Picker */}
        {showRpe && (
          <div className="absolute right-0 top-full z-20 mt-1 w-max rounded-xl border border-border bg-card p-2 shadow-xl">
            <div className="grid grid-cols-3 gap-1">
              {[6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((v) => (
                <button
                  key={v}
                  onClick={() => {
                    setRpe(v)
                    setShowRpe(false)
                    updateSet.mutate({
                      exerciseId,
                      setId: set.id,
                      data: { rpe: v },
                    })
                  }}
                  className={cn(
                    "rounded-lg px-3 py-2 text-sm font-medium",
                    rpe === v
                      ? "bg-primary text-white"
                      : `hover:bg-secondary ${getRpeColor(v)}`,
                  )}
                >
                  {v}
                </button>
              ))}
            </div>
            {rpe && (
              <button
                onClick={() => {
                  setRpe(null)
                  setShowRpe(false)
                  updateSet.mutate({
                    exerciseId,
                    setId: set.id,
                    data: { rpe: null },
                  })
                }}
                className="mt-1 w-full rounded-lg px-3 py-1.5 text-xs text-muted-foreground hover:bg-secondary"
              >
                Clear
              </button>
            )}
          </div>
        )}
      </div>

      <button
        onClick={completeSet}
        className={cn(
          "flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg border transition-all",
          set.completed
            ? "border-success bg-success text-white"
            : "border-border text-muted-foreground hover:border-success hover:text-success",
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
    </div>
  )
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
  const { toast } = useToast();

  const { addSet, deleteSet } = useWorkout(workoutId, {
    onError: (action, err) => toast(`Failed to ${action}`, "error"),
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
            {!exercise.exercise.isBodyweight && (
              <span className="w-20 text-center">Weight</span>
            )}
            <span className="w-4" />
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
                onDelete={() =>
                  deleteSet.mutate({
                    exerciseId: exercise.id,
                    setId: set.id,
                  })
                }
              />
            ))}
          </div>

          {/* Actions */}
          <div className="mt-2 flex gap-2 px-2">
            <button
              onClick={() =>
                addSet.mutate({
                  exerciseId: exercise.id,
                  isBodyweight: exercise.exercise.isBodyweight,
                  setCount: exercise.sets.length,
                })
              }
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
  const { toast } = useToast();
  const [showExercisePicker, setShowExercisePicker] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showComplete, setShowComplete] = useState(false);
  const [showCreateExercise, setShowCreateExercise] = useState(false);

  const workout = useWorkout(id, {
    onComplete: () => router.push(`/workout/${id}`),
    onError: (action) => toast(`Failed to ${action}`, "error"),
  });

  const { data: availableExercises } = useExercises({
    search: searchQuery,
    enabled: showExercisePicker,
  });

  const isActive = workout.data?.status === "in_progress";
  const startTime = workout.data
    ? new Date(workout.data.startedAt).getTime()
    : 0;
  const elapsed = isActive
    ? Math.floor((Date.now() - startTime) / 1000)
    : 0;
  const { seconds: timerSeconds } = useTimer(isActive, elapsed);
  const { restSeconds, isResting, startRest, skipRest } = useRestTimer(90);

  if (workout.isLoading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!workout.data) return null;

  const data = workout.data;

  return (
    <div className="mx-auto max-w-3xl p-4 pb-32 md:p-6">
      {/* Workout Timer Header */}
      <div className="mb-4 rounded-xl bg-card border border-border p-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold">{data.name}</h1>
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
        {data.exercises
          .sort((a, b) => a.order - b.order)
          .map((exercise) => (
            <ExerciseCard
              key={exercise.id}
              exercise={exercise}
              workoutId={id}
              onAddSet={() => {}}
              onRemove={() => {
                if (confirm(`Remove ${exercise.exercise.name}?`))
                  workout.removeExercise.mutate(exercise.id);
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
              style={{ minHeight: "40dvh", maxHeight: "60dvh" }}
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
                availableExercises.map((ex) => (
                  <button
                    key={ex.id}
                    onClick={() => {
                      workout.addExercise.mutate(
                        {
                          exerciseId: ex.id,
                          exerciseInfo: {
                            id: ex.id,
                            name: ex.name,
                            equipment: ex.equipment,
                            isBodyweight: ex.isBodyweight,
                          },
                        },
                        {
                          onSuccess: () => {
                            setShowExercisePicker(false);
                            setSearchQuery("");
                          },
                        },
                      );
                    }}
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
                ))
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
              {data.exercises.reduce(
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
                onClick={() => workout.complete.mutate()}
                disabled={workout.complete.isPending}
                className="flex h-12 flex-1 items-center justify-center rounded-xl bg-success font-semibold text-white disabled:opacity-50"
              >
                {workout.complete.isPending ? "Saving..." : "Complete"}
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
          workout.addExercise.mutate({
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
