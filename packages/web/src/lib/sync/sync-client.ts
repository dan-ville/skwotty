/**
 * Sync client — pushes local changesets to the server and pulls remote ones.
 * Sync is opt-in: the app works fully offline without it.
 *
 * Flow:
 * 1. Local writes are tracked in a `_sync_log` table
 * 2. On sync, client pushes unsynced log entries to the server
 * 3. Client pulls changesets from other devices
 * 4. Remote changesets are applied locally via last-write-wins
 */
import type { SQLocal } from "sqlocal"
import { applyRemoteChangeset, type Changeset } from "./conflict-resolution"

export type SyncState = "idle" | "syncing" | "error" | "offline"

export interface SyncAccount {
  serverUrl: string
  sessionId: string
  userId: string
  deviceId: string
}

export interface SyncClientOptions {
  sq: SQLocal
  localUserId: string
  account: SyncAccount
  onStateChange?: (state: SyncState) => void
  onError?: (error: Error) => void
}

const SYNC_INTERVAL_MS = 60_000 // 1 minute

export class SyncClient {
  private sq: SQLocal
  private localUserId: string
  private account: SyncAccount
  private state: SyncState = "idle"
  private intervalId: ReturnType<typeof setInterval> | null = null
  private onStateChange?: (state: SyncState) => void
  private onError?: (error: Error) => void
  private lastPullTimestamp: string = "1970-01-01T00:00:00Z"

  constructor(opts: SyncClientOptions) {
    this.sq = opts.sq
    this.localUserId = opts.localUserId
    this.account = opts.account
    this.onStateChange = opts.onStateChange
    this.onError = opts.onError
  }

  /** Initialize the sync log table if it doesn't exist */
  async init(): Promise<void> {
    await this.sq.exec(`
      CREATE TABLE IF NOT EXISTS _sync_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        table_name TEXT NOT NULL,
        row_id TEXT NOT NULL,
        operation TEXT NOT NULL,
        data TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        synced INTEGER NOT NULL DEFAULT 0
      )
    `, [])
    await this.sq.exec(`
      CREATE INDEX IF NOT EXISTS idx_sync_log_unsynced ON _sync_log(synced, created_at)
    `, [])

    // Load last pull timestamp from local storage
    const stored = localStorage.getItem(`sync_last_pull_${this.account.deviceId}`)
    if (stored) this.lastPullTimestamp = stored
  }

  /** Start periodic sync */
  start(): void {
    if (this.intervalId) return
    this.sync() // sync immediately
    this.intervalId = setInterval(() => this.sync(), SYNC_INTERVAL_MS)
  }

  /** Stop periodic sync */
  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
    this.setState("idle")
  }

  /** Get current sync state */
  getState(): SyncState {
    return this.state
  }

  /** Trigger a manual sync */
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

  /** Push unsynced local changes to the server */
  private async push(): Promise<void> {
    const rawResult = await this.sq.exec(
      `SELECT * FROM _sync_log WHERE synced = 0 ORDER BY created_at ASC LIMIT 100`, [],
    )
    const rows = (rawResult.rows as any[][]).map((row) => {
      const obj: any = {}
      for (let i = 0; i < rawResult.columns.length; i++) {
        obj[rawResult.columns[i]] = row[i]
      }
      return obj
    })

    if (rows.length === 0) return

    const changesets = rows.map((row: any) => ({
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
      body: JSON.stringify({
        deviceId: this.account.deviceId,
        changesets,
      }),
    })

    if (!res.ok) throw new Error(`Push failed: ${res.status}`)

    // Mark as synced
    const ids = rows.map((r: any) => r.id).join(",")
    await this.sq.exec(`UPDATE _sync_log SET synced = 1 WHERE id IN (${ids})`, [])
  }

  /** Pull changes from other devices */
  private async pull(): Promise<void> {
    const params = new URLSearchParams({
      deviceId: this.account.deviceId,
      since: this.lastPullTimestamp,
    })

    const res = await fetch(`${this.account.serverUrl}/sync/pull?${params}`, {
      headers: { Authorization: `Bearer ${this.account.sessionId}` },
    })

    if (!res.ok) throw new Error(`Pull failed: ${res.status}`)

    const { changesets } = (await res.json()) as {
      changesets: { id: string; device_id: string; data: string; created_at: string }[]
    }

    if (changesets.length === 0) return

    // Apply each changeset
    for (const cs of changesets) {
      const changeset: Changeset = JSON.parse(cs.data)
      await applyRemoteChangeset(this.sq, changeset, this.localUserId)
    }

    // Update last pull timestamp
    const latest = changesets[changesets.length - 1].created_at
    this.lastPullTimestamp = latest
    localStorage.setItem(`sync_last_pull_${this.account.deviceId}`, latest)
  }

  private setState(state: SyncState): void {
    this.state = state
    this.onStateChange?.(state)
  }
}

/**
 * Record a local change in the sync log.
 * Call this from services after any write operation.
 */
export async function recordSyncChange(
  sq: SQLocal,
  table: string,
  rowId: string,
  operation: "INSERT" | "UPDATE" | "DELETE",
  data?: Record<string, unknown>,
): Promise<void> {
  await sq.exec(
    `INSERT INTO _sync_log (table_name, row_id, operation, data)
     VALUES ('${table}', '${rowId}', '${operation}', ${data ? `'${JSON.stringify(data).replace(/'/g, "''")}'` : "NULL"})`,
    [],
  )
}
