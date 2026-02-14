"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { cn, getMuscleGroups, getEquipmentTypes } from "@/lib/utils";

type CreatedExercise = {
  id: string;
  name: string;
  category: string;
  primaryMuscles: string;
  secondaryMuscles: string;
  equipment: string;
  instructions: string;
  isCustom: boolean;
  isBodyweight: boolean;
};

const defaultForm = {
  name: "",
  category: "compound" as string,
  primaryMuscles: [] as string[],
  secondaryMuscles: [] as string[],
  equipment: "barbell" as string,
  instructions: "",
  isBodyweight: false,
};

interface CreateExerciseModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (exercise: CreatedExercise) => void;
  initialName?: string;
}

export function CreateExerciseModal({
  open,
  onClose,
  onCreated,
  initialName = "",
}: CreateExerciseModalProps) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ ...defaultForm, name: initialName });

  const muscleGroups = getMuscleGroups();
  const equipmentTypes = getEquipmentTypes();

  const createMutation = useMutation({
    mutationFn: async (data: typeof defaultForm) => {
      const res = await fetch("/api/exercises", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to create");
      return res.json() as Promise<CreatedExercise>;
    },
    onSuccess: (exercise) => {
      queryClient.invalidateQueries({ queryKey: ["exercises"] });
      setForm({ ...defaultForm });
      onCreated?.(exercise);
      onClose();
    },
  });

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 md:items-center">
      <div className="max-h-[85dvh] w-full overflow-y-auto rounded-t-2xl bg-card p-6 md:max-w-lg md:rounded-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">Create Exercise</h2>
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-secondary"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate(form);
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1.5 block text-sm font-medium">Name</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="h-12 w-full rounded-xl border border-border bg-secondary px-4 outline-none focus:border-primary"
              placeholder="e.g. Barbell Back Squat"
              autoFocus
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium">
              Category
            </label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="h-12 w-full rounded-xl border border-border bg-secondary px-4 outline-none focus:border-primary"
            >
              <option value="compound">Compound</option>
              <option value="isolation">Isolation</option>
              <option value="cardio">Cardio</option>
              <option value="bodyweight">Bodyweight</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium">
              Equipment
            </label>
            <select
              value={form.equipment}
              onChange={(e) => setForm({ ...form, equipment: e.target.value })}
              className="h-12 w-full rounded-xl border border-border bg-secondary px-4 outline-none focus:border-primary"
            >
              {equipmentTypes.map((eq) => (
                <option key={eq} value={eq}>
                  {eq.charAt(0).toUpperCase() + eq.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium">
              Primary Muscles
            </label>
            <div className="flex flex-wrap gap-2">
              {muscleGroups.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    const current = form.primaryMuscles;
                    setForm({
                      ...form,
                      primaryMuscles: current.includes(m)
                        ? current.filter((x) => x !== m)
                        : [...current, m],
                    });
                  }}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                    form.primaryMuscles.includes(m)
                      ? "bg-primary text-white"
                      : "bg-secondary text-secondary-foreground"
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium">
              Instructions (optional)
            </label>
            <textarea
              value={form.instructions}
              onChange={(e) =>
                setForm({ ...form, instructions: e.target.value })
              }
              className="min-h-[80px] w-full rounded-xl border border-border bg-secondary p-4 outline-none focus:border-primary"
              placeholder="Describe the movement..."
            />
          </div>

          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={form.isBodyweight}
              onChange={(e) =>
                setForm({ ...form, isBodyweight: e.target.checked })
              }
              className="h-5 w-5 rounded border-border accent-primary"
            />
            <span className="text-sm font-medium">
              Bodyweight exercise (no external weight)
            </span>
          </label>

          <button
            type="submit"
            disabled={
              createMutation.isPending ||
              !form.name ||
              form.primaryMuscles.length === 0
            }
            className="flex h-12 w-full items-center justify-center rounded-xl bg-primary font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            {createMutation.isPending ? "Creating..." : "Create Exercise"}
          </button>
        </form>
      </div>
    </div>
  );
}
