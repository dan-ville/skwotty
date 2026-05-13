import { Link } from "@tanstack/react-router"
import { Calendar, ChevronRight, History } from "lucide-react"
import type { ClientDetail } from "@/lib/api/types"
import { useClientHistory } from "@/lib/api"
import { RelativeTime } from "../shared/relative-time"
import { formatDeviationSummary } from "@/lib/coaching/deviation-summary"

export function HistoryTab({ detail }: { detail: ClientDetail }) {
  const history = useClientHistory(detail.client.id)

  if (history.isLoading) {
    return (
      <div className="flex justify-center py-12">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  if (history.error) {
    return (
      <div className="rounded-lg border border-red-900/50 bg-red-950/30 p-4 text-sm text-red-300">
        Could not load history: {history.error.message}
      </div>
    )
  }

  const items = history.data?.history ?? []
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-dashed border-zinc-800 py-12 text-center">
        <History className="mb-3 h-10 w-10 text-muted-foreground/30" />
        <p className="text-sm font-medium text-zinc-200">No completed workouts yet</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {detail.client.name ?? detail.client.email} hasn't completed any workouts linked to their program.
        </p>
      </div>
    )
  }

  return (
    <ul className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900/40">
      {items.map((item) => {
        const summary = formatDeviationSummary(item.deviation)
        return (
          <li key={item.workoutId} className="px-4 py-3">
            <Link
              to="/workout/$id"
              params={{ id: item.workoutId }}
              className="group flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate font-semibold text-zinc-100 group-hover:text-primary">{item.name}</p>
                  {item.weekNumber != null ? (
                    <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                      Week {item.weekNumber}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                  <Calendar className="h-3 w-3" />
                  <RelativeTime value={item.completedAt} />
                </p>
                {summary ? (
                  <p className="mt-1 text-xs text-amber-300/80">{summary}</p>
                ) : (
                  <p className="mt-1 text-xs text-emerald-400/80">Followed the plan</p>
                )}
              </div>
              <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
