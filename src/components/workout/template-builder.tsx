"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, keepPreviousData } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  useForm,
  useFieldArray,
  useFormContext,
  FormProvider,
  type UseFormReturn,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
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
import {
  GripVertical,
  Plus,
  Trash2,
  Copy,
  Search,
  X,
  Link2,
  ChevronLeft,
  Save,
} from "lucide-react";
import { cn, getRpeColor } from "@/lib/utils";
import { v4 as uuid } from "uuid";
import { CreateExerciseModal } from "@/components/exercises/create-exercise-modal";
import { templateFormSchema, type TemplateFormData } from "@/lib/validators";

type Exercise = {
  id: string;
  name: string;
  category: string;
  primaryMuscles: string;
  equipment: string;
  isBodyweight?: boolean;
};

const SET_TYPES = ["warmup", "working", "drop", "amrap", "failure"] as const;

const typeColors: Record<string, string> = {
  warmup: "text-yellow-500",
  working: "text-blue-500",
  drop: "text-purple-500",
  amrap: "text-orange-500",
  failure: "text-red-500",
};

const typeBgColors: Record<string, string> = {
  warmup: "bg-yellow-500/10",
  working: "bg-blue-500/10",
  drop: "bg-purple-500/10",
  amrap: "bg-orange-500/10",
  failure: "bg-red-500/10",
};

const typeLabels: Record<string, string> = {
  warmup: "W",
  working: "1",
  drop: "D",
  amrap: "A",
  failure: "F",
};

const RPE_VALUES = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];

function makeDefaultSets(count = 3) {
  return Array.from({ length: count }, (_, i) => ({
    uid: uuid(),
    setNumber: i + 1,
    setType: "working" as const,
    targetWeight: null as number | null,
    targetReps: null as number | null,
    targetRpe: null as number | null,
  }));
}

function SetRows({
  exerciseIndex,
  isBodyweight,
}: {
  exerciseIndex: number;
  isBodyweight: boolean;
}) {
  const { control, watch, setValue } =
    useFormContext<TemplateFormData>();
  const { fields, append, remove } = useFieldArray({
    control,
    name: `exercises.${exerciseIndex}.sets`,
  });
  const [rpePickerSetIndex, setRpePickerSetIndex] = useState<number | null>(
    null
  );

  const sets = watch(`exercises.${exerciseIndex}.sets`);

  function cycleSetType(setIndex: number) {
    const current = sets[setIndex]?.setType ?? "working";
    const currentIdx = SET_TYPES.indexOf(
      current as (typeof SET_TYPES)[number]
    );
    const next = SET_TYPES[(currentIdx + 1) % SET_TYPES.length];
    setValue(`exercises.${exerciseIndex}.sets.${setIndex}.setType`, next, {
      shouldDirty: true,
    });
  }

  function addSet() {
    append({
      uid: uuid(),
      setNumber: fields.length + 1,
      setType: "working",
      targetWeight: null,
      targetReps: null,
      targetRpe: null,
    });
  }

  return (
    <div className="mt-3">
      {/* Header */}
      <div className="grid grid-cols-[2rem_2.5rem_1fr_1fr_3rem_2rem] items-center gap-1.5 px-1 mb-1">
        <span className="text-[10px] font-medium text-muted-foreground text-center">
          Set
        </span>
        <span className="text-[10px] font-medium text-muted-foreground text-center">
          Type
        </span>
        {!isBodyweight && (
          <span className="text-[10px] font-medium text-muted-foreground text-center">
            Weight
          </span>
        )}
        <span
          className={cn(
            "text-[10px] font-medium text-muted-foreground text-center",
            isBodyweight && "col-span-2"
          )}
        >
          Reps
        </span>
        <span className="text-[10px] font-medium text-muted-foreground text-center">
          RPE
        </span>
        <span />
      </div>

      {/* Set rows */}
      {fields.map((field, setIndex) => {
        const set = sets[setIndex];
        if (!set) return null;
        return (
          <div
            key={field.id}
            className="grid grid-cols-[2rem_2.5rem_1fr_1fr_3rem_2rem] items-center gap-1.5 px-1 py-1"
          >
            {/* Set number */}
            <span className="text-center text-xs font-mono text-muted-foreground">
              {setIndex + 1}
            </span>

            {/* Type button */}
            <button
              type="button"
              onClick={() => cycleSetType(setIndex)}
              className={cn(
                "flex h-8 w-full items-center justify-center rounded text-xs font-bold transition-colors",
                typeColors[set.setType] || "text-muted-foreground",
                typeBgColors[set.setType] || "bg-secondary",
              )}
              title={`Type: ${set.setType} (click to cycle)`}
            >
              {typeLabels[set.setType] || set.setType[0]?.toUpperCase()}
            </button>

            {/* Weight input */}
            {!isBodyweight && (
              <input
                type="number"
                value={set.targetWeight ?? ""}
                onChange={(e) => {
                  const val =
                    e.target.value === "" ? null : Number(e.target.value)
                  setValue(
                    `exercises.${exerciseIndex}.sets.${setIndex}.targetWeight`,
                    val,
                    { shouldDirty: true },
                  )
                }}
                className="h-8 w-full rounded border border-border bg-secondary px-2 text-center font-mono text-sm outline-none focus:border-primary"
                placeholder="—"
                min={0}
                step={2.5}
              />
            )}

            {/* Reps input */}
            <input
              type="number"
              value={set.targetReps ?? ""}
              onChange={(e) => {
                const val =
                  e.target.value === "" ? null : Number(e.target.value)
                setValue(
                  `exercises.${exerciseIndex}.sets.${setIndex}.targetReps`,
                  val,
                  { shouldDirty: true },
                )
              }}
              className={cn(
                "h-8 w-full rounded border border-border bg-secondary px-2 text-center font-mono text-sm outline-none focus:border-primary",
                isBodyweight && "col-span-2",
              )}
              placeholder="—"
              min={1}
            />

            {/* RPE button */}
            <div className="relative">
              <button
                type="button"
                onClick={() =>
                  setRpePickerSetIndex(
                    rpePickerSetIndex === setIndex ? null : setIndex,
                  )
                }
                className={cn(
                  "flex h-8 w-full items-center justify-center rounded border border-border text-xs font-medium transition-colors",
                  set.targetRpe
                    ? getRpeColor(set.targetRpe)
                    : "text-muted-foreground",
                  rpePickerSetIndex === setIndex && "border-primary",
                )}
              >
                {set.targetRpe ? `@${set.targetRpe}` : "RPE"}
              </button>
              {rpePickerSetIndex === setIndex && (
                <div className="absolute right-0 top-9 z-30 grid grid-cols-3 gap-1 rounded-lg border border-border bg-card p-2 shadow-lg w-[max-content]">
                  {RPE_VALUES.map((rpe) => (
                    <button
                      key={rpe}
                      type="button"
                      onClick={() => {
                        setValue(
                          `exercises.${exerciseIndex}.sets.${setIndex}.targetRpe`,
                          rpe,
                          { shouldDirty: true },
                        )
                        setRpePickerSetIndex(null)
                      }}
                      className={cn(
                        "flex h-8 w-10 items-center justify-center rounded text-xs font-medium hover:bg-secondary",
                        getRpeColor(rpe),
                        set.targetRpe === rpe &&
                          "bg-secondary ring-1 ring-primary",
                      )}
                    >
                      {rpe}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setValue(
                        `exercises.${exerciseIndex}.sets.${setIndex}.targetRpe`,
                        null,
                        { shouldDirty: true },
                      )
                      setRpePickerSetIndex(null)
                    }}
                    className="col-span-3 flex h-7 items-center justify-center rounded text-xs text-muted-foreground hover:bg-secondary"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            {/* Delete button */}
            <button
              type="button"
              onClick={() => remove(setIndex)}
              disabled={fields.length <= 1}
              className="flex h-8 w-8 items-center justify-center rounded text-muted-foreground hover:text-destructive disabled:opacity-30"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )
      })}

      {/* Add set */}
      <button
        type="button"
        onClick={addSet}
        className="mt-1.5 flex h-8 w-full items-center justify-center gap-1 rounded-lg text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
      >
        <Plus className="h-3.5 w-3.5" />
        Add Set
      </button>
    </div>
  );
}

function SortableExerciseCard({
  index,
  item,
  onRemove,
  onDuplicate,
  onToggleSuperset,
}: {
  index: number;
  item: TemplateFormData["exercises"][number];
  onRemove: () => void;
  onDuplicate: () => void;
  onToggleSuperset: () => void;
}) {
  const { register } = useFormContext<TemplateFormData>();
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.uid });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const supersetColors = [
    "border-l-blue-500",
    "border-l-green-500",
    "border-l-purple-500",
    "border-l-orange-500",
    "border-l-pink-500",
  ];

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "rounded-xl border border-border bg-card p-4 transition-shadow",
        isDragging && "shadow-xl opacity-80 z-50",
        item.supersetGroup !== null &&
          `border-l-4 ${supersetColors[((item.supersetGroup ?? 1) - 1) % supersetColors.length]}`
      )}
    >
      <div className="flex items-center gap-2 mb-1">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="flex h-10 w-10 cursor-grab items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary active:cursor-grabbing"
        >
          <GripVertical className="h-5 w-5" />
        </button>
        <div className="flex-1">
          <h4 className="font-semibold">{item.exerciseName}</h4>
          <span className="text-xs text-muted-foreground capitalize">
            {item.equipment}
            {item.sets && (
              <span className="ml-1.5 text-muted-foreground/70">
                · {item.sets.length} {item.sets.length === 1 ? "set" : "sets"}
              </span>
            )}
          </span>
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={onToggleSuperset}
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-lg transition-colors",
              item.supersetGroup !== null
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-secondary"
            )}
            title="Superset"
          >
            <Link2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary"
            title="Duplicate"
          >
            <Copy className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-destructive hover:bg-destructive/10"
            title="Remove"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Per-set rows */}
      <SetRows exerciseIndex={index} isBodyweight={item.isBodyweight} />

      {/* Rest + Notes row */}
      <div className="mt-3 grid grid-cols-[5rem_1fr] gap-3">
        <div>
          <label className="block text-[10px] font-medium text-muted-foreground mb-1">
            Rest (s)
          </label>
          <input
            type="number"
            {...register(`exercises.${index}.restSeconds`, {
              valueAsNumber: true,
            })}
            className="h-9 w-full rounded-lg border border-border bg-secondary px-2 text-center font-mono text-sm outline-none focus:border-primary"
            min={0}
            step={15}
          />
        </div>
        <div>
          <label className="block text-[10px] font-medium text-muted-foreground mb-1">
            Notes
          </label>
          <input
            type="text"
            {...register(`exercises.${index}.notes`)}
            placeholder="Optional"
            className="h-9 w-full rounded-lg border border-border bg-secondary px-3 text-sm outline-none focus:border-primary"
          />
        </div>
      </div>
    </div>
  );
}

export function TemplateBuilder({ templateId }: { templateId?: string }) {
  const router = useRouter();
  const [showExercisePicker, setShowExercisePicker] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [nextSupersetGroup, setNextSupersetGroup] = useState(1);
  const [showCreateExercise, setShowCreateExercise] = useState(false);

  const methods = useForm<TemplateFormData>({
    resolver: zodResolver(templateFormSchema),
    defaultValues: {
      name: "",
      description: "",
      exercises: [],
    },
  });

  const {
    register,
    handleSubmit,
    control,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = methods;

  const { fields, append, remove, move, insert } = useFieldArray({
    control,
    name: "exercises",
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  );

  // Load existing template
  const { data: existingTemplate } = useQuery({
    queryKey: ["template", templateId],
    queryFn: async () => {
      if (!templateId) return null;
      const res = await fetch(`/api/templates/${templateId}`);
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    enabled: !!templateId,
  });

  useEffect(() => {
    if (existingTemplate) {
      reset({
        name: existingTemplate.name,
        description: existingTemplate.description || "",
        exercises: existingTemplate.exercises.map(
          (e: {
            id: string;
            exerciseId: string;
            exercise: { name: string; equipment: string; isBodyweight: boolean };
            order: number;
            targetSets: number;
            targetWeight: number | null;
            restSeconds: number;
            supersetGroup: number | null;
            notes: string;
            sets?: {
              id: string;
              setNumber: number;
              setType: string;
              targetWeight: number | null;
              targetReps: number | null;
              targetRpe: number | null;
            }[];
          }) => ({
            uid: e.id,
            exerciseId: e.exerciseId,
            exerciseName: e.exercise.name,
            equipment: e.exercise.equipment,
            isBodyweight: e.exercise.isBodyweight ?? false,
            order: e.order,
            restSeconds: e.restSeconds ?? 90,
            supersetGroup: e.supersetGroup,
            notes: e.notes ?? "",
            sets:
              e.sets && e.sets.length > 0
                ? e.sets.map((s) => ({
                    uid: s.id,
                    setNumber: s.setNumber,
                    setType: s.setType as "warmup" | "working" | "drop" | "amrap" | "failure",
                    targetWeight: s.targetWeight,
                    targetReps: s.targetReps,
                    targetRpe: s.targetRpe,
                  }))
                : makeDefaultSets(e.targetSets || 3),
          })
        ),
      });
    }
  }, [existingTemplate, reset]);

  // Available exercises
  const { data: availableExercises = [] } = useQuery<Exercise[]>({
    queryKey: ["exercises", searchQuery],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (searchQuery) params.set("search", searchQuery);
      const res = await fetch(`/api/exercises?${params}`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    placeholderData: keepPreviousData,
  });

  const saveMutation = useMutation({
    mutationFn: async (data: TemplateFormData) => {
      const body = {
        name: data.name,
        description: data.description,
        exercises: data.exercises.map((e, i) => ({
          exerciseId: e.exerciseId,
          order: i,
          restSeconds: e.restSeconds,
          supersetGroup: e.supersetGroup,
          notes: e.notes,
          sets: e.sets.map((s, si) => ({
            setNumber: si + 1,
            setType: s.setType,
            targetWeight: s.targetWeight,
            targetReps: s.targetReps,
            targetRpe: s.targetRpe,
          })),
        })),
      };

      const url = templateId
        ? `/api/templates/${templateId}`
        : "/api/templates";
      const method = templateId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("Failed to save");
      return res.json();
    },
    onSuccess: () => router.push("/templates"),
  });

  function addExercise(exercise: Exercise) {
    append({
      uid: uuid(),
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      equipment: exercise.equipment,
      isBodyweight: exercise.isBodyweight ?? false,
      order: fields.length,
      restSeconds: 90,
      supersetGroup: null,
      notes: "",
      sets: makeDefaultSets(3),
    });
    setShowExercisePicker(false);
    setSearchQuery("");
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = fields.findIndex((f) => f.uid === active.id);
      const newIndex = fields.findIndex((f) => f.uid === over.id);
      move(oldIndex, newIndex);
    }
  }

  function duplicateExercise(index: number) {
    const current = watch(`exercises.${index}`);
    insert(index + 1, {
      ...current,
      uid: uuid(),
      sets: current.sets.map((s) => ({ ...s, uid: uuid() })),
    });
  }

  function toggleSuperset(index: number) {
    const current = watch(`exercises.${index}`);
    if (current.supersetGroup !== null) {
      setValue(`exercises.${index}.supersetGroup`, null, { shouldDirty: true });
    } else {
      const group = nextSupersetGroup;
      setNextSupersetGroup((g) => g + 1);
      setValue(`exercises.${index}.supersetGroup`, group, { shouldDirty: true });
    }
  }

  const watchedExercises = watch("exercises");

  return (
    <FormProvider {...methods}>
      <div className="mx-auto max-w-3xl p-4 md:p-6">
        <div className="mb-6 flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-secondary"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h1 className="text-xl font-bold">
            {templateId ? "Edit Template" : "New Template"}
          </h1>
        </div>

        <form
          onSubmit={handleSubmit((data) => saveMutation.mutate(data))}
          className="space-y-4"
        >
          <div>
            <label className="mb-1.5 block text-sm font-medium">
              Template Name
            </label>
            <input
              type="text"
              {...register("name")}
              className="h-12 w-full rounded-xl border border-border bg-secondary px-4 outline-none focus:border-primary"
              placeholder="e.g. Push Day, Upper Body A"
            />
            {errors.name && (
              <p className="text-xs text-destructive mt-1">
                {errors.name.message}
              </p>
            )}
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium">
              Description (optional)
            </label>
            <input
              type="text"
              {...register("description")}
              className="h-12 w-full rounded-xl border border-border bg-secondary px-4 outline-none focus:border-primary"
              placeholder="Brief description"
            />
          </div>

          {/* Exercise List with DnD */}
          <div>
            <label className="mb-2 block text-sm font-medium">Exercises</label>
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={fields.map((f) => f.uid)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-3">
                  {fields.map((field, index) => (
                    <SortableExerciseCard
                      key={field.id}
                      index={index}
                      item={watchedExercises[index] ?? field}
                      onRemove={() => remove(index)}
                      onDuplicate={() => duplicateExercise(index)}
                      onToggleSuperset={() => toggleSuperset(index)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>

            {errors.exercises?.root && (
              <p className="text-xs text-destructive mt-1">
                {errors.exercises.root.message}
              </p>
            )}
            {errors.exercises?.message && (
              <p className="text-xs text-destructive mt-1">
                {errors.exercises.message}
              </p>
            )}

            <button
              type="button"
              onClick={() => setShowExercisePicker(true)}
              className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border font-medium text-muted-foreground transition-colors hover:border-primary hover:text-primary"
            >
              <Plus className="h-5 w-5" />
              Add Exercise
            </button>
          </div>

          {/* Save */}
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            <Save className="h-5 w-5" />
            {saveMutation.isPending ? "Saving..." : "Save Template"}
          </button>
        </form>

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
                  type="button"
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
                      type="button"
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
                      type="button"
                      onClick={() => addExercise(ex)}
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

        <CreateExerciseModal
          open={showCreateExercise}
          onClose={() => setShowCreateExercise(false)}
          initialName={searchQuery}
          onCreated={(exercise) => {
            addExercise({
              id: exercise.id,
              name: exercise.name,
              category: exercise.category,
              primaryMuscles: exercise.primaryMuscles,
              equipment: exercise.equipment,
              isBodyweight: exercise.isBodyweight,
            });
            setShowCreateExercise(false);
          }}
        />
      </div>
    </FormProvider>
  );
}
