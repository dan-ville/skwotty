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

const SYNCABLE_TABLES = new Set([
  "exercises",
  "workouts",
  "workout_exercises",
  "workout_sets",
  "personal_records",
  "programs",
  "program_workouts",
  "coaching_invites",
  "coach_clients",
])

export async function applyRemoteChangeset(
  db: AsyncDatabase,
  changeset: Changeset,
  _localUserId: string,
): Promise<void> {
  const { table, rowId, operation, data } = changeset
  if (!SYNCABLE_TABLES.has(table)) return

  switch (operation) {
    case "INSERT":
    case "UPDATE": {
      if (!data) return
      await upsertRow(db, table, rowId, data)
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
  const allData: Record<string, unknown> = { ...data, id: rowId }
  const columns = Object.keys(allData)
  validateColumns(columns)
  const placeholders = columns.map(() => "?").join(", ")
  const values = columns.map((col) => {
    const val = allData[col]
    if (val === null || val === undefined) return null
    if (typeof val === "boolean") return val ? 1 : 0
    return val
  })

  await db.execute(
    `INSERT OR REPLACE INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`,
    values,
  )
}
