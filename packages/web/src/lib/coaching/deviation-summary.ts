import type { DeviationSummary } from "@/lib/api/types"

function pluralize(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`
}

export function formatDeviationSummary(d: DeviationSummary): string | null {
  const parts: string[] = []
  if (d.swappedExercises.length > 0) parts.push(`swapped ${pluralize(d.swappedExercises.length, "exercise", "exercises")}`)
  if (d.addedExercises.length > 0) parts.push(`added ${pluralize(d.addedExercises.length, "exercise", "exercises")}`)
  if (d.removedExercises.length > 0) parts.push(`removed ${pluralize(d.removedExercises.length, "exercise", "exercises")}`)
  if (d.skippedSets.length > 0) parts.push(`skipped ${pluralize(d.skippedSets.length, "set", "sets")}`)
  if (d.addedSets.length > 0) parts.push(`added ${pluralize(d.addedSets.length, "set", "sets")}`)
  if (parts.length === 0) return null
  return parts.join(" · ")
}
