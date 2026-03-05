import { recordSyncChange } from "@skwotty/core"
import type { AsyncDatabase } from "@skwotty/core"

/**
 * Check if _sync_log table exists (only record changes if sync has been initialized).
 * Caches the result to avoid repeated queries.
 */
let syncLogExists: boolean | null = null

async function hasSyncLog(db: AsyncDatabase): Promise<boolean> {
  if (syncLogExists !== null) return syncLogExists
  const result = await db.queryFirst<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type='table' AND name='_sync_log'`
  )
  syncLogExists = !!result
  return syncLogExists
}

export function resetSyncLogCache(): void {
  syncLogExists = null
}

/**
 * Record a sync change if sync is initialized.
 * Safe to call even when sync is not set up — silently no-ops.
 */
export async function maybeRecordSyncChange(
  db: AsyncDatabase,
  table: string,
  rowId: string,
  operation: "INSERT" | "UPDATE" | "DELETE",
  data?: Record<string, unknown>,
): Promise<void> {
  if (!(await hasSyncLog(db))) return
  await recordSyncChange(db, table, rowId, operation, data)
}
