import { useQueryClient } from "@tanstack/react-query"
import { Trash2 } from "lucide-react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import { useProgramWorkouts, queryKeys } from "@/lib/api"
import { useToast } from "@/components/ui/toast"
import { WorkoutBuilder } from "@/components/workout/workout-builder"

export function BuildTab({
  workout,
  programId,
  onClose,
}: {
  workout: ProgramWorkoutListItem
  programId: string
  onClose: () => void
}) {
  const { remove, update } = useProgramWorkouts(programId)
  const { toast } = useToast()
  const queryClient = useQueryClient()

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

  function handleSave(saved: { id: string; name: string }) {
    // Refresh the program-workouts list so the day-card preview reflects the new exercises.
    queryClient.invalidateQueries({
      queryKey: queryKeys.coaching.programWorkouts(programId),
    })
    // Keep the program-workout's name in sync with the underlying template's name
    // so the calendar + drawer header don't drift after rename.
    if (saved.name && saved.name !== workout.name) {
      update.mutate({ id: workout.id, patch: { name: saved.name } })
    }
    toast("Workout saved", "success")
  }

  if (!workout.sourceBlueprintId) {
    return (
      <div className="p-4 space-y-4">
        <p className="rounded-lg border border-red-900/50 bg-red-950/30 p-3 text-sm text-red-300">
          This program workout has no underlying template — exercises cannot be
          edited. Delete and re-add it.
        </p>
        <button
          onClick={handleDelete}
          disabled={remove.isPending}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-900/50 bg-red-950/30 px-3 py-2 text-sm font-medium text-red-300 hover:bg-red-950/60 disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete workout
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <WorkoutBuilder
        key={workout.sourceBlueprintId}
        mode="template"
        workoutId={workout.sourceBlueprintId}
        onSave={handleSave}
        onClose={onClose}
      />
      <div className="border-t border-zinc-800 p-4">
        <button
          onClick={handleDelete}
          disabled={remove.isPending}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-900/50 bg-red-950/30 px-3 py-2 text-sm font-medium text-red-300 hover:bg-red-950/60 disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete workout
        </button>
      </div>
    </div>
  )
}
