import { Link } from "@tanstack/react-router"
import { Edit2, Trash2 } from "lucide-react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import { useProgramWorkouts } from "@/lib/api"
import { useToast } from "@/components/ui/toast"

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

const TYPE_COLORS: Record<string, string> = {
  strength: "border-blue-500/40 bg-blue-500/10 text-blue-300",
  cardio: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  mobility: "border-purple-500/40 bg-purple-500/10 text-purple-300",
  conditioning: "border-orange-500/40 bg-orange-500/10 text-orange-300",
  other: "border-zinc-500/40 bg-zinc-500/10 text-zinc-300",
}

export function ProgramWorkoutRow({
  workout,
  programId,
}: {
  workout: ProgramWorkoutListItem
  programId: string
}) {
  const { remove } = useProgramWorkouts(programId)
  const { toast } = useToast()
  const typeClass = TYPE_COLORS[workout.workoutType] ?? TYPE_COLORS.other
  const exerciseCount = workout.exercises?.length ?? 0

  function handleDelete() {
    if (!confirm(`Delete "${workout.name}" from week ${workout.weekNumber}?`)) return
    remove.mutate(workout.id, {
      onSuccess: () => toast("Workout deleted", "success"),
      onError: (e) => toast(`Could not delete: ${e.message}`, "error"),
    })
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-900/50 p-3">
      <div className="flex items-center gap-3 min-w-0">
        <span className={`inline-flex h-7 w-12 items-center justify-center rounded-md border text-[11px] font-medium ${typeClass}`}>
          {DAYS[workout.dayOfWeek]}
        </span>
        <div className="min-w-0">
          <p className="truncate font-medium text-zinc-100">{workout.name}</p>
          <p className="text-xs text-muted-foreground">
            {workout.workoutType} · {exerciseCount} exercise{exerciseCount === 1 ? "" : "s"}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-1">
        {workout.sourceWorkoutId ? (
          <Link
            to="/templates/$id/edit"
            params={{ id: workout.sourceWorkoutId }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
            aria-label="Edit exercises"
          >
            <Edit2 className="h-3.5 w-3.5" />
          </Link>
        ) : null}
        <button
          onClick={handleDelete}
          disabled={remove.isPending}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-red-900/50 bg-red-950/30 text-red-300 hover:bg-red-950/60 disabled:opacity-50"
          aria-label="Delete workout"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}
