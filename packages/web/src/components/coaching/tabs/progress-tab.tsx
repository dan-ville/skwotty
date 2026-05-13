import { BarChart3 } from "lucide-react"

export function ProgressTab() {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-zinc-800 py-12 text-center">
      <BarChart3 className="mb-3 h-10 w-10 text-muted-foreground/30" />
      <p className="text-sm font-medium text-zinc-200">Analytics coming soon</p>
      <p className="mt-1 max-w-sm text-xs text-muted-foreground">
        Per-exercise progression charts, PR history, and trend comparisons land in a later phase.
      </p>
    </div>
  )
}
