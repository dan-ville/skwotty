"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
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
import { cn } from "@/lib/utils";
import { v4 as uuid } from "uuid";
import { CreateExerciseModal } from "@/components/exercises/create-exercise-modal";

type Exercise = {
  id: string;
  name: string;
  category: string;
  primaryMuscles: string;
  equipment: string;
};

type TemplateExerciseItem = {
  uid: string;
  exerciseId: string;
  exerciseName: string;
  equipment: string;
  order: number;
  targetSets: number;
  targetRepsMin: number;
  targetRepsMax: number;
  targetWeight: number | null;
  restSeconds: number;
  supersetGroup: number | null;
  notes: string;
};

function SortableExerciseCard({
  item,
  onUpdate,
  onRemove,
  onDuplicate,
  onToggleSuperset,
  nextSupersetGroup,
}: {
  item: TemplateExerciseItem;
  onUpdate: (uid: string, updates: Partial<TemplateExerciseItem>) => void;
  onRemove: (uid: string) => void;
  onDuplicate: (uid: string) => void;
  onToggleSuperset: (uid: string) => void;
  nextSupersetGroup: number;
}) {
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
          `border-l-4 ${supersetColors[(item.supersetGroup - 1) % supersetColors.length]}`
      )}
    >
      <div className="flex items-center gap-2 mb-3">
        <button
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
          </span>
        </div>
        <div className="flex gap-1">
          <button
            onClick={() => onToggleSuperset(item.uid)}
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
            onClick={() => onDuplicate(item.uid)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary"
            title="Duplicate"
          >
            <Copy className="h-4 w-4" />
          </button>
          <button
            onClick={() => onRemove(item.uid)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-destructive hover:bg-destructive/10"
            title="Remove"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <label className="block text-[11px] font-medium text-muted-foreground mb-1">
            Sets
          </label>
          <input
            type="number"
            value={item.targetSets}
            onChange={(e) =>
              onUpdate(item.uid, {
                targetSets: parseInt(e.target.value) || 1,
              })
            }
            className="h-11 w-full rounded-lg border border-border bg-secondary px-3 text-center font-mono text-lg outline-none focus:border-primary"
            min={1}
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-muted-foreground mb-1">
            Reps (min)
          </label>
          <input
            type="number"
            value={item.targetRepsMin}
            onChange={(e) =>
              onUpdate(item.uid, {
                targetRepsMin: parseInt(e.target.value) || 1,
              })
            }
            className="h-11 w-full rounded-lg border border-border bg-secondary px-3 text-center font-mono text-lg outline-none focus:border-primary"
            min={1}
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-muted-foreground mb-1">
            Reps (max)
          </label>
          <input
            type="number"
            value={item.targetRepsMax}
            onChange={(e) =>
              onUpdate(item.uid, {
                targetRepsMax: parseInt(e.target.value) || 1,
              })
            }
            className="h-11 w-full rounded-lg border border-border bg-secondary px-3 text-center font-mono text-lg outline-none focus:border-primary"
            min={1}
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-muted-foreground mb-1">
            Rest (sec)
          </label>
          <input
            type="number"
            value={item.restSeconds}
            onChange={(e) =>
              onUpdate(item.uid, {
                restSeconds: parseInt(e.target.value) || 0,
              })
            }
            className="h-11 w-full rounded-lg border border-border bg-secondary px-3 text-center font-mono text-lg outline-none focus:border-primary"
            min={0}
            step={15}
          />
        </div>
      </div>

      <div className="mt-3">
        <input
          type="text"
          value={item.notes}
          onChange={(e) => onUpdate(item.uid, { notes: e.target.value })}
          placeholder="Notes (optional)"
          className="h-10 w-full rounded-lg border border-border bg-secondary px-3 text-sm outline-none focus:border-primary"
        />
      </div>
    </div>
  );
}

export function TemplateBuilder({ templateId }: { templateId?: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [exercises, setExercises] = useState<TemplateExerciseItem[]>([]);
  const [showExercisePicker, setShowExercisePicker] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [nextSupersetGroup, setNextSupersetGroup] = useState(1);
  const [showCreateExercise, setShowCreateExercise] = useState(false);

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
      setName(existingTemplate.name);
      setDescription(existingTemplate.description || "");
      setExercises(
        existingTemplate.exercises.map(
          (e: {
            id: string;
            exerciseId: string;
            exercise: { name: string; equipment: string };
            order: number;
            targetSets: number;
            targetRepsMin: number;
            targetRepsMax: number;
            targetWeight: number | null;
            restSeconds: number;
            supersetGroup: number | null;
            notes: string;
          }) => ({
            uid: e.id,
            exerciseId: e.exerciseId,
            exerciseName: e.exercise.name,
            equipment: e.exercise.equipment,
            order: e.order,
            targetSets: e.targetSets,
            targetRepsMin: e.targetRepsMin,
            targetRepsMax: e.targetRepsMax,
            targetWeight: e.targetWeight,
            restSeconds: e.restSeconds,
            supersetGroup: e.supersetGroup,
            notes: e.notes,
          })
        )
      );
    }
  }, [existingTemplate]);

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
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const body = {
        name,
        description,
        exercises: exercises.map((e, i) => ({
          exerciseId: e.exerciseId,
          order: i,
          targetSets: e.targetSets,
          targetRepsMin: e.targetRepsMin,
          targetRepsMax: e.targetRepsMax,
          targetWeight: e.targetWeight,
          restSeconds: e.restSeconds,
          supersetGroup: e.supersetGroup,
          notes: e.notes,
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
    setExercises((prev) => [
      ...prev,
      {
        uid: uuid(),
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        equipment: exercise.equipment,
        order: prev.length,
        targetSets: 3,
        targetRepsMin: 8,
        targetRepsMax: 12,
        targetWeight: null,
        restSeconds: 90,
        supersetGroup: null,
        notes: "",
      },
    ]);
    setShowExercisePicker(false);
    setSearchQuery("");
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setExercises((items) => {
        const oldIndex = items.findIndex((i) => i.uid === active.id);
        const newIndex = items.findIndex((i) => i.uid === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  }

  function updateExercise(
    uid: string,
    updates: Partial<TemplateExerciseItem>
  ) {
    setExercises((prev) =>
      prev.map((e) => (e.uid === uid ? { ...e, ...updates } : e))
    );
  }

  function removeExercise(uid: string) {
    setExercises((prev) => prev.filter((e) => e.uid !== uid));
  }

  function duplicateExercise(uid: string) {
    setExercises((prev) => {
      const idx = prev.findIndex((e) => e.uid === uid);
      if (idx === -1) return prev;
      const copy = { ...prev[idx], uid: uuid() };
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
  }

  function toggleSuperset(uid: string) {
    setExercises((prev) => {
      const item = prev.find((e) => e.uid === uid);
      if (!item) return prev;
      if (item.supersetGroup !== null) {
        return prev.map((e) =>
          e.uid === uid ? { ...e, supersetGroup: null } : e
        );
      }
      const group = nextSupersetGroup;
      setNextSupersetGroup((g) => g + 1);
      return prev.map((e) =>
        e.uid === uid ? { ...e, supersetGroup: group } : e
      );
    });
  }

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-6">
      <div className="mb-6 flex items-center gap-3">
        <button
          onClick={() => router.back()}
          className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-secondary"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <h1 className="text-xl font-bold">
          {templateId ? "Edit Template" : "New Template"}
        </h1>
      </div>

      <div className="space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            Template Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-12 w-full rounded-xl border border-border bg-secondary px-4 outline-none focus:border-primary"
            placeholder="e.g. Push Day, Upper Body A"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            Description (optional)
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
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
              items={exercises.map((e) => e.uid)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-3">
                {exercises.map((item) => (
                  <SortableExerciseCard
                    key={item.uid}
                    item={item}
                    onUpdate={updateExercise}
                    onRemove={removeExercise}
                    onDuplicate={duplicateExercise}
                    onToggleSuperset={toggleSuperset}
                    nextSupersetGroup={nextSupersetGroup}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>

          <button
            onClick={() => setShowExercisePicker(true)}
            className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border font-medium text-muted-foreground transition-colors hover:border-primary hover:text-primary"
          >
            <Plus className="h-5 w-5" />
            Add Exercise
          </button>
        </div>

        {/* Save */}
        <button
          onClick={() => saveMutation.mutate()}
          disabled={
            saveMutation.isPending || !name || exercises.length === 0
          }
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          <Save className="h-5 w-5" />
          {saveMutation.isPending ? "Saving..." : "Save Template"}
        </button>
      </div>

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
            <div className="overflow-y-auto p-2" style={{ maxHeight: "60dvh" }}>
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
          });
          setShowCreateExercise(false);
        }}
      />
    </div>
  );
}
