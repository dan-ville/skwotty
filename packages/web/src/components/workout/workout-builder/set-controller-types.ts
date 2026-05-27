/** The shape `SetRow` reads from. Same for every mode. */
export type SetValue = {
  uid: string
  setNumber: number
  setType: "warmup" | "working" | "drop" | "amrap" | "failure"
  weight: number | null
  reps: number | null
  rpe: number | null
  prescribedPct1rm: number | null
  durationSec?: number | null
  completed?: boolean
  skipped: boolean
}

/** The shape `SetRow` writes through. Same for every mode. */
export type SetCallbacks = {
  /** Local state change (typing into an input) — does not need to commit. */
  onDraftChange: (patch: Partial<SetValue>) => void
  /** Commit pending changes (input blur). In batch mode this is a no-op (RHF already wrote). In live mode this fires the mutation. */
  onCommit: () => void
  /** Toggle the prescribed-pct mode (only meaningful in batch modes — `capabilities.showPrescribedToggle === true`). */
  onTogglePercent: () => void
  /** Toggle completion (only in live/completed). */
  onToggleComplete: () => void
  /** Duplicate this set into the next slot. */
  onDuplicate: () => void
  /** Remove this set. */
  onRemove: () => void
  /** Toggle skipped (runtime/retrospective modes only). */
  onSkip?: () => void
}

export type SetController = {
  value: SetValue
  callbacks: SetCallbacks
}
