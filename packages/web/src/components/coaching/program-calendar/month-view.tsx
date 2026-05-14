import type { ReactNode } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import type { DensityMode } from "@/lib/coaching/use-density-mode"
import { monthGridDates, programWeekDayForDate } from "@/lib/coaching/month-grid"
import { DayCard } from "./day-card"

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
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
  const cells = monthGridDates(year, month)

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

      {/* Weekday header row */}
      <div className="grid grid-cols-7 gap-2">
        {WEEKDAY_SHORT.map((name) => (
          <div
            key={name}
            className="px-1 text-center text-[10px] font-semibold uppercase tracking-wide text-zinc-500"
          >
            {name}
          </div>
        ))}
      </div>

      {/* Calendar grid: fixed 7 columns, all cells equal-height per row */}
      <div className="grid grid-cols-7 gap-2">
        {cells.map((cell, i) => {
          const map = programWeekDayForDate(cell.date, startDate, totalWeeks)
          const workout = map ? byWeekDay.get(`${map.weekNumber}-${map.dayOfWeek}`) ?? null : null
          const inProgram = map !== null

          // Out-of-program days render as dimmed empty cells (no Add CTA)
          if (!inProgram) {
            return (
              <div
                key={i}
                className={`flex min-h-[5rem] flex-col items-start rounded-lg border border-zinc-900 bg-zinc-950/30 p-2 text-left ${
                  cell.inMonth ? "opacity-50" : "opacity-25"
                }`}
              >
                <span className="text-[10px] text-zinc-600">{cell.date.getUTCDate()}</span>
              </div>
            )
          }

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
    </div>
  )
}
