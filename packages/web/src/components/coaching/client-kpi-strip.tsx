import { TrendingUp, TrendingDown, Minus } from "lucide-react"
import type { CoachKpis } from "@/lib/api/types"

function Trend({ delta }: { delta: number }) {
  if (delta > 0.02) return <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
  if (delta < -0.02) return <TrendingDown className="h-3.5 w-3.5 text-red-400" />
  return <Minus className="h-3.5 w-3.5 text-muted-foreground" />
}

function Card({ label, value, footer }: { label: string; value: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold text-zinc-100">{value}</p>
      {footer ? <p className="mt-1 text-xs text-muted-foreground">{footer}</p> : null}
    </div>
  )
}

export function ClientKpiStrip({ kpis }: { kpis: CoachKpis }) {
  const adherencePct = Math.round((kpis.adherence.current ?? 0) * 100)
  const priorAdherencePct = Math.round((kpis.adherence.prior ?? 0) * 100)
  const rpe = kpis.avgRpe.current
  const priorRpe = kpis.avgRpe.prior

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <Card
        label="This week"
        value={`${kpis.weeklyCompletion.completed}/${kpis.weeklyCompletion.planned}`}
        footer="workouts completed"
      />
      <Card
        label="30-day adherence"
        value={<span className="inline-flex items-center gap-1.5">{adherencePct}%<Trend delta={kpis.adherence.delta} /></span>}
        footer={`Prior 30d: ${priorAdherencePct}%`}
      />
      <Card
        label="PRs this month"
        value={kpis.prs.count}
        footer={kpis.prs.exercises.slice(0, 2).join(" · ") || "—"}
      />
      <Card
        label="Avg RPE (7d)"
        value={<span className="inline-flex items-center gap-1.5">{rpe == null ? "—" : rpe.toFixed(1)}<Trend delta={kpis.avgRpe.delta} /></span>}
        footer={priorRpe == null ? "" : `Prior 7d: ${priorRpe.toFixed(1)}`}
      />
    </div>
  )
}
