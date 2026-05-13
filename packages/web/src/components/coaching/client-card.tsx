import { Link } from "@tanstack/react-router"
import type { ClientRosterRow } from "@/lib/api/types"
import { lastLoggedDotColor } from "@/lib/coaching/status-dot"
import { RelativeTime } from "./shared/relative-time"
import { StatusPill } from "./shared/status-pill"
import { cn } from "@/lib/utils"

const DOT_CLASS: Record<string, string> = {
  gray: "bg-zinc-500",
  green: "bg-emerald-400",
  amber: "bg-amber-400",
  red: "bg-red-400",
}

function initials(name: string | null, email: string): string {
  const src = name?.trim() || email
  return src
    .split(/\s+|@/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]!.toUpperCase())
    .join("")
}

export function ClientCard({ row }: { row: ClientRosterRow }) {
  const dot = lastLoggedDotColor(row.lastLoggedAt)
  const { client, kpis, coachClient } = row
  const weeklyPct = kpis.weeklyCompletion.planned > 0
    ? Math.round(kpis.weeklyCompletion.ratio * 100)
    : 0
  const adherencePct = Math.round((kpis.adherence.current ?? 0) * 100)
  const rpe = kpis.avgRpe.current

  return (
    <Link
      to={"/coaching/clients" as any}
      className="block rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 transition-colors hover:bg-zinc-900 hover:border-zinc-700"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/20 text-sm font-semibold text-primary">
            {initials(client.name, client.email)}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className={cn("h-2 w-2 rounded-full", DOT_CLASS[dot])} />
              <p className="font-semibold text-zinc-100">{client.name ?? client.email}</p>
            </div>
            <p className="text-xs text-muted-foreground">
              Last logged <RelativeTime value={row.lastLoggedAt} />
            </p>
          </div>
        </div>
        <StatusPill status={coachClient.status} />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <Kpi label="This wk" value={`${kpis.weeklyCompletion.completed}/${kpis.weeklyCompletion.planned}`} />
        <Kpi label="Adherence" value={`${adherencePct}%`} />
        <Kpi label="Avg RPE" value={rpe == null ? "—" : rpe.toFixed(1)} />
      </div>
    </Link>
  )
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-zinc-950/50 px-2 py-1.5">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-sm font-semibold text-zinc-100">{value}</p>
    </div>
  )
}
