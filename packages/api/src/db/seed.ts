import { eq, count } from "drizzle-orm"
import type { Database } from "./connection"
import { exercises } from "./schema"
import { defaultExercises, seedExerciseId } from "@skwotty/core"

export async function seedExercises(db: Database) {
  const [result] = await db.select({ count: count() }).from(exercises).where(eq(exercises.isCustom, false))

  if (result && result.count > 0) return 0

  let inserted = 0
  for (const ex of defaultExercises) {
    await db.insert(exercises).values({
      id: seedExerciseId(ex.name, ex.equipment),
      userId: null,
      name: ex.name,
      category: ex.category,
      equipment: ex.equipment,
      primaryMuscles: ex.primaryMuscles,
      secondaryMuscles: ex.secondaryMuscles,
      isBodyweight: ex.isBodyweight ?? false,
      isCustom: false,
    })
    inserted++
  }

  return inserted
}
