import type { BuilderMode } from "./index"

export type SetRowCapabilities = {
  /** Show a numeric weight input (false for bodyweight exercises). */
  showWeight: boolean
  /** Show the `%` toggle button that flips weight ↔ prescribedPct1rm. Coach/template-side authoring only. */
  showPrescribedToggle: boolean
  /** Show the small read-only `75%` badge above the weight input. Live/completed display only. */
  showPrescribedBadge: boolean
  /** Use previous-set values as the input placeholder (desktop live) or as a ghost-button "fill" target (mobile live). */
  showPreviousHint: "placeholder" | "ghost-button" | "none"
  /** Show the green complete-set checkmark. */
  showCompleteCheck: boolean
  /** Show RPE picker. */
  showRpe: boolean
  /** Show a duration (seconds) input instead of reps when the exercise tracks duration. */
  showDuration: boolean
  /** Show per-set duplicate and remove buttons. */
  showRowActions: boolean
  /** Allow per-set drag-to-reorder. In live mode this is gated externally by `reorderMode`. */
  draggable: boolean
  /** Mobile layout (slimmer grid, ghost-button previous). */
  mobile: boolean
  /** Show a "Skip" button next to the row actions. Runtime/retrospective modes only. */
  showSkipAction: boolean
}

export type ExerciseCardCapabilities = {
  /** Show the GripVertical drag handle on the card header. */
  showCardDragHandle: boolean
  /** Show the Settings/Superset/Duplicate/Trash action cluster (batch-style full toolbar). */
  showBatchToolbar: boolean
  /** Show the live-mode Settings + Remove action cluster (different from batch toolbar). */
  showLiveToolbar: boolean
  /** Show the collapse/expand toggle on the card header. */
  showCollapseToggle: boolean
  /** Show the completed-count "3/5" indicator. */
  showCompletedCounter: boolean
  /** Render the amber "Warm-up" badge + amber border treatment. */
  warmupTreatment: boolean
  /** Allow toggling the card into superset group. */
  showSupersetToggle: boolean
}

export function getSetRowCapabilities(
  mode: BuilderMode,
  opts: {
    isBodyweight: boolean
    trackDuration?: boolean
    mobile?: boolean
    reorderMode?: boolean
    /**
     * Whether this workout was performed against a prescription (came from a
     * template/blueprint or a program). Skipping a set only carries meaning
     * relative to a plan, so the skip action is hidden on ad-hoc workouts.
     */
    hasPrescriptionSource?: boolean
  },
): SetRowCapabilities {
  const isBatch = mode === "template" || mode === "planned" || mode === "log"
  const isLive = mode === "live"
  const isCompletedEdit = mode === "completed"
  const isLog = mode === "log"
  const mobile = !!opts.mobile

  return {
    showWeight: !opts.isBodyweight,
    showPrescribedToggle: isBatch,
    showPrescribedBadge: isLive || isCompletedEdit,
    showPreviousHint: isLive ? (mobile ? "ghost-button" : "placeholder") : "none",
    showCompleteCheck: isLive || isCompletedEdit,
    showRpe: true,
    showDuration: (isLive || isCompletedEdit) && !!opts.trackDuration,
    showRowActions: true,
    draggable: isBatch ? true : !!opts.reorderMode,
    mobile,
    showSkipAction: (isLog || isLive || isCompletedEdit) && !!opts.hasPrescriptionSource,
  }
}

/**
 * Grid column tracks for a set row, in the exact order children render. Shared
 * by `SetRow` and the desktop live column header so the labels stay aligned
 * with the inputs no matter which buttons a mode enables. Returns a value for
 * the CSS `grid-template-columns` property.
 *
 * Both set controllers always supply `onSkip`, so the skip column is keyed on
 * `showSkipAction` alone — it matches whether the button actually renders.
 */
export function setRowGridColumns(c: SetRowCapabilities): string {
  const cols: string[] = []
  cols.push(c.mobile ? "1rem" : "2rem") // set number
  if (c.mobile && c.showPreviousHint === "ghost-button") cols.push("minmax(0,1fr)") // prev ghost
  if (c.showWeight) cols.push("minmax(0,1fr)") // weight / %
  if (c.showPrescribedToggle && c.showWeight) cols.push("1.5rem") // %-toggle
  cols.push("minmax(0,1fr)") // reps / duration
  if (c.showRpe) cols.push(c.mobile ? "2.5rem" : "3rem") // rpe
  if (c.showCompleteCheck) cols.push(c.mobile ? "2rem" : "2.5rem") // complete check
  if (c.showSkipAction) cols.push(c.mobile ? "1.75rem" : "2rem") // skip
  if (c.showRowActions) cols.push(c.mobile ? "1.5rem" : "2rem") // duplicate
  if (c.showRowActions) cols.push(c.mobile ? "1.5rem" : "2rem") // remove
  return cols.join(" ")
}

export function getExerciseCardCapabilities(
  mode: BuilderMode,
  opts: { reorderMode?: boolean },
): ExerciseCardCapabilities {
  const isBatch = mode === "template" || mode === "planned" || mode === "log"
  const isLive = mode === "live"
  const isCompletedEdit = mode === "completed"

  return {
    showCardDragHandle: isBatch || ((isLive || isCompletedEdit) && !!opts.reorderMode),
    showBatchToolbar: isBatch,
    showLiveToolbar: isLive,
    showCollapseToggle: isLive,
    showCompletedCounter: isLive,
    warmupTreatment: isLive,
    showSupersetToggle: isBatch,
  }
}
