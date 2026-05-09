import { eq, and, inArray } from "drizzle-orm"
import type { Database } from "../db/connection"
import { personalRecords } from "../db/schema"

type WorkoutForPRCheck = {
  exercises: Array<{
    exerciseId: string
    sets: Array<{
      completed: boolean
      weight: number | null
      reps: number | null
    }>
  }>
}

const PR_TYPES = ["max_weight", "estimated_1rm", "max_volume"] as const

export async function checkPersonalRecords(
  db: Database,
  workout: WorkoutForPRCheck,
  workoutId: string,
  userId: string,
) {
  const exerciseIds = [...new Set(workout.exercises.map((we) => we.exerciseId))]
  if (exerciseIds.length === 0) return

  const existing = await db
    .select({
      exerciseId: personalRecords.exerciseId,
      type: personalRecords.type,
      value: personalRecords.value,
    })
    .from(personalRecords)
    .where(
      and(
        eq(personalRecords.userId, userId),
        inArray(personalRecords.exerciseId, exerciseIds),
      ),
    )

  const currentMax = new Map<string, number>()
  for (const pr of existing) {
    const key = `${pr.exerciseId}:${pr.type}`
    const prev = currentMax.get(key)
    if (prev === undefined || pr.value > prev) currentMax.set(key, pr.value)
  }

  // Per (exercise, type), keep only the best NEW PR from this workout
  const bestNew = new Map<string, number>()

  for (const we of workout.exercises) {
    for (const set of we.sets) {
      if (!set.completed || set.weight == null || set.reps == null) continue

      const candidates: Array<readonly [(typeof PR_TYPES)[number], number]> = [
        ["max_weight", set.weight],
        ["estimated_1rm", set.reps === 1 ? set.weight : set.weight * (1 + set.reps / 30)],
        ["max_volume", set.weight * set.reps],
      ]

      for (const [type, value] of candidates) {
        const key = `${we.exerciseId}:${type}`
        const current = currentMax.get(key) ?? -Infinity
        const bestSoFar = bestNew.get(key) ?? -Infinity
        if (value > current && value > bestSoFar) bestNew.set(key, value)
      }
    }
  }

  if (bestNew.size === 0) return

  const rows = Array.from(bestNew.entries()).map(([key, value]) => {
    const [exerciseId, type] = key.split(":") as [string, string]
    return {
      id: crypto.randomUUID(),
      userId,
      exerciseId,
      type,
      value,
      workoutId,
    }
  })

  await db.insert(personalRecords).values(rows)
}
