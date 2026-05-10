import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { Plus, ClipboardList, Zap, CalendarClock, Pencil, Play, ClipboardPenLine, RotateCcw } from "lucide-react"
import { useWorkouts, useTemplates } from "@/lib/api"

export const Route = createFileRoute("/_app/workout/new")({
  component: NewWorkoutPage,
})

function NewWorkoutPage() {
  const navigate = useNavigate()

  const { data: templates } = useTemplates()
  const { data: workouts, create: startEmpty, plan: planEmpty, start, log: logEmpty } = useWorkouts()
  const { startWorkout: startFromTemplate } = useTemplates()

  const plannedWorkouts = workouts.filter((w) => w.status === "planned")
  const activeWorkout = workouts.find((w) => w.status === "in_progress")

  return (
    <div className="mx-auto max-w-2xl p-4 md:p-6">
      <h1 className="mb-6 text-2xl font-bold">Start Workout</h1>

      {/* Resume / Quick Start */}
      {activeWorkout ? (
        <button
          onClick={() => navigate({ to: "/workout/$id/live", params: { id: activeWorkout.id } })}
          className="mb-3 flex w-full items-center gap-4 rounded-xl bg-amber-500 p-5 text-left transition-colors hover:bg-amber-400"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
            <RotateCcw className="h-6 w-6 text-white" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-bold text-white">Resume Workout</h2>
            <p className="text-sm text-white/70">
              {activeWorkout.name} — {activeWorkout.exercises.length} exercise{activeWorkout.exercises.length !== 1 ? "s" : ""}
            </p>
          </div>
        </button>
      ) : (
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
      )}

      {/* Plan Workout */}
      <button
        onClick={() => planEmpty.mutate({ name: "Planned Workout" })}
        disabled={planEmpty.isPending}
        className="mb-3 flex w-full items-center gap-4 rounded-xl border border-border bg-card p-5 text-left transition-colors hover:border-primary/30 disabled:opacity-50"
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

      {/* Log Workout */}
      <button
        onClick={() => logEmpty.mutate({ name: "Logged Workout" })}
        disabled={logEmpty.isPending}
        className="mb-6 flex w-full items-center gap-4 rounded-xl border border-border bg-card p-5 text-left transition-colors hover:border-primary/30 disabled:opacity-50"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary">
          <ClipboardPenLine className="h-6 w-6 text-muted-foreground" />
        </div>
        <div>
          <h2 className="text-lg font-bold">Log Workout</h2>
          <p className="text-sm text-muted-foreground">
            Record a workout you already completed
          </p>
        </div>
      </button>

      {/* Planned Workouts */}
      {plannedWorkouts.length > 0 && (
        <div className="mb-6">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
            <CalendarClock className="h-5 w-5 text-muted-foreground" />
            Planned Workouts
          </h2>
          <div className="space-y-2">
            {plannedWorkouts.map((pw) => (
              <div
                key={pw.id}
                className="flex items-center gap-3 rounded-xl border border-border bg-card p-4"
              >
                <div className="flex-1">
                  <h3 className="font-semibold">{pw.name}</h3>
                  <p className="text-xs text-muted-foreground">
                    {pw.exercises.length} exercise{pw.exercises.length !== 1 ? "s" : ""}
                  </p>
                </div>
                <button
                  onClick={() => navigate({ to: "/workout/$id/edit", params: { id: pw.id } })}
                  className="flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  onClick={() => start.mutate(pw.id)}
                  disabled={start.isPending || !!activeWorkout}
                  className="flex h-9 items-center gap-1.5 rounded-lg bg-green-600 px-3 text-sm font-semibold text-white transition-colors hover:bg-green-500 disabled:opacity-50"
                  title={activeWorkout ? "Finish your active workout first" : undefined}
                >
                  <Play className="h-3.5 w-3.5" />
                  Start
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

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
                  disabled={startFromTemplate.isPending || !!activeWorkout}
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
                    onClick={() => planEmpty.mutate({ name: template.name, sourceWorkoutId: template.id })}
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
            onClick={() => navigate({ to: "/templates/new" })}
            className="mt-3 inline-flex h-10 items-center gap-2 rounded-lg bg-secondary px-4 text-sm font-medium"
          >
            <Plus className="h-4 w-4" />
            Create Template
          </button>
        </div>
      )}
    </div>
  )
}
