import { eq, and, desc, inArray } from "drizzle-orm"
import type { Database } from "../db/connection"
import { userOneRepMaxes, personalRecords } from "../db/schema"

export type OneRepMax = {
  weight: number
  source: "manual" | "estimated_1rm" | "max_weight"
}

// Resolves the active 1RM for a (user, exercise) pair.
// Prefers the user's manual override; falls back to the best estimated_1rm PR,
// then to the best max_weight PR. Returns null when nothing is on file — the
// live-workout UI should then prompt the client to enter weight directly.
export async function resolveOneRepMax(
  db: Database,
  userId: string,
  exerciseId: string,
): Promise<OneRepMax | null> {
  const [manual] = await db
    .select({ weight: userOneRepMaxes.weight })
    .from(userOneRepMaxes)
    .where(and(eq(userOneRepMaxes.userId, userId), eq(userOneRepMaxes.exerciseId, exerciseId)))
    .limit(1)
  if (manual) return { weight: manual.weight, source: "manual" }

  const prs = await db
    .select({ type: personalRecords.type, value: personalRecords.value })
    .from(personalRecords)
    .where(and(eq(personalRecords.userId, userId), eq(personalRecords.exerciseId, exerciseId)))
    .orderBy(desc(personalRecords.value))

  const est = prs.find((p) => p.type === "estimated_1rm")
  if (est) return { weight: est.value, source: "estimated_1rm" }
  const maxW = prs.find((p) => p.type === "max_weight")
  if (maxW) return { weight: maxW.value, source: "max_weight" }
  return null
}

// Batched version. Returns a map keyed by exerciseId; exercises with no 1RM
// data are absent from the map.
export async function resolveOneRepMaxesBatch(
  db: Database,
  userId: string,
  exerciseIds: string[],
): Promise<Map<string, OneRepMax>> {
  const result = new Map<string, OneRepMax>()
  if (exerciseIds.length === 0) return result

  const manuals = await db
    .select({ exerciseId: userOneRepMaxes.exerciseId, weight: userOneRepMaxes.weight })
    .from(userOneRepMaxes)
    .where(and(eq(userOneRepMaxes.userId, userId), inArray(userOneRepMaxes.exerciseId, exerciseIds)))
  for (const m of manuals) result.set(m.exerciseId, { weight: m.weight, source: "manual" })

  const remaining = exerciseIds.filter((id) => !result.has(id))
  if (remaining.length === 0) return result

  const prs = await db
    .select({
      exerciseId: personalRecords.exerciseId,
      type: personalRecords.type,
      value: personalRecords.value,
    })
    .from(personalRecords)
    .where(and(eq(personalRecords.userId, userId), inArray(personalRecords.exerciseId, remaining)))

  const bestByExercise = new Map<string, { estimated_1rm?: number; max_weight?: number }>()
  for (const p of prs) {
    const entry = bestByExercise.get(p.exerciseId) ?? {}
    if (p.type === "estimated_1rm" && (entry.estimated_1rm === undefined || p.value > entry.estimated_1rm)) {
      entry.estimated_1rm = p.value
    } else if (p.type === "max_weight" && (entry.max_weight === undefined || p.value > entry.max_weight)) {
      entry.max_weight = p.value
    }
    bestByExercise.set(p.exerciseId, entry)
  }

  for (const [exerciseId, entry] of bestByExercise) {
    if (entry.estimated_1rm !== undefined) {
      result.set(exerciseId, { weight: entry.estimated_1rm, source: "estimated_1rm" })
    } else if (entry.max_weight !== undefined) {
      result.set(exerciseId, { weight: entry.max_weight, source: "max_weight" })
    }
  }
  return result
}
