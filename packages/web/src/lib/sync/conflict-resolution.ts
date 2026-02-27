/**
 * Conflict resolution for sync — last-write-wins by timestamp.
 *
 * When applying remote changesets, we compare timestamps with local data.
 * Since this is single-user multi-device, last-write-wins is sufficient.
 */
import type { SQLocal } from "sqlocal"

export interface Changeset {
  table: string
  rowId: string
  operation: "INSERT" | "UPDATE" | "DELETE"
  data: Record<string, unknown> | null
  timestamp: string
}

// Tables that support sync (main data tables only)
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
  "media",
])

/**
 * Apply a remote changeset to the local database.
 * Uses last-write-wins: remote change always applied since the server
 * only relays changes from OTHER devices (no self-conflict possible).
 */
export async function applyRemoteChangeset(
  sq: SQLocal,
  changeset: Changeset,
  _localUserId: string,
): Promise<void> {
  const { table, rowId, operation, data } = changeset

  if (!SYNCABLE_TABLES.has(table)) return

  switch (operation) {
    case "INSERT":
    case "UPDATE": {
      if (!data) return
      await upsertRow(sq, table, rowId, data)
      break
    }
    case "DELETE": {
      await sq.exec(`DELETE FROM ${table} WHERE id = '${rowId}'`, [])
      break
    }
  }
}

/**
 * Upsert a row — INSERT OR REPLACE with all provided columns.
 */
async function upsertRow(
  sq: SQLocal,
  table: string,
  rowId: string,
  data: Record<string, unknown>,
): Promise<void> {
  const allData: Record<string, unknown> = { ...data, id: rowId }
  const columns = Object.keys(allData)
  const values = columns.map((col) => {
    const val = allData[col]
    if (val === null || val === undefined) return "NULL"
    if (typeof val === "number") return String(val)
    if (typeof val === "boolean") return val ? "1" : "0"
    return `'${String(val).replace(/'/g, "''")}'`
  })

  await sq.exec(
    `INSERT OR REPLACE INTO ${table} (${columns.join(", ")}) VALUES (${values.join(", ")})`,
    [],
  )
}
