"use client";

import { useQuery, useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Plus, ClipboardList, Zap } from "lucide-react";

type Template = {
  id: string;
  name: string;
  description: string;
  exercises: { exercise: { name: string } }[];
};

export default function NewWorkoutPage() {
  const router = useRouter();

  const { data: templates = [] } = useQuery<Template[]>({
    queryKey: ["templates"],
    queryFn: async () => {
      const res = await fetch("/api/templates");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  const startEmpty = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/workouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Quick Workout" }),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: (workout) => router.push(`/workout/${workout.id}/live`),
  });

  const startFromTemplate = useMutation({
    mutationFn: async (templateId: string) => {
      const res = await fetch("/api/workouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId }),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: (workout) => router.push(`/workout/${workout.id}/live`),
  });

  return (
    <div className="mx-auto max-w-2xl p-4 md:p-6">
      <h1 className="mb-6 text-2xl font-bold">Start Workout</h1>

      {/* Quick Start */}
      <button
        onClick={() => startEmpty.mutate()}
        disabled={startEmpty.isPending}
        className="mb-6 flex w-full items-center gap-4 rounded-xl bg-primary p-5 text-left transition-colors hover:bg-primary/90 disabled:opacity-50"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
          <Zap className="h-6 w-6 text-white" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-white">Empty Workout</h2>
          <p className="text-sm text-white/70">
            Start from scratch and add exercises as you go
          </p>
        </div>
      </button>

      {/* Templates */}
      {templates.length > 0 && (
        <div>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
            <ClipboardList className="h-5 w-5 text-muted-foreground" />
            From Template
          </h2>
          <div className="space-y-3">
            {templates.map((template) => (
              <button
                key={template.id}
                onClick={() => startFromTemplate.mutate(template.id)}
                disabled={startFromTemplate.isPending}
                className="w-full rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-primary/30 disabled:opacity-50"
              >
                <h3 className="font-semibold">{template.name}</h3>
                {template.description && (
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {template.description}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                  {template.exercises.map((ex, i) => (
                    <span
                      key={i}
                      className="rounded bg-secondary px-2 py-0.5 text-xs text-secondary-foreground"
                    >
                      {ex.exercise.name}
                    </span>
                  ))}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {templates.length === 0 && (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <ClipboardList className="mx-auto mb-3 h-10 w-10 text-muted-foreground/30" />
          <h3 className="font-semibold">No templates yet</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Create workout templates to quickly start your routines
          </p>
          <button
            onClick={() => router.push("/templates/new")}
            className="mt-3 inline-flex h-10 items-center gap-2 rounded-lg bg-secondary px-4 text-sm font-medium"
          >
            <Plus className="h-4 w-4" />
            Create Template
          </button>
        </div>
      )}
    </div>
  );
}
