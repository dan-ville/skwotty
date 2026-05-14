// Renders the working-set prescription as a compact string for day-card display.
//   - "4 × 8" when all working sets share the same reps
//   - "5 × 3-5" when reps vary (count = total working sets, range = min-max)
//   - "3 sets" when working sets exist but reps are unset
//   - "" when no working sets exist (warmups only, or empty)

export type FormatSetsInput = { setType: string; reps: number | null }

export function formatSetsForDisplay(sets: FormatSetsInput[]): string {
  const working = sets.filter((s) => s.setType !== "warmup")
  if (working.length === 0) return ""

  const reps = working.map((s) => s.reps).filter((r): r is number => r !== null)
  if (reps.length === 0) {
    return `${working.length} set${working.length === 1 ? "" : "s"}`
  }

  const min = Math.min(...reps)
  const max = Math.max(...reps)
  const rangeLabel = min === max ? String(min) : `${min}-${max}`
  return `${working.length} × ${rangeLabel}`
}
