"use client";

import { useRouter } from "next/navigation";
import { Plus, ClipboardList, Zap, CalendarClock } from "lucide-react";
import { useWorkouts, useTemplates } from "@/lib/api";

export default function NewWorkoutPage() {
  const router = useRouter();

  const { data: templates } = useTemplates();
  const { create: startEmpty, plan: planEmpty } = useWorkouts();
  const { startWorkout: startFromTemplate } = useTemplates();

  return (
    <div className="mx-auto max-w-2xl p-4 md:p-6">
      <h1 className="mb-6 text-2xl font-bold">Start Workout</h1>

      {/* Quick Start */}
      <button
        onClick={() => startEmpty.mutate({ name: "Quick Workout" })}
        disabled={startEmpty.isPending}
        className="mb-3 flex w-full items-center gap-4 rounded-xl bg-primary p-5 text-left transition-colors hover:bg-primary/90 disabled:opacity-50"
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

      {/* Plan Workout */}
      <button
        onClick={() => planEmpty.mutate({ name: "Planned Workout" })}
        disabled={planEmpty.isPending}
        className="mb-6 flex w-full items-center gap-4 rounded-xl border border-border bg-card p-5 text-left transition-colors hover:border-primary/30 disabled:opacity-50"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary">
          <CalendarClock className="h-6 w-6 text-muted-foreground" />
        </div>
        <div>
          <h2 className="text-lg font-bold">Plan Workout</h2>
          <p className="text-sm text-muted-foreground">
            Build a workout now, start it later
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
              <div
                key={template.id}
                className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/30"
              >
                <button
                  onClick={() => startFromTemplate.mutate(template.id)}
                  disabled={startFromTemplate.isPending}
                  className="w-full text-left disabled:opacity-50"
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
                <div className="mt-3 flex items-center gap-3 border-t border-border pt-3">
                  <button
                    onClick={() => planEmpty.mutate({ name: template.name, templateId: template.id })}
                    disabled={planEmpty.isPending}
                    className="text-xs font-medium text-muted-foreground transition-colors hover:text-primary disabled:opacity-50"
                  >
                    Plan for later
                  </button>
                </div>
              </div>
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
