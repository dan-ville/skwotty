import { Plus } from "lucide-react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import { workoutTypeColor } from "@/lib/coaching/workout-type-color"
import { formatSetsForDisplay } from "@/lib/coaching/format-sets"
import type { DensityMode } from "@/lib/coaching/use-density-mode"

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
  density = "expanded",
}: {
  dayOfWeek: number
  date: Date | null
  workout: ProgramWorkoutListItem | null
  onOpen: (workout: ProgramWorkoutListItem) => void
  onAdd?: () => void
  readOnly?: boolean
  density?: DensityMode
}) {
  // Empty days — minimal mode shrinks the empty card too so the grid stays tidy.
  const emptyHeight = density === "minimal" ? "h-20" : "h-32"

  if (!workout) {
    if (readOnly) {
      return (
        <div className={`flex ${emptyHeight} w-full flex-col items-start justify-between rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 p-3 text-left`}>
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
        className={`group flex ${emptyHeight} w-full flex-col items-start justify-between rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 p-3 text-left transition hover:border-zinc-700 hover:bg-zinc-900/60`}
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

  // Variable-height card. Minimal stays compact; others grow with content.
  const minHeightClass = density === "minimal" ? "min-h-[5rem]" : "min-h-[8rem]"

  return (
    <button
      onClick={() => onOpen(workout)}
      className={`relative flex ${minHeightClass} w-full flex-col items-stretch overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/80 p-3 text-left transition hover:border-zinc-700 hover:bg-zinc-900`}
    >
      <div className={`absolute left-0 top-0 h-full w-1 ${colors.bar}`} aria-hidden />
      <div className="ml-1 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {formatDateLabel(date, dayOfWeek)}
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold text-zinc-100">{workout.name}</p>
        </div>
      </div>

      {density !== "minimal" && exercises.length === 0 ? (
        <p className="ml-1 mt-2 text-[11px] italic text-zinc-500">No exercises yet</p>
      ) : null}

      {density === "compact" && exercises.length > 0 ? (
        <ul className="ml-1 mt-2 space-y-0.5 text-[11px] text-muted-foreground">
          {exercises.map((ex) => (
            <li key={ex.id} className="truncate">
              {ex.exercise?.name ?? "Unnamed exercise"}
            </li>
          ))}
        </ul>
      ) : null}

      {density === "expanded" && exercises.length > 0 ? (
        <ul className="ml-1 mt-2 space-y-0.5 text-[11px] text-muted-foreground">
          {exercises.map((ex) => {
            const sets = formatSetsForDisplay(ex.sets ?? [])
            return (
              <li key={ex.id} className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 truncate text-zinc-300">
                  {ex.exercise?.name ?? "Unnamed exercise"}
                </span>
                {sets ? (
                  <span className="shrink-0 font-mono text-[10px] text-zinc-500">{sets}</span>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}
    </button>
  )
}
