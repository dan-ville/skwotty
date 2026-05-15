// Renders the working-set prescription as a compact string for day-card display.
//   - "4 × 8" when all working sets share the same reps
//   - "5 × 3-5" when reps vary (count = total working sets, range = min-max)
//   - "3 sets" when working sets exist but reps are unset
//   - "75% × 8" when every working set is prescribed as % of 1RM
//   - "75-85% × 8" when the pcts vary
//   - "" when no working sets exist (warmups only, or empty)

export type FormatSetsInput = {
  setType: string
  reps: number | null
  prescribedPct1rm?: number | null
}

function formatRange(values: number[], suffix = ""): string {
  const min = Math.min(...values)
  const max = Math.max(...values)
  return min === max ? `${min}${suffix}` : `${min}-${max}${suffix}`
}

export function formatSetsForDisplay(sets: FormatSetsInput[]): string {
  const working = sets.filter((s) => s.setType !== "warmup")
  if (working.length === 0) return ""

  const pcts = working
    .map((s) => s.prescribedPct1rm)
    .filter((p): p is number => p !== null && p !== undefined)
  const allPercent = pcts.length === working.length && pcts.length > 0
  const reps = working.map((s) => s.reps).filter((r): r is number => r !== null)

  if (allPercent) {
    const repsLabel = reps.length === 0 ? "—" : formatRange(reps)
    return `${formatRange(pcts, "%")} × ${repsLabel}`
  }

  if (reps.length === 0) {
    return `${working.length} set${working.length === 1 ? "" : "s"}`
  }

  return `${working.length} × ${formatRange(reps)}`
}
