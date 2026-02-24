import { describe, it, expect, beforeEach } from "vitest"
import Database from "better-sqlite3"
import type { SqliteDatabase } from "../migrations"
import { runMigrations, migrations } from "../migrations"
import { seedExercises, defaultExercises } from "../seed-exercises"
import { initLocalDatabase } from "../local-database"

function createTestDb(): SqliteDatabase {
  const raw = new Database(":memory:")
  return {
    exec(sql: string) {
      raw.exec(sql)
    },
    run(sql: string, params?: unknown[]) {
      raw.prepare(sql).run(...(params ?? []))
    },
    get<T = unknown>(sql: string, params?: unknown[]): T | undefined {
      return raw.prepare(sql).get(...(params ?? [])) as T | undefined
    },
    all<T = unknown>(sql: string, params?: unknown[]): T[] {
      return raw.prepare(sql).all(...(params ?? [])) as T[]
    },
  }
}

describe("runMigrations", () => {
  let db: SqliteDatabase

  beforeEach(() => {
    db = createTestDb()
  })

  it("creates _schema_version table", async () => {
    await runMigrations(db)
    const row = db.get<{ version: number }>(
      "SELECT MAX(version) as version FROM _schema_version"
    )
    expect(row?.version).toBe(2)
  })

  it("creates all expected tables", async () => {
    await runMigrations(db)
    const tables = db.all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
    )
    const tableNames = tables.map((t) => t.name)

    expect(tableNames).toContain("users")
    expect(tableNames).toContain("exercises")
    expect(tableNames).toContain("workouts")
    expect(tableNames).toContain("workout_exercises")
    expect(tableNames).toContain("workout_sets")
    expect(tableNames).toContain("personal_records")
    expect(tableNames).toContain("programs")
    expect(tableNames).toContain("program_workouts")
    expect(tableNames).toContain("coaching_invites")
    expect(tableNames).toContain("coach_clients")
    expect(tableNames).toContain("media")
  })

  it("is idempotent — running twice does not fail", async () => {
    await runMigrations(db)
    await runMigrations(db) // Should not throw
    const row = db.get<{ version: number }>(
      "SELECT MAX(version) as version FROM _schema_version"
    )
    expect(row?.version).toBe(2)
  })

  it("creates indexes", async () => {
    await runMigrations(db)
    const indexes = db.all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%'"
    )
    expect(indexes.length).toBeGreaterThanOrEqual(10)
  })
})

describe("seedExercises", () => {
  let db: SqliteDatabase

  beforeEach(async () => {
    db = createTestDb()
    await runMigrations(db)
  })

  it("seeds all default exercises", () => {
    const count = seedExercises(db)
    expect(count).toBe(defaultExercises.length)
    expect(count).toBe(55)
  })

  it("does not double-seed", () => {
    seedExercises(db)
    const secondCount = seedExercises(db)
    expect(secondCount).toBe(0)
  })

  it("stores exercises with correct data", () => {
    seedExercises(db)
    const bench = db.get<{
      name: string
      category: string
      primary_muscles: string
      equipment: string
      is_bodyweight: number
    }>("SELECT * FROM exercises WHERE name = ?", ["Barbell Bench Press"])

    expect(bench).toBeDefined()
    expect(bench!.category).toBe("compound")
    expect(JSON.parse(bench!.primary_muscles)).toEqual(["Chest"])
    expect(bench!.equipment).toBe("barbell")
    expect(bench!.is_bodyweight).toBe(0)
  })

  it("marks bodyweight exercises correctly", () => {
    seedExercises(db)
    const pushups = db.get<{ is_bodyweight: number }>(
      "SELECT is_bodyweight FROM exercises WHERE name = ?",
      ["Push-Ups"]
    )
    expect(pushups!.is_bodyweight).toBe(1)
  })
})

describe("initLocalDatabase", () => {
  let db: SqliteDatabase

  beforeEach(() => {
    db = createTestDb()
  })

  it("creates tables, user, and seeds exercises in one call", async () => {
    await initLocalDatabase(db, { deviceUserId: "test-user-123" })

    const user = db.get<{ id: string; name: string }>(
      "SELECT * FROM users WHERE id = ?",
      ["test-user-123"]
    )
    expect(user).toBeDefined()
    expect(user!.name).toBe("Local User")

    const exercises = db.all("SELECT * FROM exercises")
    expect(exercises.length).toBe(55)
  })

  it("does not recreate user on second init", async () => {
    await initLocalDatabase(db, { deviceUserId: "test-user-123" })
    await initLocalDatabase(db, { deviceUserId: "test-user-123" })

    const users = db.all("SELECT * FROM users")
    expect(users.length).toBe(1)
  })

  it("skips seed when skipSeed is true", async () => {
    await initLocalDatabase(db, { skipSeed: true })

    const exercises = db.all("SELECT * FROM exercises")
    expect(exercises.length).toBe(0)
  })

  it("works without a deviceUserId", async () => {
    await initLocalDatabase(db)

    const users = db.all("SELECT * FROM users")
    expect(users.length).toBe(0)

    const exercises = db.all("SELECT * FROM exercises")
    expect(exercises.length).toBe(55)
  })

  it("enforces foreign keys", async () => {
    await initLocalDatabase(db, { deviceUserId: "user-1" })

    // Inserting a workout with a valid user should work
    db.run(
      "INSERT INTO workouts (id, user_id, name) VALUES (?, ?, ?)",
      ["w1", "user-1", "Test Workout"]
    )

    // Inserting a workout with an invalid user should fail
    expect(() => {
      db.run(
        "INSERT INTO workouts (id, user_id, name) VALUES (?, ?, ?)",
        ["w2", "nonexistent-user", "Bad Workout"]
      )
    }).toThrow()
  })
})
