import { cn } from "@/lib/utils"

const COLORS: Record<string, string> = {
  active: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  paused: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  ended: "bg-zinc-500/15 text-zinc-300 border-zinc-500/30",
  pending: "bg-blue-500/15 text-blue-300 border-blue-500/30",
}

const LABELS: Record<string, string> = {
  active: "Active",
  paused: "Paused",
  ended: "Ended",
  pending: "Pending",
}

export function StatusPill({ status, className }: { status: string; className?: string }) {
  const palette = COLORS[status] ?? COLORS.ended
  const label = LABELS[status] ?? status
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium", palette, className)}>
      {label}
    </span>
  )
}
