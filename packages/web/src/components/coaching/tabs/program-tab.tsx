import type { ClientDetail } from "@/lib/api/types"
import { Calendar } from "lucide-react"

export function ProgramTab({ detail }: { detail: ClientDetail }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-zinc-800 py-12 text-center">
      <Calendar className="mb-3 h-10 w-10 text-muted-foreground/30" />
      <p className="text-sm font-medium text-zinc-200">Program builder coming soon</p>
      <p className="mt-1 max-w-sm text-xs text-muted-foreground">
        The calendar + drawer workflow lands in the next slice. For now, manage program workouts via the API directly.
        Current program: <span className="font-mono text-zinc-300">{detail.program?.name ?? "—"}</span>
        {detail.program ? ` (${detail.program.weeks} weeks)` : null}
      </p>
    </div>
  )
}
