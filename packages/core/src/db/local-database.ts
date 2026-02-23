import { runMigrations, type SqliteDatabase } from "./migrations"
import { seedExercises, generateId } from "./seed-exercises"

export interface LocalDatabaseOptions {
  /** If provided, creates this user on initialization */
  deviceUserId?: string
  /** Skip seeding exercises (useful for tests) */
  skipSeed?: boolean
}

/**
 * Initialize a local SQLite database: run migrations, create device user, seed exercises.
 * The caller provides the SqliteDatabase implementation (wa-sqlite for browser, better-sqlite3 for Node tests).
 */
export async function initLocalDatabase(
  db: SqliteDatabase,
  options: LocalDatabaseOptions = {}
): Promise<void> {
  // Enable foreign keys
  db.exec("PRAGMA foreign_keys = ON")

  // Run schema migrations
  await runMigrations(db)

  // Create device user if specified and doesn't exist yet
  if (options.deviceUserId) {
    const existing = db.get<{ id: string }>(
      "SELECT id FROM users WHERE id = ?",
      [options.deviceUserId]
    )
    if (!existing) {
      db.run(
        "INSERT INTO users (id, name) VALUES (?, ?)",
        [options.deviceUserId, "Local User"]
      )
      console.log(`Created device user: ${options.deviceUserId}`)
    }
  }

  // Seed exercise library
  if (!options.skipSeed) {
    const seeded = seedExercises(db)
    if (seeded > 0) {
      console.log(`Seeded ${seeded} exercises.`)
    }
  }
}

export { generateId }
export type { SqliteDatabase } from "./migrations"
