import { CalendarDays, Columns2, Grid3x3, Layers } from "lucide-react"
import { VIEW_MODES, type ViewMode } from "@/lib/coaching/use-view-mode"

const LABELS: Record<ViewMode, { label: string; icon: typeof CalendarDays }> = {
  week: { label: "Week", icon: CalendarDays },
  "two-week": { label: "2-Week", icon: Columns2 },
  month: { label: "Month", icon: Grid3x3 },
  block: { label: "By Block", icon: Layers },
}

export function ViewModeToggle({
  value,
  onChange,
}: {
  value: ViewMode
  onChange: (next: ViewMode) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Calendar view"
      className="inline-flex items-center rounded-md border border-zinc-700 bg-zinc-900 p-0.5 text-xs"
    >
      {VIEW_MODES.map((m) => {
        const meta = LABELS[m]
        const Icon = meta.icon
        const active = value === m
        return (
          <button
            key={m}
            role="radio"
            aria-checked={active}
            onClick={() => onChange(m)}
            className={`inline-flex items-center gap-1.5 rounded px-2 py-1 transition ${
              active
                ? "bg-zinc-700 text-zinc-100"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
            title={meta.label}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">{meta.label}</span>
          </button>
        )
      })}
    </div>
  )
}
