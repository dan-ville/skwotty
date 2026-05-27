import { SQLocal } from "sqlocal"
import { initLocalDatabase, type SqliteDatabase } from "@skwotty/core"

let dbInstance: SqliteDatabase | null = null
let sqlocal: SQLocal | null = null

/**
 * Get or initialize the local SQLite database for the browser.
 * Uses sqlocal (wa-sqlite + OPFS) for persistent browser storage.
 */
export async function getDatabase(deviceUserId: string): Promise<SqliteDatabase> {
  if (dbInstance) return dbInstance

  sqlocal = new SQLocal("skwotty.sqlite3")

  // Create a SqliteDatabase adapter that wraps sqlocal's API
  const db: SqliteDatabase = {
    exec(sql: string) {
      // sqlocal's exec is async, but our interface is sync
      // We handle this by using the batch transaction approach
      throw new Error("Use execAsync for browser SQLite. exec() is only for sync environments.")
    },
    run(sql: string, params?: unknown[]) {
      throw new Error("Use runAsync for browser SQLite. run() is only for sync environments.")
    },
    get<T = unknown>(sql: string, params?: unknown[]): T | undefined {
      throw new Error("Use getAsync for browser SQLite. get() is only for sync environments.")
    },
    all<T = unknown>(sql: string, params?: unknown[]): T[] {
      throw new Error("Use allAsync for browser SQLite. all() is only for sync environments.")
    },
  }

  // For browser, we need an async adapter instead
  // The core's initLocalDatabase expects a sync interface, so we'll initialize manually
  await initDatabaseManually(sqlocal, deviceUserId)

  // Return an async-capable wrapper
  dbInstance = createAsyncAdapter(sqlocal)
  return dbInstance
}

async function initDatabaseManually(sq: SQLocal, deviceUserId: string): Promise<void> {
  // Enable foreign keys
  await sq.sql`PRAGMA foreign_keys = ON`

  // Create version table
  await sq.sql`
    CREATE TABLE IF NOT EXISTS _schema_version (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `

  // Check current version
  const rows = await sq.sql`SELECT MAX(version) as version FROM _schema_version`
  const currentVersion = rows[0]?.version ?? 0

  if (currentVersion < 1) {
    // Apply schema v1 — import the constant
    const { SCHEMA_V1 } = await import("@skwotty/core")

    // Split and execute each statement
    const statements = SCHEMA_V1
      .split(/;\s*\n/)
      .map((s: string) => s.trim())
      .filter((s: string) => s.length > 0 && !s.startsWith("--"))

    for (const statement of statements) {
      await sq.exec(statement, [])
    }

    await sq.sql`INSERT INTO _schema_version (version) VALUES (1)`
    console.log("Applied migration v1: Initial schema")
  }

  if (currentVersion < 2) {
    await sq.exec(`CREATE TABLE IF NOT EXISTS media (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL DEFAULT 'photo',
      filename TEXT NOT NULL,
      path TEXT NOT NULL,
      thumbnail_path TEXT,
      mime_type TEXT NOT NULL DEFAULT 'image/jpeg',
      entity_type TEXT,
      entity_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`, [])
    await sq.exec(`CREATE INDEX IF NOT EXISTS idx_media_user_id ON media(user_id)`, [])
    await sq.exec(`CREATE INDEX IF NOT EXISTS idx_media_entity ON media(entity_type, entity_id)`, [])
    await sq.sql`INSERT INTO _schema_version (version) VALUES (2)`
    console.log("Applied migration v2: Media table")
  }

  if (currentVersion < 3) {
    await sq.exec(`ALTER TABLE workout_exercises ADD COLUMN is_bodyweight INTEGER NOT NULL DEFAULT 0`, [])
    await sq.exec(`ALTER TABLE workout_exercises ADD COLUMN track_duration INTEGER NOT NULL DEFAULT 0`, [])
    await sq.sql`INSERT INTO _schema_version (version) VALUES (3)`
    console.log("Applied migration v3: bodyweight + duration per workout exercise")
  }

  if (currentVersion < 4) {
    await sq.exec(`ALTER TABLE workout_sets ADD COLUMN skipped INTEGER NOT NULL DEFAULT 0`, [])
    await sq.sql`INSERT INTO _schema_version (version) VALUES (4)`
    console.log("Applied migration v4: skipped column on workout_sets")
  }

  // Normalize non-ISO timestamps (e.g. "26 Feb 2026, 17:51" from imports)
  // Runs every init — only touches rows that don't match ISO format
  {
    const badStarted = await sq.sql`SELECT id, started_at FROM workouts WHERE started_at IS NOT NULL AND started_at NOT LIKE '____-__-__%'`
    for (const row of badStarted as any[]) {
      const parsed = new Date(row.started_at)
      if (!isNaN(parsed.getTime())) {
        const iso = parsed.toISOString().replace("T", " ").replace("Z", "").slice(0, 19)
        await sq.exec(`UPDATE workouts SET started_at = ? WHERE id = ?`, [iso, row.id])
      }
    }
    const badCompleted = await sq.sql`SELECT id, completed_at FROM workouts WHERE completed_at IS NOT NULL AND completed_at NOT LIKE '____-__-__%'`
    for (const row of badCompleted as any[]) {
      const parsed = new Date(row.completed_at)
      if (!isNaN(parsed.getTime())) {
        const iso = parsed.toISOString().replace("T", " ").replace("Z", "").slice(0, 19)
        await sq.exec(`UPDATE workouts SET completed_at = ? WHERE id = ?`, [iso, row.id])
      }
    }
  }

  // Create device user if doesn't exist
  const existingUser = await sq.sql`SELECT id FROM users WHERE id = ${deviceUserId}`
  if (existingUser.length === 0) {
    await sq.sql`INSERT INTO users (id, name) VALUES (${deviceUserId}, 'Local User')`
    console.log(`Created device user: ${deviceUserId}`)
  }

  // Deterministic ID for seed exercises — same name+equipment = same ID on every device
  function seedExerciseId(name: string, equipment: string): string {
    const slug = `${name}-${equipment}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-+$/, "")
    return `seed-${slug}`
  }

  // Seed exercises if empty, or migrate existing random IDs to deterministic ones
  const { defaultExercises } = await import("@skwotty/core")
  const exerciseCount = await sq.sql`SELECT COUNT(*) as count FROM exercises WHERE is_custom = 0`
  if (exerciseCount[0]?.count === 0) {
    for (const ex of defaultExercises) {
      await sq.sql`
        INSERT INTO exercises (id, user_id, name, category, primary_muscles, secondary_muscles, equipment, is_custom, is_bodyweight)
        VALUES (${seedExerciseId(ex.name, ex.equipment)}, NULL, ${ex.name}, ${ex.category}, ${JSON.stringify(ex.primaryMuscles)}, ${JSON.stringify(ex.secondaryMuscles)}, ${ex.equipment}, 0, ${ex.isBodyweight ? 1 : 0})
      `
    }
    console.log(`Seeded ${defaultExercises.length} exercises.`)
  } else {
    // Migrate existing random-UUID seed exercises to deterministic IDs
    const needsMigration = await sq.sql`SELECT COUNT(*) as count FROM exercises WHERE is_custom = 0 AND id NOT LIKE 'seed-%'`
    if (needsMigration[0]?.count > 0) {
      console.log("Migrating seed exercise IDs to deterministic format...")
      await sq.exec("PRAGMA foreign_keys = OFF", [])
      for (const ex of defaultExercises) {
        const newId = seedExerciseId(ex.name, ex.equipment)
        const existing = await sq.sql`SELECT id FROM exercises WHERE name = ${ex.name} AND equipment = ${ex.equipment} AND is_custom = 0`
        if (existing.length > 0) {
          const oldId = existing[0].id as string
          if (oldId !== newId) {
            // Update FK references first
            await sq.exec("UPDATE workout_exercises SET exercise_id = ? WHERE exercise_id = ?", [newId, oldId])
            await sq.exec("UPDATE personal_records SET exercise_id = ? WHERE exercise_id = ?", [newId, oldId])
            // Update the exercise itself
            await sq.exec("UPDATE exercises SET id = ? WHERE id = ?", [newId, oldId])
            // Update _sync_log references
            await sq.exec("UPDATE _sync_log SET row_id = ? WHERE table_name = 'exercises' AND row_id = ?", [newId, oldId])
          }
        }
      }
      await sq.exec("PRAGMA foreign_keys = ON", [])
      console.log("Seed exercise ID migration complete.")
    }
  }
}

/**
 * Creates a SqliteDatabase adapter wrapping SQLocal for use with core services.
 * Note: The sync methods throw — use the sqlocal instance directly for async queries.
 * This adapter is primarily for type compatibility; actual queries in the browser
 * should use the async sqlocal API directly.
 */
function createAsyncAdapter(sq: SQLocal): SqliteDatabase {
  return {
    exec(sql: string) {
      // Fire-and-forget for PRAGMA statements etc.
      sq.exec(sql, [])
    },
    run(sql: string, params?: unknown[]) {
      sq.exec(sql, params as any[])
    },
    get<T = unknown>(sql: string, params?: unknown[]): T | undefined {
      // Sync get is not possible with sqlocal — this will be replaced
      // by an async database interface in Task 10
      throw new Error("Use async database queries in browser context")
    },
    all<T = unknown>(sql: string, params?: unknown[]): T[] {
      throw new Error("Use async database queries in browser context")
    },
  }
}

/**
 * Get the raw SQLocal instance for direct async queries.
 */
export function getSQLocal(): SQLocal | null {
  return sqlocal
}
