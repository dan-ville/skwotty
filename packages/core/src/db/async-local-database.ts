import type { AsyncDatabase } from "./async-database"
import { runMigrationsAsync } from "./migrations"
import { defaultExercises, generateId } from "./seed-exercises"

export interface AsyncLocalDatabaseOptions {
  /** If provided, creates this user on initialization */
  deviceUserId?: string
  /** Skip seeding exercises (useful for tests) */
  skipSeed?: boolean
}

/**
 * Initialize a local SQLite database (async version): run migrations, create device user, seed exercises.
 * The caller provides the AsyncDatabase implementation (SQLocal for web, expo-sqlite for mobile).
 */
export async function initAsyncLocalDatabase(
  db: AsyncDatabase,
  options: AsyncLocalDatabaseOptions = {}
): Promise<void> {
  // Enable foreign keys
  await db.execute("PRAGMA foreign_keys = ON")

  // Run schema migrations
  await runMigrationsAsync(db)

  // Create device user if specified and doesn't exist yet
  if (options.deviceUserId) {
    const existing = await db.queryFirst<{ id: string }>(
      "SELECT id FROM users WHERE id = ?",
      [options.deviceUserId]
    )
    if (!existing) {
      await db.execute(
        "INSERT INTO users (id, name) VALUES (?, ?)",
        [options.deviceUserId, "Local User"]
      )
      console.log(`Created device user: ${options.deviceUserId}`)
    }
  }

  // Seed exercise library
  if (!options.skipSeed) {
    const count = await db.queryFirst<{ count: number }>(
      "SELECT COUNT(*) as count FROM exercises WHERE is_custom = 0"
    )
    if (!count || count.count === 0) {
      await db.transaction(async (txDb) => {
        for (const ex of defaultExercises) {
          await txDb.execute(
            `INSERT INTO exercises (id, user_id, name, category, primary_muscles, secondary_muscles, equipment, is_custom, is_bodyweight)
             VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
            [
              generateId(),
              null,
              ex.name,
              ex.category,
              JSON.stringify(ex.primaryMuscles),
              JSON.stringify(ex.secondaryMuscles),
              ex.equipment,
              ex.isBodyweight ? 1 : 0,
            ]
          )
        }
      })
      console.log(`Seeded ${defaultExercises.length} exercises.`)
    }
  }
}
