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
  opts: { isBodyweight: boolean; trackDuration?: boolean; mobile?: boolean; reorderMode?: boolean },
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
    showSkipAction: isLog || isLive || isCompletedEdit,
  }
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
