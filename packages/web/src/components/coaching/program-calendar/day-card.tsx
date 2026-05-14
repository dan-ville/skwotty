import { Plus } from "lucide-react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import { workoutTypeColor } from "@/lib/coaching/workout-type-color"
import { formatSetsForDisplay } from "@/lib/coaching/format-sets"
import type { DensityMode } from "@/lib/coaching/use-density-mode"
import { WorkoutTypeBadge } from "../shared/workout-type-badge"

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

function formatDateLabel(date: Date | null, dayOfWeek: number): string {
  if (!date) return WEEKDAY_SHORT[dayOfWeek]
  const month = date.toLocaleString("en-US", { month: "short", timeZone: "UTC" })
  const day = date.getUTCDate()
  return `${WEEKDAY_SHORT[dayOfWeek]} · ${month} ${day}`
}

// Density-driven tokens — keeps the per-mode delta in one place.
// Cards use `min-h-X` + `h-full` so grid `align-items: stretch` (default) makes
// every cell in a row match the tallest card's height.
const TOKENS: Record<DensityMode, {
  cardPadding: string
  minHeight: string
  emptyMinHeight: string
  barWidth: string
  headerGap: string
  dateLabel: string
  workoutName: string
  exerciseListGap: string
  exerciseListSpacing: string
  exerciseText: string
  setText: string
}> = {
  minimal: {
    cardPadding: "p-3",
    minHeight: "min-h-[5rem]",
    emptyMinHeight: "min-h-[5rem]",
    barWidth: "w-1",
    headerGap: "gap-2",
    dateLabel: "text-[11px]",
    workoutName: "text-sm font-semibold",
    exerciseListGap: "mt-2",
    exerciseListSpacing: "space-y-0.5",
    exerciseText: "text-[11px]",
    setText: "text-[10px]",
  },
  compact: {
    cardPadding: "p-4",
    minHeight: "min-h-[10rem]",
    emptyMinHeight: "min-h-[6rem]",
    barWidth: "w-1",
    headerGap: "gap-2",
    dateLabel: "text-xs",
    workoutName: "text-base font-semibold",
    exerciseListGap: "mt-3",
    exerciseListSpacing: "space-y-1",
    exerciseText: "text-[13px]",
    setText: "text-[11px]",
  },
  expanded: {
    cardPadding: "p-5",
    minHeight: "min-h-[22rem]",
    emptyMinHeight: "min-h-[8rem]",
    barWidth: "w-1.5",
    headerGap: "gap-3",
    dateLabel: "text-xs",
    workoutName: "text-lg font-bold leading-tight",
    exerciseListGap: "mt-5",
    exerciseListSpacing: "space-y-2.5",
    exerciseText: "text-sm",
    setText: "text-xs",
  },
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
  const t = TOKENS[density]

  if (!workout) {
    if (readOnly) {
      return (
        <div className={`flex h-full ${t.emptyMinHeight} w-full flex-col items-start justify-between rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 ${t.cardPadding} text-left`}>
          <span className={`${t.dateLabel} font-medium text-muted-foreground`}>
            {formatDateLabel(date, dayOfWeek)}
          </span>
          <span className={`${t.exerciseText} italic text-zinc-600`}>Rest day</span>
        </div>
      )
    }
    return (
      <button
        onClick={onAdd}
        className={`group flex h-full ${t.emptyMinHeight} w-full flex-col items-start justify-between rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 ${t.cardPadding} text-left transition hover:border-zinc-700 hover:bg-zinc-900/60`}
      >
        <span className={`${t.dateLabel} font-medium text-muted-foreground`}>
          {formatDateLabel(date, dayOfWeek)}
        </span>
        <span className={`inline-flex items-center gap-1 ${t.exerciseText} text-muted-foreground group-hover:text-zinc-300`}>
          <Plus className="h-4 w-4" />
          Add workout
        </span>
      </button>
    )
  }

  const colors = workoutTypeColor(workout.workoutType)
  const exercises = workout.exercises ?? []

  return (
    <button
      onClick={() => onOpen(workout)}
      className={`relative flex h-full ${t.minHeight} w-full flex-col items-stretch overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/80 ${t.cardPadding} text-left transition hover:border-zinc-700 hover:bg-zinc-900`}
    >
      <div className={`absolute left-0 top-0 h-full ${t.barWidth} ${colors.bar}`} aria-hidden />
      <div className={`ml-2 flex items-start justify-between ${t.headerGap}`}>
        <div className="min-w-0 flex-1">
          <p className={`${t.dateLabel} font-medium uppercase tracking-wide text-muted-foreground`}>
            {formatDateLabel(date, dayOfWeek)}
          </p>
          <p className={`mt-0.5 truncate ${t.workoutName} text-zinc-100`}>{workout.name}</p>
          {density === "expanded" ? (
            <div className="mt-2">
              <WorkoutTypeBadge type={workout.workoutType} />
            </div>
          ) : null}
        </div>
      </div>

      {density !== "minimal" && exercises.length === 0 ? (
        <p className={`ml-2 ${t.exerciseListGap} ${t.exerciseText} italic text-zinc-500`}>
          No exercises yet
        </p>
      ) : null}

      {density === "compact" && exercises.length > 0 ? (
        <ul className={`ml-2 ${t.exerciseListGap} ${t.exerciseListSpacing} ${t.exerciseText} text-muted-foreground`}>
          {exercises.map((ex) => (
            <li key={ex.id} className="truncate">
              {ex.exercise?.name ?? "Unnamed exercise"}
            </li>
          ))}
        </ul>
      ) : null}

      {density === "expanded" && exercises.length > 0 ? (
        <ul className={`ml-2 ${t.exerciseListGap} ${t.exerciseListSpacing}`}>
          {exercises.map((ex) => {
            const sets = formatSetsForDisplay(ex.sets ?? [])
            return (
              <li key={ex.id} className="flex items-baseline justify-between gap-3">
                <span className={`min-w-0 truncate ${t.exerciseText} font-medium text-zinc-200`}>
                  {ex.exercise?.name ?? "Unnamed exercise"}
                </span>
                {sets ? (
                  <span className={`shrink-0 font-mono ${t.setText} text-zinc-400`}>{sets}</span>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}
    </button>
  )
}
