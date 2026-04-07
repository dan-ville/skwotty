import type { AsyncDatabase } from "../db/async-database"
import type { Changeset } from "./types"

const SAFE_COLUMN = /^[a-zA-Z_][a-zA-Z0-9_]*$/

function validateColumns(columns: string[]): void {
  for (const col of columns) {
    if (!SAFE_COLUMN.test(col)) {
      throw new Error(`Invalid column name in sync data: ${col}`)
    }
  }
}

/** Convert camelCase keys to snake_case to match SQLite column names */
function camelToSnake(key: string): string {
  return key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)
}

function toSnakeCaseKeys(data: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(data)) {
    result[camelToSnake(key)] = value
  }
  return result
}

/** Known columns for each syncable table — only these get written to the DB */
const TABLE_COLUMNS: Record<string, Set<string>> = {
  workouts: new Set([
    "id", "user_id", "name", "description", "status", "started_at",
    "completed_at", "duration_sec", "notes", "bodyweight", "last_used_at",
    "source_workout_id", "program_workout_id",
  ]),
  workout_exercises: new Set([
    "id", "workout_id", "exercise_id", "order", "superset_group",
    "notes", "is_warmup", "rest_seconds", "weight_unit",
    "is_bodyweight", "track_duration",
  ]),
  workout_sets: new Set([
    "id", "workout_exercise_id", "set_number", "set_type", "weight",
    "reps", "rpe", "rir", "completed", "completed_at", "duration_sec",
    "distance", "is_bodyweight",
  ]),
  exercises: new Set([
    "id", "user_id", "name", "category", "primary_muscles",
    "secondary_muscles", "equipment", "instructions", "is_custom",
    "is_bodyweight", "created_at",
  ]),
  personal_records: new Set([
    "id", "user_id", "exercise_id", "record_type", "value", "achieved_at",
  ]),
  programs: new Set([
    "id", "coach_id", "client_id", "name", "description", "start_date",
    "weeks", "status", "created_at", "updated_at",
  ]),
  program_workouts: new Set([
    "id", "program_id", "name", "day_of_week", "week_number", "order",
    "source_workout_id",
  ]),
  coaching_invites: new Set([
    "id", "coach_id", "email", "token", "created_at", "claimed_at",
  ]),
  coach_clients: new Set([
    "id", "coach_id", "client_id", "status", "invited_at", "accepted_at",
  ]),
}

const SYNCABLE_TABLES = new Set(Object.keys(TABLE_COLUMNS))

/**
 * Dependency order for applying sync changesets.
 * Lower number = apply first. Parent tables before children.
 */
const TABLE_APPLY_ORDER: Record<string, number> = {
  exercises: 0,
  workouts: 1,
  workout_exercises: 2,
  workout_sets: 3,
  personal_records: 4,
  programs: 5,
  program_workouts: 6,
  coaching_invites: 7,
  coach_clients: 8,
}

/** Sort changesets so parent rows are applied before children. */
export function sortChangesetsByDependency(changesets: Changeset[]): Changeset[] {
  return [...changesets].sort((a, b) => {
    const orderA = TABLE_APPLY_ORDER[a.table] ?? 99
    const orderB = TABLE_APPLY_ORDER[b.table] ?? 99
    return orderA - orderB
  })
}

/** Tables whose `user_id` column should be remapped to the local device user */
const USER_OWNED_TABLES = new Set([
  "workouts", "exercises", "personal_records",
])

export async function applyRemoteChangeset(
  db: AsyncDatabase,
  changeset: Changeset,
  localUserId: string,
): Promise<void> {
  const { table, rowId, operation, data } = changeset
  if (!SYNCABLE_TABLES.has(table)) return

  switch (operation) {
    case "INSERT":
    case "UPDATE": {
      if (!data) return
      // Remap user_id to local device user so foreign keys are satisfied
      const remapped = USER_OWNED_TABLES.has(table)
        ? { ...data, user_id: localUserId, userId: localUserId }
        : data
      await upsertRow(db, table, rowId, remapped)
      break
    }
    case "DELETE": {
      await db.execute(`DELETE FROM ${table} WHERE id = ?`, [rowId])
      break
    }
  }
}

async function upsertRow(
  db: AsyncDatabase,
  table: string,
  rowId: string,
  data: Record<string, unknown>,
): Promise<void> {
  // Convert camelCase DTO keys to snake_case DB column names
  const snakeData = toSnakeCaseKeys(data)
  snakeData.id = rowId

  // Filter to only known columns — drop nested objects, relations, etc.
  const validColumns = TABLE_COLUMNS[table]
  const allData: Record<string, unknown> = {}
  if (validColumns) {
    for (const [key, value] of Object.entries(snakeData)) {
      if (validColumns.has(key) && typeof value !== "object") {
        allData[key] = value
      } else if (validColumns.has(key) && value === null) {
        allData[key] = null
      } else if (key === "id") {
        allData[key] = value
      }
    }
  } else {
    Object.assign(allData, snakeData)
  }

  const columns = Object.keys(allData)
  if (columns.length === 0) return

  validateColumns(columns)
  const placeholders = columns.map(() => "?").join(", ")
  const values = columns.map((col) => {
    const val = allData[col]
    if (val === null || val === undefined) return null
    if (typeof val === "boolean") return val ? 1 : 0
    return val
  })

  await db.execute(
    `INSERT OR REPLACE INTO ${table} (${columns.map((c) => `"${c}"`).join(", ")}) VALUES (${placeholders})`,
    values,
  )
}
