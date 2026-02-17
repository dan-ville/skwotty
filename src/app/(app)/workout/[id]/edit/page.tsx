"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  Check,
  Copy,
  Settings,
  Flame,
  Play,
  X,
  AlertTriangle,
  GripVertical,
} from "lucide-react";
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
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@/lib/utils";
import { CreateExerciseModal } from "@/components/exercises/create-exercise-modal";
import { useToast } from "@/components/ui/toast";
import { RpePicker } from "@/components/workout/rpe-picker";
import { SetTypeBadge } from "@/components/workout/set-type-badge";
import { ExercisePickerModal } from "@/components/workout/exercise-picker-modal";
import {
  useWorkout,
  useExercises,
  useUser,
  type SetData,
  type WorkoutExerciseData,
} from "@/lib/api";

function EditSetRow({
  set,
  exerciseId,
  workoutId,
  onDelete,
  onDuplicate,
  isBodyweight,
  weightUnit,
}: {
  set: SetData;
  exerciseId: string;
  workoutId: string;
  onDelete: () => void;
  onDuplicate: () => void;
  isBodyweight: boolean;
  weightUnit: string;
}) {
  const { toast } = useToast();
  const [weight, setWeight] = useState(set.weight ?? 0);
  const [reps, setReps] = useState(set.reps ?? 0);
  const [rpe, setRpe] = useState<number | null>(set.rpe);

  const { updateSet } = useWorkout(workoutId, {
    onError: (action) => toast(`Failed to ${action}`, "error"),
  });

  return (
    <div className="flex items-center gap-2 rounded-lg p-2">
      <SetTypeBadge setType={set.setType} setNumber={set.setNumber} />

      {!isBodyweight && (
        <input
          type="number"
          value={weight || ""}
          onChange={(e) => setWeight(parseFloat(e.target.value) || 0)}
          onBlur={() => {
            if (weight !== set.weight)
              updateSet.mutate({ exerciseId, setId: set.id, data: { weight } });
          }}
          className="h-11 w-20 rounded-lg border border-border bg-secondary px-2 text-center font-mono text-lg outline-none focus:border-primary"
          placeholder={weightUnit}
        />
      )}

      <span className="w-4 text-center text-muted-foreground">&times;</span>

      <input
        type="number"
        value={reps || ""}
        onChange={(e) => setReps(parseInt(e.target.value) || 0)}
        onBlur={() => {
          if (reps !== set.reps)
            updateSet.mutate({ exerciseId, setId: set.id, data: { reps } });
        }}
        className="h-11 w-16 rounded-lg border border-border bg-secondary px-2 text-center font-mono text-lg outline-none focus:border-primary"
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
        onClick={onDuplicate}
        className="flex h-11 w-8 flex-shrink-0 items-center justify-center rounded-lg text-muted-foreground/50 transition-colors hover:text-primary"
        title="Duplicate set"
      >
        <Copy className="h-3.5 w-3.5" />
      </button>

      <button
        onClick={onDelete}
        className="flex h-11 w-8 flex-shrink-0 items-center justify-center rounded-lg text-muted-foreground/50 transition-colors hover:text-destructive"
        title="Delete set"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function EditExerciseSettingsPanel({
  exercise,
  workoutId,
}: {
  exercise: WorkoutExerciseData;
  workoutId: string;
}) {
  const { toast } = useToast();
  const { updateExerciseSettings } = useWorkout(workoutId, {
    onError: (action) => toast(`Failed to ${action}`, "error"),
  });

  const totalRest = exercise.restSeconds ?? 0
  const [restMin, setRestMin] = useState(Math.floor(totalRest / 60))
  const [restSec, setRestSec] = useState(totalRest % 60)

  const saveRest = (min: number, sec: number) => {
    const total = min * 60 + sec
    const parsed = total === 0 ? null : total
    if (parsed !== exercise.restSeconds) {
      updateExerciseSettings.mutate({
        exerciseEntryId: exercise.id,
        data: { restSeconds: parsed },
      })
    }
  }

  return (
    <div className="border-t border-border bg-secondary/30 px-4 py-3">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-muted-foreground">
            Rest
          </label>
          <input
            type="number"
            value={restMin}
            onChange={(e) => {
              const m = Math.max(0, Math.min(99, parseInt(e.target.value) || 0))
              setRestMin(m)
            }}
            onBlur={() => saveRest(restMin, restSec)}
            min={0}
            max={99}
            className="h-9 w-12 rounded-lg border border-border bg-secondary px-1 text-center font-mono text-sm outline-none focus:border-primary"
          />
          <span className="text-xs text-muted-foreground">m</span>
          <input
            type="number"
            value={restSec}
            onChange={(e) => {
              const s = Math.max(0, Math.min(59, parseInt(e.target.value) || 0))
              setRestSec(s)
            }}
            onBlur={() => saveRest(restMin, restSec)}
            min={0}
            max={59}
            step={5}
            className="h-9 w-12 rounded-lg border border-border bg-secondary px-1 text-center font-mono text-sm outline-none focus:border-primary"
          />
          <span className="text-xs text-muted-foreground">s</span>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-muted-foreground">
            Unit
          </label>
          <div className="flex overflow-hidden rounded-lg border border-border">
            {(["lbs", "kg"] as const).map((unit) => (
              <button
                key={unit}
                onClick={() => {
                  if (unit !== exercise.weightUnit) {
                    updateExerciseSettings.mutate({
                      exerciseEntryId: exercise.id,
                      data: { weightUnit: unit },
                    })
                  }
                }}
                className={cn(
                  "px-3 py-1.5 text-xs font-medium transition-colors",
                  exercise.weightUnit === unit
                    ? "bg-primary text-white"
                    : "bg-secondary text-muted-foreground hover:text-foreground",
                )}
              >
                {unit}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function EditExerciseCard({
  exercise,
  workoutId,
  onRemove,
  isWarmupCard,
}: {
  exercise: WorkoutExerciseData;
  workoutId: string;
  onRemove: () => void;
  isWarmupCard?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [notes, setNotes] = useState(exercise.notes || "");
  const { toast } = useToast();

  const { addSet, deleteSet, updateExerciseSettings } = useWorkout(workoutId, {
    onError: (action) => toast(`Failed to ${action}`, "error"),
  });

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: exercise.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "rounded-xl border",
        isWarmupCard
          ? "border-amber-500/30 bg-amber-500/5"
          : "border-border bg-card",
        isDragging && "z-50 opacity-50",
      )}
    >
      <div className="flex w-full items-center gap-3 p-4">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="flex h-10 w-10 cursor-grab items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary active:cursor-grabbing"
        >
          <GripVertical className="h-5 w-5" />
        </button>
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="flex flex-1 items-center gap-3"
        >
          <div className="flex-1 text-left">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold">{exercise.exercise.name}</h3>
              {isWarmupCard && (
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-500">
                  Warm-up
                </span>
              )}
            </div>
            <p className="text-xs capitalize text-muted-foreground">
              {exercise.exercise.equipment}
            </p>
          </div>
          <span className="text-sm font-medium text-muted-foreground">
            {exercise.sets.length} sets
          </span>
          {collapsed ? (
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          ) : (
            <ChevronUp className="h-4 w-4 text-muted-foreground" />
          )}
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation()
            setShowSettings(!showSettings)
          }}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
            showSettings
              ? "bg-primary/10 text-primary"
              : "text-muted-foreground hover:text-foreground",
          )}
          title="Exercise settings"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>

      {showSettings && (
        <EditExerciseSettingsPanel exercise={exercise} workoutId={workoutId} />
      )}

      {!collapsed && (
        <div className="border-t border-border px-2 pb-3">
          {/* Notes */}
          <div className="px-2 pt-3">
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => {
                if (notes !== (exercise.notes || "")) {
                  fetch(`/api/workouts/${workoutId}/exercises/${exercise.id}`, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ notes }),
                  })
                }
              }}
              onInput={(e) => {
                const el = e.currentTarget
                el.style.height = "auto"
                el.style.height = el.scrollHeight + "px"
              }}
              placeholder="Add notes..."
              maxLength={250}
              rows={1}
              className="min-h-9 w-full resize-none overflow-hidden rounded-lg border border-border bg-secondary px-3 py-2 text-sm outline-none placeholder:text-muted-foreground/50 focus:border-primary"
            />
          </div>

          <div className="flex items-center gap-2 px-2 py-2 text-xs font-medium text-muted-foreground">
            <span className="w-8 text-center">Set</span>
            {!exercise.exercise.isBodyweight && (
              <span className="w-20 text-center">Weight</span>
            )}
            <span className="w-4" />
            <span className="w-16 text-center">Reps</span>
            <span className="w-14 text-center">RPE</span>
            <span className="w-8" />
            <span className="w-8" />
          </div>

          <div className="relative space-y-1">
            {exercise.sets.map((set) => (
              <EditSetRow
                key={set.id}
                set={set}
                exerciseId={exercise.id}
                workoutId={workoutId}
                isBodyweight={exercise.exercise.isBodyweight}
                weightUnit={exercise.weightUnit ?? "lbs"}
                onDelete={() =>
                  deleteSet.mutate({
                    exerciseId: exercise.id,
                    setId: set.id,
                  })
                }
                onDuplicate={() =>
                  addSet.mutate({
                    exerciseId: exercise.id,
                    isBodyweight: exercise.exercise.isBodyweight,
                    setCount: exercise.sets.length,
                    weight: set.weight,
                    reps: set.reps,
                    rpe: set.rpe,
                    setType: set.setType,
                  })
                }
              />
            ))}
          </div>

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
  )
}

function DeletePlannedWorkoutModal({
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
            <AlertTriangle className="h-8 w-8 text-destructive" />
          </div>
        </div>
        <h2 className="text-center text-lg font-bold">Delete Planned Workout?</h2>
        <p className="mt-1 text-center text-sm text-muted-foreground">
          This will permanently delete this planned workout and all its exercises.
        </p>
        <div className="mt-6 flex gap-3">
          <button
            onClick={onClose}
            className="flex h-12 flex-1 items-center justify-center rounded-xl border border-border font-medium"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={isPending}
            className="flex h-12 flex-1 items-center justify-center rounded-xl bg-destructive font-semibold text-white disabled:opacity-50"
          >
            {isPending ? "Deleting..." : "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function EditWorkoutPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { toast } = useToast();
  const [showExercisePicker, setShowExercisePicker] = useState(false);
  const [isWarmupPicker, setIsWarmupPicker] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreateExercise, setShowCreateExercise] = useState(false);
  const [showDelete, setShowDelete] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
  );

  const workout = useWorkout(id, {
    onStart: () => router.push(`/workout/${id}/live`),
    onDelete: () => router.push("/dashboard"),
    onError: (action) => toast(`Failed to ${action}`, "error"),
  });

  const { data: availableExercises } = useExercises({
    search: searchQuery,
    enabled: showExercisePicker,
  });

  if (workout.isLoading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!workout.data) return null;

  // If not planned, redirect to appropriate page
  if (workout.data.status === "in_progress") {
    router.replace(`/workout/${id}/live`);
    return null;
  }
  if (workout.data.status === "completed") {
    router.replace(`/workout/${id}`);
    return null;
  }

  const data = workout.data;
  const sortedExercises = [...data.exercises].sort((a, b) => a.order - b.order);
  const warmupExercises = sortedExercises.filter((e) => e.isWarmup);
  const workingExercises = sortedExercises.filter((e) => !e.isWarmup);

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const allExercises = [...data.exercises].sort((a, b) => a.order - b.order);

    const activeEx = allExercises.find((e) => e.id === active.id);
    if (!activeEx) return;

    const sectionExercises = allExercises.filter(
      (e) => e.isWarmup === activeEx.isWarmup,
    );
    const otherExercises = allExercises.filter(
      (e) => e.isWarmup !== activeEx.isWarmup,
    );

    const oldIndex = sectionExercises.findIndex((e) => e.id === active.id);
    const newIndex = sectionExercises.findIndex((e) => e.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = [...sectionExercises];
    const [moved] = reordered.splice(oldIndex, 1);
    reordered.splice(newIndex, 0, moved);

    const combined = activeEx.isWarmup
      ? [...reordered, ...otherExercises]
      : [...otherExercises, ...reordered];

    workout.reorderExercises.mutate(combined.map((e) => e.id));
  }

  function openExercisePicker(warmup: boolean) {
    setIsWarmupPicker(warmup);
    setShowExercisePicker(true);
  }

  function handleExerciseSelect(ex: {
    id: string;
    name: string;
    equipment: string;
    isBodyweight: boolean;
  }) {
    workout.addExercise.mutate(
      {
        exerciseId: ex.id,
        isWarmup: isWarmupPicker,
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
  }

  return (
    <div className="mx-auto max-w-3xl p-4 pb-32 md:p-6">
      {/* Header */}
      <div className="mb-4 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold">{data.name}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {data.exercises.length} exercise{data.exercises.length !== 1 ? "s" : ""} planned
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowDelete(true)}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-border text-muted-foreground transition-colors hover:border-destructive hover:text-destructive"
              title="Delete planned workout"
            >
              <Trash2 className="h-5 w-5" />
            </button>
            <button
              onClick={() => workout.start.mutate()}
              disabled={workout.start.isPending}
              className="flex h-11 items-center gap-2 rounded-xl bg-green-600 px-4 font-semibold text-white transition-colors hover:bg-green-500 disabled:opacity-50"
            >
              <Play className="h-5 w-5" />
              Start Workout
            </button>
          </div>
        </div>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
      {/* Warm-Up Section */}
      {(warmupExercises.length > 0 || workingExercises.length > 0) && (
        <>
          {warmupExercises.length > 0 && (
            <div className="mb-4">
              <div className="mb-2 flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-500" />
                <h2 className="text-sm font-semibold uppercase tracking-wide text-amber-500">
                  Warm Up
                </h2>
              </div>
              <SortableContext
                items={warmupExercises.map((e) => e.id)}
                strategy={verticalListSortingStrategy}
              >
              <div className="space-y-4">
                {warmupExercises.map((exercise) => (
                  <EditExerciseCard
                    key={exercise.id}
                    exercise={exercise}
                    workoutId={id}
                    isWarmupCard
                    onRemove={() => {
                      if (confirm(`Remove ${exercise.exercise.name}?`))
                        workout.removeExercise.mutate(exercise.id);
                    }}
                  />
                ))}
              </div>
              </SortableContext>
            </div>
          )}

          <button
            onClick={() => openExercisePicker(true)}
            className="mb-6 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-amber-500/40 text-sm font-medium text-amber-500/70 transition-colors hover:border-amber-500 hover:text-amber-500"
          >
            <Plus className="h-4 w-4" />
            Add Warm Up
          </button>
        </>
      )}

      {/* Working Exercises */}
      {workingExercises.length > 0 && warmupExercises.length > 0 && (
        <div className="mb-2 flex items-center gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Working Sets
          </h2>
        </div>
      )}
      <SortableContext
        items={workingExercises.map((e) => e.id)}
        strategy={verticalListSortingStrategy}
      >
      <div className="space-y-4">
        {workingExercises.map((exercise) => (
          <EditExerciseCard
            key={exercise.id}
            exercise={exercise}
            workoutId={id}
            onRemove={() => {
              if (confirm(`Remove ${exercise.exercise.name}?`))
                workout.removeExercise.mutate(exercise.id);
            }}
          />
        ))}
      </div>
      </SortableContext>
      </DndContext>

      {/* Add Exercise */}
      <button
        onClick={() => openExercisePicker(false)}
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
        onSelect={handleExerciseSelect}
        onClose={() => {
          setShowExercisePicker(false);
          setSearchQuery("");
        }}
        onCreateNew={() => setShowCreateExercise(true)}
      />

      <DeletePlannedWorkoutModal
        open={showDelete}
        isPending={workout.remove.isPending}
        onClose={() => setShowDelete(false)}
        onConfirm={() => workout.remove.mutate()}
      />

      <CreateExerciseModal
        open={showCreateExercise}
        onClose={() => setShowCreateExercise(false)}
        initialName={searchQuery}
        onCreated={(exercise) => {
          workout.addExercise.mutate({
            exerciseId: exercise.id,
            isWarmup: isWarmupPicker,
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
