// packages/web/src/components/workout/workout-builder/set-row.tsx

import { useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { Check, Copy, X, Percent, SkipForward } from "lucide-react"
import { cn } from "@/lib/utils"
import { RpePickerCompact } from "../rpe-picker"
import type { SetValue, SetCallbacks } from "./set-controller-types"
import type { SetRowCapabilities } from "./capabilities"
import type { PreviousSetData } from "@/lib/api"

// Rounds a weight to the nearest gym-friendly increment (2.5 lb / kg).
function roundToNearest(value: number, step = 2.5): number {
  return Math.round(value / step) * step
}

export function SetRow({
  value,
  callbacks,
  capabilities,
  weightUnit = "lbs",
  oneRepMax,
  previousSet,
  canRemove = true,
  allPercent,
}: {
  value: SetValue
  callbacks: SetCallbacks
  capabilities: SetRowCapabilities
  weightUnit?: string
  oneRepMax?: number | null
  previousSet?: PreviousSetData
  canRemove?: boolean
  /** Whether the parent has determined "all working sets are percent-prescribed" — used to tint the weight input in batch mode. Pass through from SetRowsList. */
  allPercent?: boolean
}) {
  const isPercentInput = capabilities.showPrescribedToggle && value.prescribedPct1rm !== null

  // Drag wrapper (only when draggable). When not draggable we still render the same DOM shape, just without the sortable hooks.
  const sortable = useSortable({ id: value.uid, disabled: !capabilities.draggable })
  const style = capabilities.draggable
    ? { transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition }
    : undefined

  const hintWeight =
    capabilities.showPrescribedBadge && value.prescribedPct1rm != null && oneRepMax != null
      ? roundToNearest((oneRepMax * value.prescribedPct1rm) / 100, 2.5)
      : null

  const placeholder = hintWeight != null
    ? String(hintWeight)
    : previousSet?.weight != null && capabilities.showPreviousHint === "placeholder"
      ? String(previousSet.weight)
      : isPercentInput ? "%" : weightUnit

  // Grid template differs between mobile + desktop, and between live (has previous-ghost col on mobile) + batch.
  const gridCols = capabilities.mobile
    ? capabilities.showPreviousHint === "ghost-button"
      ? capabilities.showWeight
        ? "grid-cols-[1rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_2.5rem_2rem_1.5rem_1.5rem]"
        : "grid-cols-[1rem_minmax(0,1fr)_minmax(0,1fr)_2.5rem_2rem_1.5rem_1.5rem]"
      : capabilities.showWeight
        ? "grid-cols-[1rem_minmax(0,1fr)_minmax(0,1fr)_2.5rem_2rem_1.5rem_1.5rem]"
        : "grid-cols-[1rem_minmax(0,1fr)_2.5rem_2rem_1.5rem_1.5rem]"
    : capabilities.showPrescribedToggle
      ? capabilities.showWeight
        // batch: set | weight | %-toggle | reps | rpe | dup | trash
        ? "grid-cols-[2rem_minmax(0,1fr)_1.5rem_minmax(0,1fr)_3rem_2rem_2rem]"
        : "grid-cols-[2rem_minmax(0,1fr)_3rem_2rem_2rem]"
      : capabilities.showCompleteCheck
        ? capabilities.showWeight
          // live: set | weight | reps | rpe | check | dup | trash
          ? "grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)_3rem_2.5rem_2rem_2rem]"
          : "grid-cols-[2rem_minmax(0,1fr)_3rem_2.5rem_2rem_2rem]"
        : "grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)_3rem_2rem_2rem]"

  return (
    <div
      ref={capabilities.draggable ? sortable.setNodeRef : undefined}
      style={style}
      {...(capabilities.draggable ? { ...sortable.attributes, ...sortable.listeners } : {})}
      className={cn(
        "grid items-center gap-1.5 px-1 py-1 rounded-lg transition-colors",
        capabilities.draggable && "touch-none",
        gridCols,
        value.completed && (capabilities.mobile ? "bg-muted/50" : "bg-success/5"),
        value.skipped && "opacity-60 line-through",
        capabilities.draggable && sortable.isDragging && "z-50 opacity-50 bg-secondary",
      )}
    >
      {/* Set number */}
      <span className="text-center text-xs font-mono text-muted-foreground cursor-grab active:cursor-grabbing">
        {value.setNumber}
      </span>

      {/* Mobile-only previous-set ghost button */}
      {capabilities.mobile && capabilities.showPreviousHint === "ghost-button" && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            if (!previousSet) return
            const patch: Partial<SetValue> = {}
            if (previousSet.weight != null && capabilities.showWeight) patch.weight = previousSet.weight
            if (previousSet.reps != null) patch.reps = previousSet.reps
            callbacks.onDraftChange(patch)
            callbacks.onCommit()
          }}
          disabled={!previousSet || (previousSet.weight == null && previousSet.reps == null)}
          className={cn(
            "h-10 min-w-0 truncate rounded px-1 text-center font-mono text-xs transition-colors",
            previousSet && (previousSet.weight != null || previousSet.reps != null)
              ? "text-muted-foreground/60 hover:bg-secondary hover:text-foreground"
              : "text-muted-foreground/20 cursor-default",
          )}
        >
          {previousSet
            ? [capabilities.showWeight && previousSet.weight != null ? previousSet.weight : null, previousSet.reps != null ? previousSet.reps : null].filter(Boolean).join(" × ") || "—"
            : "—"}
        </button>
      )}

      {/* Weight (or % when in percent-toggle mode) */}
      {capabilities.showWeight && (
        <div className="relative w-full">
          <input
            type="number"
            value={isPercentInput ? (value.prescribedPct1rm ?? "") : (value.weight ?? "")}
            onChange={(e) => {
              const raw = e.target.value === "" ? null : Number(e.target.value)
              if (isPercentInput) {
                callbacks.onDraftChange({ prescribedPct1rm: raw })
              } else {
                callbacks.onDraftChange({ weight: raw })
              }
            }}
            onBlur={() => callbacks.onCommit()}
            onPointerDown={(e) => e.stopPropagation()}
            className={cn(
              capabilities.mobile
                ? "h-10 w-full min-w-0 bg-transparent px-1 text-center font-mono text-sm outline-none border-b transition-colors"
                : "h-8 w-full rounded border bg-secondary px-2 text-center font-mono text-sm outline-none focus:border-primary",
              !capabilities.mobile && (
                isPercentInput
                  ? "border-primary/60 text-primary focus:border-primary"
                  : value.completed
                    ? "border-success/30"
                    : value.prescribedPct1rm != null
                      ? "border-primary/40"
                      : "border-border"
              ),
              capabilities.mobile && (
                value.completed
                  ? "border-border/50"
                  : value.prescribedPct1rm != null
                    ? "border-primary/40"
                    : "border-transparent focus:border-primary"
              ),
            )}
            placeholder={placeholder}
            min={0}
            max={isPercentInput ? 200 : undefined}
            step={isPercentInput ? 1 : 0.5}
          />
          {capabilities.showPrescribedBadge && value.prescribedPct1rm != null ? (
            <span
              className="pointer-events-none absolute -top-1.5 right-0 rounded bg-primary/15 px-1 py-px text-[9px] font-semibold text-primary"
              title={oneRepMax != null ? `${value.prescribedPct1rm}% of ${oneRepMax} ${weightUnit}` : "Set your 1RM to see suggested weight"}
            >
              {value.prescribedPct1rm}%
            </span>
          ) : null}
        </div>
      )}

      {/* %-toggle button (batch only) */}
      {capabilities.showPrescribedToggle && capabilities.showWeight && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); callbacks.onTogglePercent() }}
          onPointerDown={(e) => e.stopPropagation()}
          title={isPercentInput ? "Switch to absolute weight" : "Prescribe as % of 1RM"}
          className={cn(
            "flex h-7 w-6 items-center justify-center rounded text-[10px] font-semibold transition-colors",
            isPercentInput ? "bg-primary/15 text-primary" : "text-muted-foreground/50 hover:text-primary",
          )}
        >
          <Percent className="h-3 w-3" />
        </button>
      )}

      {/* Reps OR duration */}
      {capabilities.showDuration ? (
        <input
          type="number"
          value={value.durationSec ?? ""}
          onChange={(e) => callbacks.onDraftChange({ durationSec: e.target.value === "" ? null : Number(e.target.value) })}
          onBlur={() => callbacks.onCommit()}
          onPointerDown={(e) => e.stopPropagation()}
          className={cn(
            capabilities.mobile
              ? "h-10 w-full min-w-0 bg-transparent px-1 text-center font-mono text-sm outline-none border-b transition-colors"
              : "h-8 w-full rounded border bg-secondary px-2 text-center font-mono text-sm outline-none focus:border-primary",
            value.completed
              ? capabilities.mobile ? "border-success/30" : "border-success/30"
              : capabilities.mobile ? "border-transparent focus:border-primary" : "border-border",
          )}
          placeholder="sec"
          min={0}
        />
      ) : (
        <input
          type="number"
          value={value.reps ?? ""}
          onChange={(e) => callbacks.onDraftChange({ reps: e.target.value === "" ? null : Number(e.target.value) })}
          onBlur={() => callbacks.onCommit()}
          onPointerDown={(e) => e.stopPropagation()}
          className={cn(
            capabilities.mobile
              ? "h-10 w-full min-w-0 bg-transparent px-1 text-center font-mono text-sm outline-none border-b transition-colors"
              : "h-8 w-full rounded border bg-secondary px-2 text-center font-mono text-sm outline-none focus:border-primary",
            value.completed
              ? capabilities.mobile ? "border-success/30" : "border-success/30"
              : capabilities.mobile ? "border-transparent focus:border-primary" : "border-border",
          )}
          placeholder={
            previousSet?.reps != null && capabilities.showPreviousHint === "placeholder"
              ? String(previousSet.reps)
              : "reps"
          }
          min={1}
        />
      )}

      {/* RPE */}
      {capabilities.showRpe && (
        <RpePickerCompact
          value={value.rpe}
          onChange={(v) => {
            callbacks.onDraftChange({ rpe: v })
            callbacks.onCommit()
          }}
        />
      )}

      {/* Complete check (live/completed only) */}
      {capabilities.showCompleteCheck && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); callbacks.onToggleComplete() }}
          onPointerDown={(e) => e.stopPropagation()}
          className={cn(
            capabilities.mobile
              ? "flex h-8 w-full items-center justify-center rounded-md transition-all"
              : "flex h-8 w-full items-center justify-center rounded border transition-all",
            value.completed
              ? capabilities.mobile ? "bg-success text-white" : "border-success bg-success text-white"
              : capabilities.mobile ? "border border-border text-muted-foreground hover:border-success hover:text-success" : "border-border text-muted-foreground hover:border-success hover:text-success",
          )}
        >
          <Check className={capabilities.mobile ? "h-3.5 w-3.5" : "h-4 w-4"} />
        </button>
      )}

      {/* Skip (runtime/retrospective modes) */}
      {capabilities.showSkipAction && callbacks.onSkip && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => callbacks.onSkip!()}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
            value.skipped
              ? "bg-muted-foreground/20 text-muted-foreground"
              : "text-muted-foreground hover:bg-secondary",
          )}
          title={value.skipped ? "Unskip set" : "Skip set"}
          aria-label={value.skipped ? "Unskip set" : "Skip set"}
        >
          <SkipForward className="h-3.5 w-3.5" />
        </button>
      )}

      {/* Duplicate */}
      {capabilities.showRowActions && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); callbacks.onDuplicate() }}
          onPointerDown={(e) => e.stopPropagation()}
          className={cn(
            capabilities.mobile
              ? "flex h-8 w-full items-center justify-center rounded text-muted-foreground/40 transition-colors hover:text-primary"
              : "flex h-8 w-8 items-center justify-center rounded text-muted-foreground/50 transition-colors hover:text-primary",
          )}
          title="Duplicate set"
        >
          <Copy className={capabilities.mobile ? "h-3 w-3" : "h-3.5 w-3.5"} />
        </button>
      )}

      {/* Remove */}
      {capabilities.showRowActions && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); callbacks.onRemove() }}
          onPointerDown={(e) => e.stopPropagation()}
          disabled={!canRemove}
          className={cn(
            capabilities.mobile
              ? "flex h-8 w-full items-center justify-center rounded text-muted-foreground/40 transition-colors hover:text-destructive"
              : "flex h-8 w-8 items-center justify-center rounded text-muted-foreground hover:text-destructive disabled:opacity-30",
          )}
        >
          <X className={capabilities.mobile ? "h-3 w-3" : "h-3.5 w-3.5"} />
        </button>
      )}
    </div>
  )
}
