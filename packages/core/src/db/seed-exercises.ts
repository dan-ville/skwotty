import type { SqliteDatabase } from "./migrations"

export interface SeedExercise {
  name: string
  category: string
  primaryMuscles: string[]
  secondaryMuscles: string[]
  equipment: string
  isBodyweight?: boolean
}

export const defaultExercises: SeedExercise[] = [
  // Chest
  { name: "Barbell Bench Press", category: "compound", primaryMuscles: ["Chest"], secondaryMuscles: ["Triceps", "Shoulders"], equipment: "barbell" },
  { name: "Incline Barbell Bench Press", category: "compound", primaryMuscles: ["Chest"], secondaryMuscles: ["Triceps", "Shoulders"], equipment: "barbell" },
  { name: "Dumbbell Bench Press", category: "compound", primaryMuscles: ["Chest"], secondaryMuscles: ["Triceps", "Shoulders"], equipment: "dumbbell" },
  { name: "Incline Dumbbell Press", category: "compound", primaryMuscles: ["Chest"], secondaryMuscles: ["Triceps", "Shoulders"], equipment: "dumbbell" },
  { name: "Cable Flyes", category: "isolation", primaryMuscles: ["Chest"], secondaryMuscles: [], equipment: "cable" },
  { name: "Dumbbell Flyes", category: "isolation", primaryMuscles: ["Chest"], secondaryMuscles: [], equipment: "dumbbell" },
  { name: "Push-Ups", category: "bodyweight", primaryMuscles: ["Chest"], secondaryMuscles: ["Triceps", "Shoulders"], equipment: "bodyweight", isBodyweight: true },
  { name: "Dips (Chest)", category: "compound", primaryMuscles: ["Chest"], secondaryMuscles: ["Triceps", "Shoulders"], equipment: "bodyweight", isBodyweight: true },
  { name: "Machine Chest Press", category: "compound", primaryMuscles: ["Chest"], secondaryMuscles: ["Triceps"], equipment: "machine" },
  { name: "Pec Deck", category: "isolation", primaryMuscles: ["Chest"], secondaryMuscles: [], equipment: "machine" },

  // Back
  { name: "Barbell Row", category: "compound", primaryMuscles: ["Back", "Lats"], secondaryMuscles: ["Biceps"], equipment: "barbell" },
  { name: "Deadlift", category: "compound", primaryMuscles: ["Back", "Hamstrings", "Glutes"], secondaryMuscles: ["Core", "Traps"], equipment: "barbell" },
  { name: "Pull-Ups", category: "compound", primaryMuscles: ["Lats", "Back"], secondaryMuscles: ["Biceps"], equipment: "bodyweight", isBodyweight: true },
  { name: "Chin-Ups", category: "compound", primaryMuscles: ["Lats", "Biceps"], secondaryMuscles: ["Back"], equipment: "bodyweight", isBodyweight: true },
  { name: "Lat Pulldown", category: "compound", primaryMuscles: ["Lats"], secondaryMuscles: ["Biceps", "Back"], equipment: "cable" },
  { name: "Seated Cable Row", category: "compound", primaryMuscles: ["Back"], secondaryMuscles: ["Biceps", "Lats"], equipment: "cable" },
  { name: "Dumbbell Row", category: "compound", primaryMuscles: ["Back", "Lats"], secondaryMuscles: ["Biceps"], equipment: "dumbbell" },
  { name: "T-Bar Row", category: "compound", primaryMuscles: ["Back"], secondaryMuscles: ["Biceps", "Lats"], equipment: "barbell" },
  { name: "Face Pulls", category: "isolation", primaryMuscles: ["Shoulders", "Back"], secondaryMuscles: ["Traps"], equipment: "cable" },

  // Shoulders
  { name: "Overhead Press", category: "compound", primaryMuscles: ["Shoulders"], secondaryMuscles: ["Triceps"], equipment: "barbell" },
  { name: "Dumbbell Shoulder Press", category: "compound", primaryMuscles: ["Shoulders"], secondaryMuscles: ["Triceps"], equipment: "dumbbell" },
  { name: "Lateral Raises", category: "isolation", primaryMuscles: ["Shoulders"], secondaryMuscles: [], equipment: "dumbbell" },
  { name: "Front Raises", category: "isolation", primaryMuscles: ["Shoulders"], secondaryMuscles: [], equipment: "dumbbell" },
  { name: "Reverse Flyes", category: "isolation", primaryMuscles: ["Shoulders", "Back"], secondaryMuscles: [], equipment: "dumbbell" },
  { name: "Arnold Press", category: "compound", primaryMuscles: ["Shoulders"], secondaryMuscles: ["Triceps"], equipment: "dumbbell" },
  { name: "Cable Lateral Raises", category: "isolation", primaryMuscles: ["Shoulders"], secondaryMuscles: [], equipment: "cable" },

  // Legs
  { name: "Barbell Back Squat", category: "compound", primaryMuscles: ["Quadriceps", "Glutes"], secondaryMuscles: ["Hamstrings", "Core"], equipment: "barbell" },
  { name: "Front Squat", category: "compound", primaryMuscles: ["Quadriceps"], secondaryMuscles: ["Core", "Glutes"], equipment: "barbell" },
  { name: "Leg Press", category: "compound", primaryMuscles: ["Quadriceps", "Glutes"], secondaryMuscles: ["Hamstrings"], equipment: "machine" },
  { name: "Romanian Deadlift", category: "compound", primaryMuscles: ["Hamstrings", "Glutes"], secondaryMuscles: ["Back"], equipment: "barbell" },
  { name: "Leg Extension", category: "isolation", primaryMuscles: ["Quadriceps"], secondaryMuscles: [], equipment: "machine" },
  { name: "Leg Curl", category: "isolation", primaryMuscles: ["Hamstrings"], secondaryMuscles: [], equipment: "machine" },
  { name: "Bulgarian Split Squat", category: "compound", primaryMuscles: ["Quadriceps", "Glutes"], secondaryMuscles: ["Hamstrings"], equipment: "dumbbell" },
  { name: "Walking Lunges", category: "compound", primaryMuscles: ["Quadriceps", "Glutes"], secondaryMuscles: ["Hamstrings"], equipment: "dumbbell" },
  { name: "Hip Thrust", category: "compound", primaryMuscles: ["Glutes"], secondaryMuscles: ["Hamstrings"], equipment: "barbell" },
  { name: "Calf Raises", category: "isolation", primaryMuscles: ["Calves"], secondaryMuscles: [], equipment: "machine" },
  { name: "Hack Squat", category: "compound", primaryMuscles: ["Quadriceps"], secondaryMuscles: ["Glutes"], equipment: "machine" },
  { name: "Goblet Squat", category: "compound", primaryMuscles: ["Quadriceps", "Glutes"], secondaryMuscles: ["Core"], equipment: "dumbbell" },

  // Arms
  { name: "Barbell Curl", category: "isolation", primaryMuscles: ["Biceps"], secondaryMuscles: ["Forearms"], equipment: "barbell" },
  { name: "Dumbbell Curl", category: "isolation", primaryMuscles: ["Biceps"], secondaryMuscles: [], equipment: "dumbbell" },
  { name: "Hammer Curl", category: "isolation", primaryMuscles: ["Biceps", "Forearms"], secondaryMuscles: [], equipment: "dumbbell" },
  { name: "Preacher Curl", category: "isolation", primaryMuscles: ["Biceps"], secondaryMuscles: [], equipment: "barbell" },
  { name: "Cable Curl", category: "isolation", primaryMuscles: ["Biceps"], secondaryMuscles: [], equipment: "cable" },
  { name: "Tricep Pushdown", category: "isolation", primaryMuscles: ["Triceps"], secondaryMuscles: [], equipment: "cable" },
  { name: "Skull Crushers", category: "isolation", primaryMuscles: ["Triceps"], secondaryMuscles: [], equipment: "barbell" },
  { name: "Overhead Tricep Extension", category: "isolation", primaryMuscles: ["Triceps"], secondaryMuscles: [], equipment: "dumbbell" },
  { name: "Close-Grip Bench Press", category: "compound", primaryMuscles: ["Triceps", "Chest"], secondaryMuscles: [], equipment: "barbell" },
  { name: "Dips (Tricep)", category: "compound", primaryMuscles: ["Triceps"], secondaryMuscles: ["Chest", "Shoulders"], equipment: "bodyweight", isBodyweight: true },

  // Core
  { name: "Plank", category: "bodyweight", primaryMuscles: ["Core"], secondaryMuscles: [], equipment: "bodyweight", isBodyweight: true },
  { name: "Hanging Leg Raises", category: "bodyweight", primaryMuscles: ["Core"], secondaryMuscles: [], equipment: "bodyweight", isBodyweight: true },
  { name: "Cable Crunches", category: "isolation", primaryMuscles: ["Core"], secondaryMuscles: [], equipment: "cable" },
  { name: "Ab Wheel Rollout", category: "bodyweight", primaryMuscles: ["Core"], secondaryMuscles: ["Shoulders"], equipment: "other", isBodyweight: true },
  { name: "Russian Twist", category: "bodyweight", primaryMuscles: ["Core"], secondaryMuscles: [], equipment: "bodyweight", isBodyweight: true },

  // Traps
  { name: "Barbell Shrugs", category: "isolation", primaryMuscles: ["Traps"], secondaryMuscles: [], equipment: "barbell" },
  { name: "Dumbbell Shrugs", category: "isolation", primaryMuscles: ["Traps"], secondaryMuscles: [], equipment: "dumbbell" },
]

export function generateId(): string {
  return crypto.randomUUID()
}

/**
 * Generate a deterministic ID for a seed exercise.
 * Same name + equipment always produces the same ID across all devices.
 */
export function seedExerciseId(name: string, equipment: string): string {
  const slug = `${name}-${equipment}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-+$/, "")
  return `seed-${slug}`
}

export function seedExercises(db: SqliteDatabase, userId: string | null = null): number {
  const existing = db.get<{ count: number }>(
    "SELECT COUNT(*) as count FROM exercises WHERE is_custom = 0"
  )
  if (existing && existing.count > 0) {
    return 0 // Already seeded
  }

  let count = 0
  for (const ex of defaultExercises) {
    db.run(
      `INSERT INTO exercises (id, user_id, name, category, primary_muscles, secondary_muscles, equipment, is_custom, is_bodyweight)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        seedExerciseId(ex.name, ex.equipment),
        userId,
        ex.name,
        ex.category,
        JSON.stringify(ex.primaryMuscles),
        JSON.stringify(ex.secondaryMuscles),
        ex.equipment,
        ex.isBodyweight ? 1 : 0,
      ]
    )
    count++
  }

  return count
}
