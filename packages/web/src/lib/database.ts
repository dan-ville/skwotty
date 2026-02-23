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
      await sq.exec(statement)
    }

    await sq.sql`INSERT INTO _schema_version (version) VALUES (1)`
    console.log("Applied migration v1: Initial schema")
  }

  // Create device user if doesn't exist
  const existingUser = await sq.sql`SELECT id FROM users WHERE id = ${deviceUserId}`
  if (existingUser.length === 0) {
    await sq.sql`INSERT INTO users (id, name) VALUES (${deviceUserId}, 'Local User')`
    console.log(`Created device user: ${deviceUserId}`)
  }

  // Seed exercises if empty
  const exerciseCount = await sq.sql`SELECT COUNT(*) as count FROM exercises WHERE is_custom = 0`
  if (exerciseCount[0]?.count === 0) {
    const { defaultExercises } = await import("@skwotty/core")
    for (const ex of defaultExercises) {
      await sq.sql`
        INSERT INTO exercises (id, user_id, name, category, primary_muscles, secondary_muscles, equipment, is_custom, is_bodyweight)
        VALUES (${crypto.randomUUID()}, NULL, ${ex.name}, ${ex.category}, ${JSON.stringify(ex.primaryMuscles)}, ${JSON.stringify(ex.secondaryMuscles)}, ${ex.equipment}, 0, ${ex.isBodyweight ? 1 : 0})
      `
    }
    console.log(`Seeded ${defaultExercises.length} exercises.`)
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
      sq.exec(sql)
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
