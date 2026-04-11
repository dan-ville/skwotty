import { eq, and, desc } from "drizzle-orm"
import type { Database } from "../db/connection"
import { personalRecords, workoutExercises, workoutSets } from "../db/schema"

export async function checkPersonalRecords(db: Database, workoutId: string, userId: string) {
  const weRows = await db
    .select()
    .from(workoutExercises)
    .where(eq(workoutExercises.workoutId, workoutId))

  for (const we of weRows) {
    const sets = await db
      .select()
      .from(workoutSets)
      .where(eq(workoutSets.workoutExerciseId, we.id))

    for (const set of sets) {
      if (!set.completed || set.weight == null || set.reps == null) continue

      // 1. Max weight
      const [existingWeight] = await db
        .select({ value: personalRecords.value })
        .from(personalRecords)
        .where(and(eq(personalRecords.userId, userId), eq(personalRecords.exerciseId, we.exerciseId), eq(personalRecords.type, "max_weight")))
        .orderBy(desc(personalRecords.value))
        .limit(1)

      if (!existingWeight || set.weight > existingWeight.value) {
        await db.insert(personalRecords).values({
          id: crypto.randomUUID(),
          userId,
          exerciseId: we.exerciseId,
          type: "max_weight",
          value: set.weight,
          workoutId,
        })
      }

      // 2. Estimated 1RM (Epley: weight * (1 + reps / 30))
      const estimated1RM = set.reps === 1 ? set.weight : set.weight * (1 + set.reps / 30)

      const [existing1RM] = await db
        .select({ value: personalRecords.value })
        .from(personalRecords)
        .where(and(eq(personalRecords.userId, userId), eq(personalRecords.exerciseId, we.exerciseId), eq(personalRecords.type, "estimated_1rm")))
        .orderBy(desc(personalRecords.value))
        .limit(1)

      if (!existing1RM || estimated1RM > existing1RM.value) {
        await db.insert(personalRecords).values({
          id: crypto.randomUUID(),
          userId,
          exerciseId: we.exerciseId,
          type: "estimated_1rm",
          value: estimated1RM,
          workoutId,
        })
      }

      // 3. Max volume (weight * reps)
      const volume = set.weight * set.reps

      const [existingVolume] = await db
        .select({ value: personalRecords.value })
        .from(personalRecords)
        .where(and(eq(personalRecords.userId, userId), eq(personalRecords.exerciseId, we.exerciseId), eq(personalRecords.type, "max_volume")))
        .orderBy(desc(personalRecords.value))
        .limit(1)

      if (!existingVolume || volume > existingVolume.value) {
        await db.insert(personalRecords).values({
          id: crypto.randomUUID(),
          userId,
          exerciseId: we.exerciseId,
          type: "max_volume",
          value: volume,
          workoutId,
        })
      }
    }
  }
}
