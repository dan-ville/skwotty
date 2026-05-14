import type { ReactNode } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import { weekDateRange } from "@/lib/coaching/week-date-range"
import type { DensityMode } from "@/lib/coaching/use-density-mode"
import { DayCard } from "./day-card"

// Renders 1 or 2 consecutive program weeks. Each week gets its own subheader so
// the boundary is visually clear when weekSpan > 1.
export function WeekView({
  weekNumber,
  totalWeeks,
  weekSpan = 1,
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
  weekSpan?: 1 | 2
  startDate: string | null
  workouts: ProgramWorkoutListItem[]
  onChangeWeek: (week: number) => void
  onOpenWorkout: (workout: ProgramWorkoutListItem) => void
  onAddWorkout?: (weekNumber: number, dayOfWeek: number) => void
  readOnly?: boolean
  density?: DensityMode
  toolbarRight?: ReactNode
}) {
  const lastWeek = Math.min(weekNumber + weekSpan - 1, totalWeeks)
  const visibleWeeks = Array.from(
    { length: lastWeek - weekNumber + 1 },
    (_, i) => weekNumber + i,
  )

  // Group workouts by (week, day) — first-by-order wins per day
  const byWeekDay = new Map<string, ProgramWorkoutListItem>()
  for (const w of [...workouts].sort((a, b) => a.order - b.order)) {
    const key = `${w.weekNumber}-${w.dayOfWeek}`
    if (!byWeekDay.has(key)) byWeekDay.set(key, w)
  }

  const gridClass =
    density === "minimal"
      ? "grid gap-2 grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]"
      : density === "compact"
        ? "grid gap-3 grid-cols-[repeat(auto-fill,minmax(13rem,1fr))]"
        : "grid gap-4 grid-cols-[repeat(auto-fill,minmax(15.5rem,1fr))]"

  const navLabel =
    weekSpan === 1
      ? `Week ${weekNumber} of ${totalWeeks}`
      : `Weeks ${weekNumber}–${lastWeek} of ${totalWeeks}`

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => onChangeWeek(Math.max(1, weekNumber - 1))}
            disabled={weekNumber <= 1}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
            aria-label="Previous"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          {weekSpan === 1 ? (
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
          ) : (
            <span className="inline-flex h-8 items-center rounded-md border border-zinc-700 bg-zinc-900 px-3 text-sm text-zinc-200">
              {navLabel}
            </span>
          )}
          <button
            onClick={() => onChangeWeek(Math.min(totalWeeks, weekNumber + 1))}
            disabled={weekNumber >= totalWeeks}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
            aria-label="Next"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        {toolbarRight ? <div className="flex items-center gap-2">{toolbarRight}</div> : null}
      </div>

      {visibleWeeks.map((wk) => {
        const dates = weekDateRange(startDate, wk)
        return (
          <div key={wk} className="space-y-2">
            {weekSpan > 1 ? (
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Week {wk}
              </h4>
            ) : null}
            <div className={gridClass}>
              {Array.from({ length: 7 }, (_, dayOfWeek) => (
                <DayCard
                  key={dayOfWeek}
                  dayOfWeek={dayOfWeek}
                  date={dates[dayOfWeek]}
                  workout={byWeekDay.get(`${wk}-${dayOfWeek}`) ?? null}
                  onOpen={onOpenWorkout}
                  onAdd={onAddWorkout ? () => onAddWorkout(wk, dayOfWeek) : undefined}
                  readOnly={readOnly}
                  density={density}
                />
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
