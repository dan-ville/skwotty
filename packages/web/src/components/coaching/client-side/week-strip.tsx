import type { MyCoachResponse } from "@/lib/api/types"

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

const TYPE_COLOR: Record<string, string> = {
  strength: "bg-blue-500",
  cardio: "bg-emerald-500",
  mobility: "bg-purple-500",
  conditioning: "bg-orange-500",
  other: "bg-zinc-500",
}

export function WeekStrip({ data }: { data: MyCoachResponse }) {
  const todayDow = new Date().getUTCDay()
  const byDay = new Map<number, MyCoachResponse["thisWeek"][number]>()
  for (const w of data.thisWeek) {
    if (!byDay.has(w.dayOfWeek)) byDay.set(w.dayOfWeek, w)
  }

  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">This week</h3>
      <div className="grid grid-cols-7 gap-1.5">
        {DAYS.map((label, dow) => {
          const workout = byDay.get(dow)
          const isToday = dow === todayDow
          return (
            <div
              key={label}
              className={`rounded-lg border p-2 text-center ${
                isToday
                  ? "border-primary bg-primary/5"
                  : workout
                    ? "border-zinc-700 bg-zinc-900/60"
                    : "border-dashed border-zinc-800 bg-zinc-950/30"
              }`}
            >
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
              {workout ? (
                <>
                  <p className="mt-1 truncate text-[11px] font-medium text-zinc-100">{workout.name}</p>
                  <div className={`mx-auto mt-1 h-1.5 w-6 rounded-full ${TYPE_COLOR[workout.workoutType] ?? TYPE_COLOR.other}`} />
                </>
              ) : (
                <p className="mt-1 text-[10px] text-muted-foreground/60">—</p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
