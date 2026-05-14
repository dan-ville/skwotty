import { AlignJustify, Rows3, List } from "lucide-react"
import { DENSITY_MODES, type DensityMode } from "@/lib/coaching/use-density-mode"

const LABELS: Record<DensityMode, { label: string; icon: typeof AlignJustify }> = {
  minimal: { label: "Minimal", icon: AlignJustify },
  compact: { label: "Compact", icon: List },
  expanded: { label: "Expanded", icon: Rows3 },
}

export function DensityToggle({
  value,
  onChange,
}: {
  value: DensityMode
  onChange: (next: DensityMode) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Card density"
      className="inline-flex items-center rounded-md border border-zinc-700 bg-zinc-900 p-0.5 text-xs"
    >
      {DENSITY_MODES.map((m) => {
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
            <span className="hidden sm:inline">{meta.label}</span>
          </button>
        )
      })}
    </div>
  )
}
