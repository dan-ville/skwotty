import type { AsyncDatabase } from "../db/async-database"
import type { SyncAccount, SyncState, SyncStorage, Changeset } from "./types"
import { applyRemoteChangeset, sortChangesetsByDependency } from "./conflict-resolution"

const SYNC_INTERVAL_MS = 60_000

export interface SyncProgress {
  phase: "pushing" | "pulling"
  batch: number
  itemsInBatch: number
  totalSoFar: number
}

export interface SyncClientOptions {
  db: AsyncDatabase
  localUserId: string
  account: SyncAccount
  storage: SyncStorage
  onStateChange?: (state: SyncState) => void
  onError?: (error: Error) => void
  onProgress?: (progress: SyncProgress) => void
}

export class SyncClient {
  private db: AsyncDatabase
  private localUserId: string
  private account: SyncAccount
  private storage: SyncStorage
  private state: SyncState = "idle"
  private intervalId: ReturnType<typeof setInterval> | null = null
  private onStateChange?: (state: SyncState) => void
  private onError?: (error: Error) => void
  private onProgress?: (progress: SyncProgress) => void
  private lastPullTimestamp: string = ""
  private lastPullId: string = ""

  constructor(opts: SyncClientOptions) {
    this.db = opts.db
    this.localUserId = opts.localUserId
    this.account = opts.account
    this.storage = opts.storage
    this.onStateChange = opts.onStateChange
    this.onError = opts.onError
    this.onProgress = opts.onProgress
  }

  async init(): Promise<void> {
    await this.db.execute(`
      CREATE TABLE IF NOT EXISTS _sync_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        table_name TEXT NOT NULL,
        row_id TEXT NOT NULL,
        operation TEXT NOT NULL,
        data TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        synced INTEGER NOT NULL DEFAULT 0
      )
    `)
    await this.db.execute(`
      CREATE INDEX IF NOT EXISTS idx_sync_log_unsynced ON _sync_log(synced, created_at)
    `)
    const storedTs = await this.storage.getItem(
      `sync_last_pull_${this.account.deviceId}`,
    )
    if (storedTs) this.lastPullTimestamp = storedTs
    const storedId = await this.storage.getItem(
      `sync_last_pull_id_${this.account.deviceId}`,
    )
    if (storedId) this.lastPullId = storedId
  }

  start(): void {
    if (this.intervalId) return
    this.sync()
    this.intervalId = setInterval(() => this.sync(), SYNC_INTERVAL_MS)
  }

  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
    this.setState("idle")
  }

  getState(): SyncState {
    return this.state
  }

  async sync(): Promise<void> {
    if (this.state === "syncing") return
    this.setState("syncing")
    try {
      await this.push()
      await this.pull()
      this.setState("idle")
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err))
      this.setState("error")
      this.onError?.(error)
    }
  }

  private async push(): Promise<void> {
    // Push in batches until all unsynced changes are sent
    let batch = 0
    let totalPushed = 0
    while (true) {
      const rows = await this.db.query<{
        id: number
        table_name: string
        row_id: string
        operation: string
        data: string | null
        created_at: string
      }>(
        `SELECT id, table_name, row_id, operation, data, created_at
         FROM _sync_log WHERE synced = 0 ORDER BY created_at ASC LIMIT 1000`,
      )
      if (rows.length === 0) break

      const changesets = rows.map((row) => ({
        id: crypto.randomUUID(),
        data: JSON.stringify({
          table: row.table_name,
          rowId: row.row_id,
          operation: row.operation,
          data: row.data ? JSON.parse(row.data) : null,
          timestamp: row.created_at,
        }),
      }))

      const res = await fetch(`${this.account.serverUrl}/sync/push`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.account.sessionId}`,
        },
        body: JSON.stringify({ deviceId: this.account.deviceId, changesets }),
      })
      if (!res.ok) throw new Error(`Push failed: ${res.status}`)

      const ids = rows.map((r) => r.id)
      const placeholders = ids.map(() => "?").join(",")
      await this.db.execute(
        `UPDATE _sync_log SET synced = 1 WHERE id IN (${placeholders})`,
        ids,
      )

      batch++
      totalPushed += rows.length
      this.onProgress?.({ phase: "pushing", batch, itemsInBatch: rows.length, totalSoFar: totalPushed })
    }
  }

  private async pull(): Promise<void> {
    // Pull in batches until all remote changes are applied
    let batch = 0
    let totalPulled = 0
    while (true) {
      const params = new URLSearchParams({
        deviceId: this.account.deviceId,
        since: this.lastPullTimestamp,
        ...(this.lastPullId ? { afterId: this.lastPullId } : {}),
      })
      const res = await fetch(
        `${this.account.serverUrl}/sync/pull?${params}`,
        {
          headers: { Authorization: `Bearer ${this.account.sessionId}` },
        },
      )
      if (!res.ok) throw new Error(`Pull failed: ${res.status}`)

      const { changesets } = (await res.json()) as {
        changesets: {
          id: string
          device_id: string
          data: string
          created_at: string
        }[]
      }
      if (changesets.length === 0) break

      // Parse all changesets, then sort by table dependency order
      // (parents before children) to avoid foreign key constraint failures
      const parsed = changesets.map((cs) => JSON.parse(cs.data) as Changeset)
      const sorted = sortChangesetsByDependency(parsed)

      // Apply entire batch in a transaction with FK checks off.
      // This is 10-100x faster than individual auto-committed inserts
      // because SQLite only flushes to OPFS once at commit.
      await this.db.execute("PRAGMA foreign_keys = OFF")
      try {
        await this.db.transaction(async (tx) => {
          for (const changeset of sorted) {
            try {
              await applyRemoteChangeset(tx, changeset, this.localUserId)
            } catch (e) {
              // Log and skip individual failures — don't abort the batch
              console.warn(`Sync apply failed for ${changeset.table}/${changeset.rowId}:`, e)
            }
          }
        })
      } finally {
        await this.db.execute("PRAGMA foreign_keys = ON")
      }

      // Use compound cursor (timestamp + id) to avoid skipping changesets
      // that share the same created_at second
      const last = changesets[changesets.length - 1]
      this.lastPullTimestamp = last.created_at
      this.lastPullId = last.id
      await this.storage.setItem(
        `sync_last_pull_${this.account.deviceId}`,
        last.created_at,
      )
      await this.storage.setItem(
        `sync_last_pull_id_${this.account.deviceId}`,
        last.id,
      )

      batch++
      totalPulled += changesets.length
      this.onProgress?.({ phase: "pulling", batch, itemsInBatch: changesets.length, totalSoFar: totalPulled })
    }
  }

  private setState(state: SyncState): void {
    this.state = state
    this.onStateChange?.(state)
  }
}

/**
 * Record a local change in the sync log.
 * Uses parameterized queries -- safe from SQL injection.
 */
/** Convert camelCase to snake_case */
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

export async function recordSyncChange(
  db: AsyncDatabase,
  table: string,
  rowId: string,
  operation: "INSERT" | "UPDATE" | "DELETE",
  data?: Record<string, unknown>,
): Promise<void> {
  // Convert camelCase DTO keys to snake_case DB column names
  // and filter out nested objects/arrays (relations) that aren't real columns
  let cleanData: Record<string, unknown> | null = null
  if (data) {
    cleanData = {}
    for (const [key, value] of Object.entries(data)) {
      const snakeKey = camelToSnake(key)
      // Skip nested objects and arrays — they're joined relations, not columns
      if (value !== null && typeof value === "object") continue
      cleanData[snakeKey] = value
    }
  }
  await db.execute(
    `INSERT INTO _sync_log (table_name, row_id, operation, data)
     VALUES (?, ?, ?, ?)`,
    [table, rowId, operation, cleanData ? JSON.stringify(cleanData) : null],
  )
}
