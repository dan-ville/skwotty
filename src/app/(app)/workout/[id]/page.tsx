"use client";

import { use, useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import {
  ChevronLeft,
  Clock,
  Dumbbell,
  Trophy,
  Weight,
  Pencil,
  Plus,
  Trash2,
  Check,
  Search,
  X,
} from "lucide-react";
import { cn, formatDuration, formatWeight, getRpeColor, calculateVolume } from "@/lib/utils";
import { CreateExerciseModal } from "@/components/exercises/create-exercise-modal";
import { useToast } from "@/components/ui/toast";
import { v4 as uuid } from "uuid";

type SetData = {
  id: string;
  setNumber: number;
  setType: string;
  weight: number | null;
  reps: number | null;
  rpe: number | null;
  completed: boolean;
  isBodyweight: boolean;
};

type WorkoutExerciseData = {
  id: string;
  order: number;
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
  durationSec: number | null;
  exercises: WorkoutExerciseData[];
};

function EditableSetRow({
  set,
  exerciseId,
  workoutId,
  isBodyweight,
  onDelete,
}: {
  set: SetData;
  exerciseId: string;
  workoutId: string;
  isBodyweight: boolean;
  onDelete: () => void;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [weight, setWeight] = useState(set.weight ?? 0);
  const [reps, setReps] = useState(set.reps ?? 0);
  const [rpe, setRpe] = useState<number | null>(set.rpe);
  const [showRpe, setShowRpe] = useState(false);

  useEffect(() => {
    setWeight(set.weight ?? 0);
    setReps(set.reps ?? 0);
    setRpe(set.rpe);
  }, [set.weight, set.reps, set.rpe]);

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

      <div className="relative">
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

        {showRpe && (
          <div className="absolute right-0 top-full z-20 mt-1 w-max rounded-xl border border-border bg-card p-2 shadow-xl">
            <div className="grid grid-cols-3 gap-1">
              {[6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((v) => (
                <button
                  key={v}
                  onClick={() => {
                    setRpe(v);
                    setShowRpe(false);
                    updateSet.mutate({ rpe: v });
                  }}
                  className={cn(
                    "rounded-lg px-3 py-2 text-sm font-medium",
                    rpe === v
                      ? "bg-primary text-white"
                      : `hover:bg-secondary ${getRpeColor(v)}`
                  )}
                >
                  {v}
                </button>
              ))}
            </div>
            {rpe && (
              <button
                onClick={() => {
                  setRpe(null);
                  setShowRpe(false);
                  updateSet.mutate({ rpe: null });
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
        onClick={() => {
          updateSet.mutate({ completed: !set.completed, weight: isBodyweight ? 0 : weight, reps, rpe });
        }}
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
    </div>
  );
}

function EditableExerciseCard({
  exercise,
  workoutId,
  onRemove,
}: {
  exercise: WorkoutExerciseData;
  workoutId: string;
  onRemove: () => void;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [notes, setNotes] = useState(exercise.notes || "");

  useEffect(() => {
    setNotes(exercise.notes || "");
  }, [exercise.notes]);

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

  const updateNotesMutation = useMutation({
    mutationFn: async (newNotes: string) => {
      const res = await fetch(
        `/api/workouts/${workoutId}/exercises/${exercise.id}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notes: newNotes }),
        }
      );
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onMutate: async (newNotes) => {
      await queryClient.cancelQueries({ queryKey: ["workout", workoutId] });
      const previous = queryClient.getQueryData<WorkoutData>(["workout", workoutId]);
      queryClient.setQueryData<WorkoutData>(["workout", workoutId], (old) => {
        if (!old) return old;
        return {
          ...old,
          exercises: old.exercises.map((ex) =>
            ex.id === exercise.id ? { ...ex, notes: newNotes } : ex
          ),
        };
      });
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["workout", workoutId], context.previous);
      }
      toast("Failed to update notes", "error");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["workout", workoutId] });
    },
  });

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="flex items-center gap-3 p-4">
        <div className="flex-1">
          <h3 className="font-semibold">{exercise.exercise.name}</h3>
          <p className="text-xs text-muted-foreground capitalize">
            {exercise.exercise.equipment}
          </p>
        </div>
        <button
          onClick={onRemove}
          className="flex h-10 w-10 items-center justify-center rounded-lg text-destructive hover:bg-destructive/10"
          title="Remove exercise"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      <div className="border-t border-border px-2 pb-3">
        {/* Header */}
        <div className="flex items-center gap-2 px-2 py-2 text-xs font-medium text-muted-foreground">
          <span className="w-8 text-center">Set</span>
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
            <EditableSetRow
              key={set.id}
              set={set}
              exerciseId={exercise.id}
              workoutId={workoutId}
              isBodyweight={exercise.exercise.isBodyweight}
              onDelete={() => deleteSetMutation.mutate(set.id)}
            />
          ))}
        </div>

        {/* Add Set */}
        <div className="mt-2 px-2">
          <button
            onClick={() => addSetMutation.mutate()}
            className="flex h-10 w-full items-center justify-center gap-1 rounded-lg border border-dashed border-border text-sm font-medium text-muted-foreground hover:border-primary hover:text-primary"
          >
            <Plus className="h-4 w-4" />
            Add Set
          </button>
        </div>

        {/* Notes */}
        <div className="mt-2 px-2">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => {
              if (notes !== (exercise.notes || "")) {
                updateNotesMutation.mutate(notes);
              }
            }}
            placeholder="Add notes..."
            rows={2}
            className="w-full resize-none rounded-lg border border-border bg-secondary px-3 py-2 text-sm outline-none placeholder:text-muted-foreground/50 focus:border-primary"
          />
        </div>
      </div>
    </div>
  );
}

export default function WorkoutDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isEditMode, setIsEditMode] = useState(false);
  const [editName, setEditName] = useState("");
  const [showExercisePicker, setShowExercisePicker] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreateExercise, setShowCreateExercise] = useState(false);

  const { data: workout, isLoading } = useQuery<WorkoutData>({
    queryKey: ["workout", id],
    queryFn: async () => {
      const res = await fetch(`/api/workouts/${id}`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  useEffect(() => {
    if (workout) setEditName(workout.name);
  }, [workout]);

  useEffect(() => {
    if (workout && workout.status === "in_progress") {
      router.replace(`/workout/${id}/live`);
    }
  }, [workout, id, router]);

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
    placeholderData: keepPreviousData,
  });

  const updateWorkoutName = useMutation({
    mutationFn: async (name: string) => {
      const res = await fetch(`/api/workouts/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onMutate: async (name) => {
      await queryClient.cancelQueries({ queryKey: ["workout", id] });
      const previous = queryClient.getQueryData<WorkoutData>(["workout", id]);
      queryClient.setQueryData<WorkoutData>(["workout", id], (old) => {
        if (!old) return old;
        return { ...old, name };
      });
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["workout", id], context.previous);
        setEditName(context.previous.name);
      }
      toast("Failed to update workout name", "error");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["workout", id] });
    },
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

  if (isLoading || (workout && workout.status === "in_progress")) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!workout) return null;

  const totalVolume = workout.exercises.reduce(
    (total: number, ex: WorkoutExerciseData) =>
      total + calculateVolume(ex.sets),
    0
  );

  const totalSets = workout.exercises.reduce(
    (t: number, e: WorkoutExerciseData) =>
      t + e.sets.filter((s) => s.completed).length,
    0
  );

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-6">
      {/* Header */}
      <div className="mb-4 flex items-center gap-3">
        <button
          onClick={() => router.push("/dashboard")}
          className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-secondary"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div className="flex-1">
          {isEditMode ? (
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              onBlur={() => {
                if (editName.trim() && editName !== workout.name) {
                  updateWorkoutName.mutate(editName.trim());
                }
              }}
              className="w-full rounded-lg border border-border bg-secondary px-3 py-1.5 text-xl font-bold outline-none focus:border-primary"
            />
          ) : (
            <h1 className="text-xl font-bold">{workout.name}</h1>
          )}
          <p className="text-sm text-muted-foreground">
            {format(parseISO(workout.startedAt), "EEEE, MMMM d, yyyy 'at' h:mm a")}
          </p>
        </div>
        <button
          onClick={() => setIsEditMode(!isEditMode)}
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-lg transition-colors",
            isEditMode
              ? "bg-primary text-white"
              : "text-muted-foreground hover:bg-secondary"
          )}
          title={isEditMode ? "Done editing" : "Edit workout"}
        >
          {isEditMode ? <Check className="h-5 w-5" /> : <Pencil className="h-5 w-5" />}
        </button>
      </div>

      {/* Summary Stats */}
      <div className="mb-6 grid grid-cols-3 gap-3">
        <div className="rounded-xl bg-card border border-border p-3 text-center">
          <Clock className="mx-auto mb-1 h-5 w-5 text-blue-500" />
          <p className="text-lg font-bold">
            {workout.durationSec ? formatDuration(workout.durationSec) : "—"}
          </p>
          <p className="text-xs text-muted-foreground">Duration</p>
        </div>
        <div className="rounded-xl bg-card border border-border p-3 text-center">
          <Weight className="mx-auto mb-1 h-5 w-5 text-green-500" />
          <p className="text-lg font-bold">
            {totalVolume > 0 ? `${(totalVolume / 1000).toFixed(1)}k` : "—"}
          </p>
          <p className="text-xs text-muted-foreground">Volume (lbs)</p>
        </div>
        <div className="rounded-xl bg-card border border-border p-3 text-center">
          <Dumbbell className="mx-auto mb-1 h-5 w-5 text-purple-500" />
          <p className="text-lg font-bold">{totalSets}</p>
          <p className="text-xs text-muted-foreground">Sets</p>
        </div>
      </div>

      {/* Exercises */}
      <div className="space-y-4">
        {workout.exercises
          .sort((a: WorkoutExerciseData, b: WorkoutExerciseData) => a.order - b.order)
          .map(
            (ex: WorkoutExerciseData) =>
              isEditMode ? (
                <EditableExerciseCard
                  key={ex.id}
                  exercise={ex}
                  workoutId={id}
                  onRemove={() => {
                    if (confirm(`Remove ${ex.exercise.name}?`))
                      removeExerciseMutation.mutate(ex.id);
                  }}
                />
              ) : (
                <div
                  key={ex.id}
                  className="rounded-xl border border-border bg-card p-4"
                >
                  <h3 className="font-semibold">{ex.exercise.name}</h3>
                  <p className="text-xs text-muted-foreground capitalize">
                    {ex.exercise.equipment}
                  </p>

                  <div className="mt-3">
                    <div className="flex gap-4 border-b border-border pb-2 text-xs font-medium text-muted-foreground">
                      <span className="w-10">Set</span>
                      <span className="w-20">Weight</span>
                      <span className="w-12">Reps</span>
                      <span className="w-12">RPE</span>
                    </div>
                    {ex.sets
                      .filter((s: SetData) => s.completed)
                      .map((set: SetData) => (
                        <div
                          key={set.id}
                          className="flex gap-4 border-b border-border/50 py-2 text-sm"
                        >
                          <span className="w-10 text-muted-foreground">
                            {set.setType === "warmup" ? "W" : set.setNumber}
                          </span>
                          <span className="w-20 font-mono font-medium">
                            {set.weight ? formatWeight(set.weight) : "BW"}
                          </span>
                          <span className="w-12 font-mono">{set.reps}</span>
                          <span
                            className={cn(
                              "w-12 font-mono",
                              set.rpe ? getRpeColor(set.rpe) : "text-muted-foreground"
                            )}
                          >
                            {set.rpe ? `@${set.rpe}` : "—"}
                          </span>
                        </div>
                      ))}
                  </div>

                  {ex.notes && (
                    <p className="mt-2 text-sm text-muted-foreground italic">
                      {ex.notes}
                    </p>
                  )}
                </div>
              )
          )}
      </div>

      {/* Add Exercise (edit mode only) */}
      {isEditMode && (
        <button
          onClick={() => setShowExercisePicker(true)}
          className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border text-lg font-medium text-muted-foreground transition-colors hover:border-primary hover:text-primary"
        >
          <Plus className="h-6 w-6" />
          Add Exercise
        </button>
      )}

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
