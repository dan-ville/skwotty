"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Timer,
  Check,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  Trophy,
  Pause,
  X,
} from "lucide-react";
import { cn, formatDuration } from "@/lib/utils";
import { useTimer, useRestTimer } from "@/lib/hooks";
import { CreateExerciseModal } from "@/components/exercises/create-exercise-modal";
import { useToast } from "@/components/ui/toast";
import { RpePicker } from "@/components/workout/rpe-picker";
import { SetTypeBadge } from "@/components/workout/set-type-badge";
import { ExercisePickerModal } from "@/components/workout/exercise-picker-modal";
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

  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-lg p-2 transition-colors",
        set.completed && "bg-success/5",
      )}
    >
      <SetTypeBadge setType={set.setType} setNumber={set.setNumber} />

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

      <RpePicker
        value={rpe}
        onChange={(v) => {
          setRpe(v);
          updateSet.mutate({ exerciseId, setId: set.id, data: { rpe: v } });
        }}
      />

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

function FinishWorkoutModal({
  open,
  timerSeconds,
  completedSets,
  isPending,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  timerSeconds: number;
  completedSets: number;
  isPending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="w-full max-w-sm rounded-2xl bg-card p-6">
        <div className="mb-4 flex justify-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-success/10">
            <Trophy className="h-8 w-8 text-success" />
          </div>
        </div>
        <h2 className="text-center text-lg font-bold">Finish Workout?</h2>
        <p className="mt-1 text-center text-sm text-muted-foreground">
          Duration: {formatDuration(timerSeconds)}
          {" · "}
          {completedSets} sets completed
        </p>
        <div className="mt-6 flex gap-3">
          <button
            onClick={onCancel}
            className="flex h-12 flex-1 items-center justify-center rounded-xl border border-border font-medium"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={isPending}
            className="flex h-12 flex-1 items-center justify-center rounded-xl bg-success font-semibold text-white disabled:opacity-50"
          >
            {isPending ? "Saving..." : "Complete"}
          </button>
        </div>
      </div>
    </div>
  );
}

function CancelWorkoutModal({
  open,
  isPending,
  onClose,
  onConfirm,
}: {
  open: boolean;
  isPending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="w-full max-w-sm rounded-2xl bg-card p-6">
        <div className="mb-4 flex justify-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10">
            <X className="h-8 w-8 text-destructive" />
          </div>
        </div>
        <h2 className="text-center text-lg font-bold">Cancel Workout?</h2>
        <p className="mt-1 text-center text-sm text-muted-foreground">
          This will permanently delete this workout and all logged sets. This
          action cannot be undone.
        </p>
        <div className="mt-6 flex gap-3">
          <button
            onClick={onClose}
            className="flex h-12 flex-1 items-center justify-center rounded-xl border border-border font-medium"
          >
            Keep Going
          </button>
          <button
            onClick={onConfirm}
            disabled={isPending}
            className="flex h-12 flex-1 items-center justify-center rounded-xl bg-destructive font-semibold text-white disabled:opacity-50"
          >
            {isPending ? "Deleting..." : "Cancel Workout"}
          </button>
        </div>
      </div>
    </div>
  );
}

function RestTimerBanner({
  restSeconds,
  onSkip,
}: {
  restSeconds: number;
  onSkip: () => void;
}) {
  return (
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
        onClick={onSkip}
        className="rounded-lg bg-blue-500/20 px-4 py-2 text-sm font-medium text-blue-500"
      >
        Skip
      </button>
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
  const [showCancel, setShowCancel] = useState(false);

  const workout = useWorkout(id, {
    onComplete: () => router.push(`/workout/${id}`),
    onCancel: () => router.push("/dashboard"),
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

  const completedSets = data.exercises.reduce(
    (t, e) => t + e.sets.filter((s) => s.completed).length,
    0,
  );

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
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowCancel(true)}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-border text-muted-foreground transition-colors hover:border-destructive hover:text-destructive"
              title="Cancel workout"
            >
              <X className="h-5 w-5" />
            </button>
            <button
              onClick={() => setShowComplete(true)}
              className="flex h-11 items-center gap-2 rounded-xl bg-success px-4 font-semibold text-white transition-colors hover:bg-success/90"
            >
              <Check className="h-5 w-5" />
              Finish
            </button>
          </div>
        </div>
      </div>

      {/* Rest Timer */}
      {isResting && (
        <RestTimerBanner restSeconds={restSeconds} onSkip={skipRest} />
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

      <ExercisePickerModal
        open={showExercisePicker}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        exercises={availableExercises}
        onSelect={(ex) => {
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
        onClose={() => {
          setShowExercisePicker(false);
          setSearchQuery("");
        }}
        onCreateNew={() => setShowCreateExercise(true)}
      />

      <FinishWorkoutModal
        open={showComplete}
        timerSeconds={timerSeconds}
        completedSets={completedSets}
        isPending={workout.complete.isPending}
        onCancel={() => setShowComplete(false)}
        onConfirm={() => workout.complete.mutate()}
      />

      <CancelWorkoutModal
        open={showCancel}
        isPending={workout.cancel.isPending}
        onClose={() => setShowCancel(false)}
        onConfirm={() => workout.cancel.mutate()}
      />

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
