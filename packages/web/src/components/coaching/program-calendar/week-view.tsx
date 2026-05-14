import type { ReactNode } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import { weekDateRange } from "@/lib/coaching/week-date-range"
import type { DensityMode } from "@/lib/coaching/use-density-mode"
import { DayCard } from "./day-card"

export function WeekView({
  weekNumber,
  totalWeeks,
  startDate,
  workouts,
  onChangeWeek,
  onOpenWorkout,
  onAddWorkout,
  readOnly = false,
  density = "expanded",
  toolbarRight,
}: {
  weekNumber: number
  totalWeeks: number
  startDate: string | null
  workouts: ProgramWorkoutListItem[]
  onChangeWeek: (week: number) => void
  onOpenWorkout: (workout: ProgramWorkoutListItem) => void
  onAddWorkout?: (dayOfWeek: number) => void
  readOnly?: boolean
  density?: DensityMode
  toolbarRight?: ReactNode
}) {
  const dates = weekDateRange(startDate, weekNumber)
  // Sort by dayOfWeek so the first-found workout per day wins (multiple-per-day is allowed but rare; later ones are dropped in this view)
  const byDay = new Map<number, ProgramWorkoutListItem>()
  for (const w of [...workouts].sort((a, b) => a.order - b.order)) {
    if (!byDay.has(w.dayOfWeek)) byDay.set(w.dayOfWeek, w)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => onChangeWeek(Math.max(1, weekNumber - 1))}
            disabled={weekNumber <= 1}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
            aria-label="Previous week"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <select
            value={weekNumber}
            onChange={(e) => onChangeWeek(Number(e.target.value))}
            className="h-8 rounded-md border border-zinc-700 bg-zinc-900 px-2 text-sm text-zinc-200 focus:outline-none focus:ring-1 focus:ring-primary"
          >
            {Array.from({ length: totalWeeks }, (_, i) => i + 1).map((w) => (
              <option key={w} value={w}>
                Week {w} of {totalWeeks}
              </option>
            ))}
          </select>
          <button
            onClick={() => onChangeWeek(Math.min(totalWeeks, weekNumber + 1))}
            disabled={weekNumber >= totalWeeks}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
            aria-label="Next week"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        {toolbarRight ? <div className="flex items-center gap-2">{toolbarRight}</div> : null}
      </div>

      {/* Cards wrap eagerly via auto-fill. Min card width and grid gap scale with density. */}
      <div
        className={
          density === "minimal"
            ? "grid gap-2 grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]"
            : density === "compact"
              ? "grid gap-3 grid-cols-[repeat(auto-fill,minmax(13rem,1fr))]"
              : "grid gap-4 grid-cols-[repeat(auto-fill,minmax(15.5rem,1fr))]"
        }
      >
        {Array.from({ length: 7 }, (_, dayOfWeek) => (
          <DayCard
            key={dayOfWeek}
            dayOfWeek={dayOfWeek}
            date={dates[dayOfWeek]}
            workout={byDay.get(dayOfWeek) ?? null}
            onOpen={onOpenWorkout}
            onAdd={onAddWorkout ? () => onAddWorkout(dayOfWeek) : undefined}
            readOnly={readOnly}
            density={density}
          />
        ))}
      </div>
    </div>
  )
}
