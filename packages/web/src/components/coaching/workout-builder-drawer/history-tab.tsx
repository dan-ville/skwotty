import { Link } from "@tanstack/react-router"
import { CheckCircle2, Circle, Clock } from "lucide-react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import { useProgramWorkoutHistory } from "@/lib/api"
import { formatDeviationSummary } from "@/lib/coaching/deviation-summary"
import { formatRelativeTime } from "@/lib/coaching/relative-time"

export function HistoryTab({ workout }: { workout: ProgramWorkoutListItem }) {
  const query = useProgramWorkoutHistory(workout.id)

  if (query.isLoading) {
    return (
      <div className="flex justify-center p-8">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  if (query.error) {
    return (
      <p className="m-4 rounded-lg border border-red-900/50 bg-red-950/30 p-3 text-sm text-red-300">
        Could not load history: {query.error.message}
      </p>
    )
  }

  const history = query.data?.history ?? []
  if (history.length === 0) {
    return (
      <p className="m-4 rounded-lg border border-dashed border-zinc-800 px-3 py-6 text-center text-sm text-muted-foreground">
        No completions yet. This will populate once your client starts the workout.
      </p>
    )
  }

  return (
    <ul className="divide-y divide-zinc-800">
      {history.map((entry) => {
        const summary = formatDeviationSummary(entry.deviation)
        const completed = entry.status === "completed"
        const Icon = completed ? CheckCircle2 : entry.completedAt ? Circle : Clock
        return (
          <li key={entry.workoutId}>
            <Link
              to="/workout/$id"
              params={{ id: entry.workoutId }}
              className="flex items-start gap-3 p-4 hover:bg-zinc-900/60"
            >
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${completed ? "text-emerald-400" : "text-zinc-500"}`} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-zinc-100">
                  {entry.completedAt
                    ? formatRelativeTime(entry.completedAt)
                    : entry.status === "in_progress"
                      ? "In progress"
                      : "Not started"}
                </p>
                {summary ? (
                  <p className="text-xs text-muted-foreground">{summary}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">Followed the plan exactly</p>
                )}
              </div>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
