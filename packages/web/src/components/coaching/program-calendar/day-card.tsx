import { Plus } from "lucide-react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import { workoutTypeColor } from "@/lib/coaching/workout-type-color"

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

function formatDateLabel(date: Date | null, dayOfWeek: number): string {
  if (!date) return WEEKDAY_SHORT[dayOfWeek]
  const month = date.toLocaleString("en-US", { month: "short", timeZone: "UTC" })
  const day = date.getUTCDate()
  return `${WEEKDAY_SHORT[dayOfWeek]} · ${month} ${day}`
}

export function DayCard({
  dayOfWeek,
  date,
  workout,
  onOpen,
  onAdd,
  readOnly = false,
}: {
  dayOfWeek: number
  date: Date | null
  workout: ProgramWorkoutListItem | null
  onOpen: (workout: ProgramWorkoutListItem) => void
  onAdd?: () => void
  readOnly?: boolean
}) {
  if (!workout) {
    if (readOnly) {
      return (
        <div className="flex h-32 w-full flex-col items-start justify-between rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 p-3 text-left">
          <span className="text-xs font-medium text-muted-foreground">
            {formatDateLabel(date, dayOfWeek)}
          </span>
          <span className="text-xs italic text-zinc-600">Rest day</span>
        </div>
      )
    }
    return (
      <button
        onClick={onAdd}
        className="group flex h-32 w-full flex-col items-start justify-between rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 p-3 text-left transition hover:border-zinc-700 hover:bg-zinc-900/60"
      >
        <span className="text-xs font-medium text-muted-foreground">
          {formatDateLabel(date, dayOfWeek)}
        </span>
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground group-hover:text-zinc-300">
          <Plus className="h-3.5 w-3.5" />
          Add workout
        </span>
      </button>
    )
  }

  const colors = workoutTypeColor(workout.workoutType)
  const exercises = workout.exercises ?? []
  const top = exercises.slice(0, 2)
  const overflow = Math.max(0, exercises.length - top.length)
  const setCount = exercises.reduce((sum, e) => sum + (e.sets?.length ?? 0), 0)

  return (
    <button
      onClick={() => onOpen(workout)}
      className="relative flex h-32 w-full flex-col items-stretch overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/80 p-3 text-left transition hover:border-zinc-700 hover:bg-zinc-900"
    >
      <div className={`absolute left-0 top-0 h-full w-1 ${colors.bar}`} aria-hidden />
      <div className="ml-1 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {formatDateLabel(date, dayOfWeek)}
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold text-zinc-100">{workout.name}</p>
        </div>
      </div>
      <div className="ml-1 mt-2 flex-1 space-y-0.5 overflow-hidden text-[11px] text-muted-foreground">
        {top.map((ex) => (
          <p key={ex.id} className="truncate">{ex.exercise?.name ?? "Unnamed exercise"}</p>
        ))}
        {overflow > 0 ? <p className="text-zinc-500">+{overflow} more</p> : null}
        {exercises.length === 0 ? <p className="italic text-zinc-500">No exercises yet</p> : null}
      </div>
      <p className="ml-1 mt-1 text-[10px] uppercase tracking-wide text-zinc-500">
        {colors.label} · {setCount} set{setCount === 1 ? "" : "s"}
      </p>
    </button>
  )
}
