import { Link } from "@tanstack/react-router"
import { ChevronRight, Activity } from "lucide-react"
import type { MyCoachResponse } from "@/lib/api/types"
import { RelativeTime } from "../shared/relative-time"

export function RecentActivityList({ items }: { items: MyCoachResponse["recentActivity"] }) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Recent activity</h3>
      {items.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-zinc-800 py-8 text-center">
          <Activity className="mb-2 h-8 w-8 text-muted-foreground/30" />
          <p className="text-xs text-muted-foreground">No completed workouts yet.</p>
        </div>
      ) : (
        <ul className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900/40">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                to="/workout/$id"
                params={{ id: item.id }}
                className="group flex items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-zinc-100 group-hover:text-primary">{item.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    <RelativeTime value={item.completedAt} />
                    {item.programWorkoutId ? " · from your program" : ""}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
