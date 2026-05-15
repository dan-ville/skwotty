import { SlidersHorizontal } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { VIEW_MODES, type ViewMode } from "@/lib/coaching/use-view-mode"
import { DENSITY_MODES, type DensityMode } from "@/lib/coaching/use-density-mode"

const VIEW_LABELS: Record<ViewMode, string> = {
  week: "Week",
  "two-week": "2-Week",
  month: "Month",
  block: "By Block",
}

const DENSITY_LABELS: Record<DensityMode, string> = {
  minimal: "Minimal",
  compact: "Compact",
  expanded: "Expanded",
}

// Compact dropdown bundling the view-mode + density controls — used at narrow
// widths where the inline segmented toggles would crowd the toolbar.
export function CalendarOptionsMenu({
  viewMode,
  onViewModeChange,
  density,
  onDensityChange,
}: {
  viewMode: ViewMode
  onViewModeChange: (next: ViewMode) => void
  density: DensityMode
  onDensityChange: (next: DensityMode) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-2 text-xs text-zinc-300 hover:bg-zinc-800"
          aria-label="Calendar options"
          title="Calendar options"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          View
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={viewMode}
          onValueChange={(v) => onViewModeChange(v as ViewMode)}
        >
          {VIEW_MODES.map((m) => (
            <DropdownMenuRadioItem key={m} value={m}>
              {VIEW_LABELS[m]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Density
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={density}
          onValueChange={(v) => onDensityChange(v as DensityMode)}
        >
          {DENSITY_MODES.map((m) => (
            <DropdownMenuRadioItem key={m} value={m}>
              {DENSITY_LABELS[m]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
