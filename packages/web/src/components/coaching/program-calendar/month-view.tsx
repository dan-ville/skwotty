import type { ReactNode } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import type { DensityMode } from "@/lib/coaching/use-density-mode"
import { monthGridDates, programWeekDayForDate } from "@/lib/coaching/month-grid"
import { DayCard } from "./day-card"

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]

export function MonthView({
  year,
  month, // 1-indexed
  totalWeeks,
  startDate,
  workouts,
  onChangeMonth,
  onOpenWorkout,
  onAddWorkout,
  readOnly = false,
  density = "expanded",
  toolbarRight,
}: {
  year: number
  month: number
  totalWeeks: number
  startDate: string | null
  workouts: ProgramWorkoutListItem[]
  onChangeMonth: (year: number, month: number) => void
  onOpenWorkout: (workout: ProgramWorkoutListItem) => void
  onAddWorkout?: (weekNumber: number, dayOfWeek: number) => void
  readOnly?: boolean
  density?: DensityMode
  toolbarRight?: ReactNode
}) {
  // Only render in-month days. The grid auto-flows by card width — no calendar
  // column alignment — so leading/trailing month padding would just be visual noise.
  const inMonthCells = monthGridDates(year, month).filter((c) => c.inMonth)

  // (week-day) → workout, first-by-order wins
  const byWeekDay = new Map<string, ProgramWorkoutListItem>()
  for (const w of [...workouts].sort((a, b) => a.order - b.order)) {
    const key = `${w.weekNumber}-${w.dayOfWeek}`
    if (!byWeekDay.has(key)) byWeekDay.set(key, w)
  }

  function handlePrev() {
    if (month === 1) onChangeMonth(year - 1, 12)
    else onChangeMonth(year, month - 1)
  }
  function handleNext() {
    if (month === 12) onChangeMonth(year + 1, 1)
    else onChangeMonth(year, month + 1)
  }

  // Single column below md; auto-fill grid at md+ with density-specific card widths
  // (matches WeekView so card sizing is consistent across view modes).
  const gridClass =
    density === "minimal"
      ? "grid grid-cols-1 gap-2 md:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]"
      : density === "compact"
        ? "grid grid-cols-1 gap-3 md:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))]"
        : "grid grid-cols-1 gap-4 md:grid-cols-[repeat(auto-fill,minmax(15.5rem,1fr))]"

  const inProgramCells = inMonthCells.filter(
    (c) => programWeekDayForDate(c.date, startDate, totalWeeks) !== null,
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            onClick={handlePrev}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="inline-flex h-8 items-center rounded-md border border-zinc-700 bg-zinc-900 px-3 text-sm text-zinc-200">
            {MONTH_NAMES[month - 1]} {year}
          </span>
          <button
            onClick={handleNext}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        {toolbarRight ? <div className="flex items-center gap-2">{toolbarRight}</div> : null}
      </div>

      {inProgramCells.length === 0 ? (
        <div className="rounded-lg border border-dashed border-zinc-800 p-6 text-center text-sm text-muted-foreground">
          No program days in {MONTH_NAMES[month - 1]} {year}.
        </div>
      ) : (
        <div className={gridClass}>
          {inMonthCells.map((cell, i) => {
            const map = programWeekDayForDate(cell.date, startDate, totalWeeks)
            // Skip non-program days inside the month — they'd just be dimmed noise.
            if (!map) return null
            const workout = byWeekDay.get(`${map.weekNumber}-${map.dayOfWeek}`) ?? null
            return (
              <DayCard
                key={i}
                dayOfWeek={map.dayOfWeek}
                date={cell.date}
                workout={workout}
                onOpen={onOpenWorkout}
                onAdd={onAddWorkout ? () => onAddWorkout(map.weekNumber, map.dayOfWeek) : undefined}
                readOnly={readOnly}
                density={density}
              />
            )
          })}
        </div>
      )}
    </div>
  )
}
