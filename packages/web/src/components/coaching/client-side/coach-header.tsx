import { MessageSquare } from "lucide-react"
import type { MyCoachResponse } from "@/lib/api/types"

function initials(name: string | null, email: string): string {
  const src = name?.trim() || email
  return src.split(/\s+|@/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toUpperCase()).join("")
}

export function CoachHeader({ coach }: { coach: MyCoachResponse["coach"] }) {
  return (
    <div className="flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/20 text-base font-semibold text-primary">
          {initials(coach.name, coach.email)}
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Your coach</p>
          <p className="font-semibold text-zinc-100">{coach.name ?? coach.email}</p>
        </div>
      </div>
      <button
        disabled
        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-400 opacity-50"
        title="Messaging coming soon"
      >
        <MessageSquare className="h-4 w-4" /> Message
      </button>
    </div>
  )
}
