import { createFileRoute, useNavigate } from "@tanstack/react-router"
import {
  Plus,
  ClipboardList,
  Trash2,
  Play,
  ChevronRight,
} from "lucide-react"
import { useTemplates, useWorkouts } from "@/lib/api"

export const Route = createFileRoute("/_app/templates")({
  component: TemplatesPage,
})

function TemplatesPage() {
  const navigate = useNavigate()
  const { data: templates, isLoading, remove: deleteMutation, startWorkout: startFromTemplate } = useTemplates()
  const { data: workouts } = useWorkouts()
  const hasActiveWorkout = workouts.some((w) => w.status === "in_progress")

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Templates</h1>
          <p className="text-sm text-muted-foreground">
            Save and reuse your workout routines
          </p>
        </div>
        <button
          onClick={() => navigate({ to: "/templates/new" })}
          className="flex h-11 items-center gap-2 rounded-xl bg-primary px-4 font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <Plus className="h-5 w-5" />
          <span className="hidden sm:inline">New Template</span>
        </button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : templates.length === 0 ? (
        <div className="flex flex-col items-center py-16 text-center">
          <ClipboardList className="mb-4 h-12 w-12 text-muted-foreground/30" />
          <h3 className="text-lg font-semibold">No templates yet</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Create a template to quickly start your favorite workouts
          </p>
          <button
            onClick={() => navigate({ to: "/templates/new" })}
            className="mt-4 flex h-11 items-center gap-2 rounded-xl bg-primary px-6 font-medium text-primary-foreground"
          >
            <Plus className="h-5 w-5" />
            Create Template
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {templates.map((template) => (
            <div
              key={template.id}
              className="rounded-xl border border-border bg-card p-4"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <h3 className="font-semibold">{template.name}</h3>
                  {template.description && (
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {template.description}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-3 flex gap-2">
                <button
                  onClick={() => startFromTemplate.mutate(template.id)}
                  disabled={startFromTemplate.isPending || hasActiveWorkout}
                  className="flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-primary font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
                  title={hasActiveWorkout ? "Finish your active workout first" : undefined}
                >
                  <Play className="h-4 w-4" />
                  {hasActiveWorkout ? "Workout in Progress" : "Start Workout"}
                </button>
                <button
                  onClick={() => navigate({ to: "/templates/$id/edit", params: { id: template.id } })}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-border hover:bg-secondary"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  onClick={() => {
                    if (confirm("Delete this template?"))
                      deleteMutation.mutate(template.id)
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-border text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
