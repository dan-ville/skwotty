import { Link } from "@tanstack/react-router"
import { Edit2, Trash2 } from "lucide-react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import { useProgramWorkouts } from "@/lib/api"
import { useToast } from "@/components/ui/toast"

export function BuildTab({
  workout,
  programId,
  onClose,
}: {
  workout: ProgramWorkoutListItem
  programId: string
  onClose: () => void
}) {
  const { remove } = useProgramWorkouts(programId)
  const { toast } = useToast()
  const exercises = workout.exercises ?? []

  function handleDelete() {
    if (!confirm(`Delete "${workout.name}"? This cannot be undone.`)) return
    remove.mutate(workout.id, {
      onSuccess: () => {
        toast("Workout deleted", "success")
        onClose()
      },
      onError: (e) => toast(`Could not delete: ${e.message}`, "error"),
    })
  }

  return (
    <div className="p-4 space-y-4">
      {exercises.length === 0 ? (
        <p className="rounded-lg border border-dashed border-zinc-800 px-3 py-6 text-center text-sm text-muted-foreground">
          No exercises yet. Use the editor to add some.
        </p>
      ) : (
        <ul className="space-y-2">
          {exercises.map((ex, i) => (
            <li
              key={ex.id}
              className="flex items-start justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-900/60 p-3"
            >
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">#{i + 1}</p>
                <p className="truncate text-sm font-medium text-zinc-100">
                  {ex.exercise?.name ?? "Unnamed exercise"}
                </p>
                {ex.exercise?.primaryMuscles ? (
                  <p className="text-[11px] text-zinc-500">{ex.exercise.primaryMuscles}</p>
                ) : null}
              </div>
              <span className="shrink-0 text-xs text-muted-foreground">
                {ex.sets?.length ?? 0} set{(ex.sets?.length ?? 0) === 1 ? "" : "s"}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-col gap-2 border-t border-zinc-800 pt-4">
        {workout.sourceWorkoutId ? (
          <Link
            to="/templates/$id/edit"
            params={{ id: workout.sourceWorkoutId }}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Edit2 className="h-3.5 w-3.5" />
            Edit exercises
          </Link>
        ) : null}
        <button
          onClick={handleDelete}
          disabled={remove.isPending}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-900/50 bg-red-950/30 px-3 py-2 text-sm font-medium text-red-300 hover:bg-red-950/60 disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete workout
        </button>
      </div>
    </div>
  )
}
