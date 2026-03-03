# Expo Phase 5: Sync & Multi-Device

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Enable multi-device sync so users can track workouts on mobile and view them on web (or vice versa). Opt-in sync via account creation on the sync server.

**Architecture:** Port the existing web sync client (`packages/web/src/lib/sync/`) to work with AsyncDatabase instead of SQLocal. The sync server is already fully built (Cloudflare Workers + D1). Mobile needs: sync client, account management (SecureStore), change tracking in core services, sync UI in settings.

---

## Task 21: Platform-Agnostic Sync Client in Core

Port the web's `SyncClient`, `recordSyncChange`, and `applyRemoteChangeset` to `@skwotty/core` so both web and mobile can use the same sync logic. The existing web sync code depends on `SQLocal` directly — refactor to use `AsyncDatabase`.

**Files:**
- Create `packages/core/src/sync/sync-client.ts`
- Create `packages/core/src/sync/conflict-resolution.ts`
- Create `packages/core/src/sync/types.ts`
- Update `packages/core/src/index.ts` (export sync module)

### types.ts

```typescript
export type SyncState = "idle" | "syncing" | "error" | "offline"

export interface SyncAccount {
  serverUrl: string
  sessionId: string
  userId: string
  deviceId: string
}

export interface Changeset {
  table: string
  rowId: string
  operation: "INSERT" | "UPDATE" | "DELETE"
  data: Record<string, unknown> | null
  timestamp: string
}

export interface SyncStorage {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
  removeItem(key: string): Promise<void>
}
```

Key design: `SyncStorage` abstracts `localStorage` (web) vs `SecureStore` (mobile).

### sync-client.ts

Port from `packages/web/src/lib/sync/sync-client.ts` with these changes:
- Replace `SQLocal` with `AsyncDatabase`
- Replace `localStorage` with `SyncStorage` interface
- Replace `sq.exec()` raw query format with `db.query()` / `db.execute()`
- Use parameterized queries instead of string interpolation (fix SQL injection in `recordSyncChange`)
- Push: `db.query()` for SELECT unsynced rows, `db.execute()` for UPDATE synced
- Pull: call `applyRemoteChangeset(db, changeset, localUserId)`

```typescript
import type { AsyncDatabase } from "../db/async-database"
import type { SyncAccount, SyncState, SyncStorage, Changeset } from "./types"
import { applyRemoteChangeset } from "./conflict-resolution"

const SYNC_INTERVAL_MS = 60_000

export interface SyncClientOptions {
  db: AsyncDatabase
  localUserId: string
  account: SyncAccount
  storage: SyncStorage
  onStateChange?: (state: SyncState) => void
  onError?: (error: Error) => void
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
  private lastPullTimestamp: string = "1970-01-01T00:00:00Z"

  constructor(opts: SyncClientOptions) {
    this.db = opts.db
    this.localUserId = opts.localUserId
    this.account = opts.account
    this.storage = opts.storage
    this.onStateChange = opts.onStateChange
    this.onError = opts.onError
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
    const stored = await this.storage.getItem(`sync_last_pull_${this.account.deviceId}`)
    if (stored) this.lastPullTimestamp = stored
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

  getState(): SyncState { return this.state }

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
    const rows = await this.db.query<{
      id: number; table_name: string; row_id: string;
      operation: string; data: string | null; created_at: string
    }>(
      `SELECT id, table_name, row_id, operation, data, created_at
       FROM _sync_log WHERE synced = 0 ORDER BY created_at ASC LIMIT 100`
    )
    if (rows.length === 0) return

    const changesets = rows.map(row => ({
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

    // Mark as synced using parameterized query
    const ids = rows.map(r => r.id)
    const placeholders = ids.map(() => "?").join(",")
    await this.db.execute(
      `UPDATE _sync_log SET synced = 1 WHERE id IN (${placeholders})`,
      ids
    )
  }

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

    for (const cs of changesets) {
      const changeset: Changeset = JSON.parse(cs.data)
      await applyRemoteChangeset(this.db, changeset, this.localUserId)
    }

    const latest = changesets[changesets.length - 1].created_at
    this.lastPullTimestamp = latest
    await this.storage.setItem(`sync_last_pull_${this.account.deviceId}`, latest)
  }

  private setState(state: SyncState): void {
    this.state = state
    this.onStateChange?.(state)
  }
}

/**
 * Record a local change in the sync log.
 * Uses parameterized queries (no SQL injection).
 */
export async function recordSyncChange(
  db: AsyncDatabase,
  table: string,
  rowId: string,
  operation: "INSERT" | "UPDATE" | "DELETE",
  data?: Record<string, unknown>,
): Promise<void> {
  await db.execute(
    `INSERT INTO _sync_log (table_name, row_id, operation, data)
     VALUES (?, ?, ?, ?)`,
    [table, rowId, operation, data ? JSON.stringify(data) : null]
  )
}
```

### conflict-resolution.ts

Port from web version, using `AsyncDatabase` and parameterized queries:

```typescript
import type { AsyncDatabase } from "../db/async-database"
import type { Changeset } from "./types"

const SYNCABLE_TABLES = new Set([
  "exercises", "workouts", "workout_exercises", "workout_sets",
  "personal_records", "programs", "program_workouts",
  "coaching_invites", "coach_clients",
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
      // Table name is validated against SYNCABLE_TABLES whitelist above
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
  const placeholders = columns.map(() => "?").join(", ")
  const values = columns.map(col => {
    const val = allData[col]
    if (val === null || val === undefined) return null
    if (typeof val === "boolean") return val ? 1 : 0
    return val
  })

  // Table name validated against SYNCABLE_TABLES whitelist
  await db.execute(
    `INSERT OR REPLACE INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`,
    values
  )
}
```

### Export from core index

Add to `packages/core/src/index.ts`:
```typescript
export { SyncClient, recordSyncChange } from "./sync/sync-client"
export type { SyncClientOptions } from "./sync/sync-client"
export { applyRemoteChangeset } from "./sync/conflict-resolution"
export type { SyncState, SyncAccount, SyncStorage, Changeset } from "./sync/types"
```

---

## Task 22: Sync Account Management for Mobile

Account creation/login on mobile, stored in SecureStore. This is the auth flow to connect a device to the sync server.

**Files:**
- Create `packages/mobile/lib/sync-account.ts`
- Create `packages/mobile/lib/sync-storage.ts`
- Create `packages/mobile/components/sync/sync-login-modal.tsx`

### sync-storage.ts

Implements `SyncStorage` from core using `expo-secure-store`:

```typescript
import * as SecureStore from "expo-secure-store"
import type { SyncStorage } from "@skwotty/core"

export const secureSyncStorage: SyncStorage = {
  async getItem(key: string) {
    return await SecureStore.getItemAsync(key)
  },
  async setItem(key: string, value: string) {
    await SecureStore.setItemAsync(key, value)
  },
  async removeItem(key: string) {
    await SecureStore.deleteItemAsync(key)
  },
}
```

### sync-account.ts

Manages the sync account lifecycle. Stores account in SecureStore as JSON.

```typescript
import * as SecureStore from "expo-secure-store"
import * as Crypto from "expo-crypto"
import type { SyncAccount } from "@skwotty/core"

const SYNC_ACCOUNT_KEY = "skwotty-sync-account"
const SYNC_DEVICE_ID_KEY = "skwotty-sync-device-id"

export async function getSyncAccount(): Promise<SyncAccount | null> {
  const json = await SecureStore.getItemAsync(SYNC_ACCOUNT_KEY)
  return json ? JSON.parse(json) : null
}

export async function saveSyncAccount(account: SyncAccount): Promise<void> {
  await SecureStore.setItemAsync(SYNC_ACCOUNT_KEY, JSON.stringify(account))
}

export async function clearSyncAccount(): Promise<void> {
  await SecureStore.deleteItemAsync(SYNC_ACCOUNT_KEY)
}

export async function getOrCreateSyncDeviceId(): Promise<string> {
  let id = await SecureStore.getItemAsync(SYNC_DEVICE_ID_KEY)
  if (!id) {
    id = Crypto.randomUUID()
    await SecureStore.setItemAsync(SYNC_DEVICE_ID_KEY, id)
  }
  return id
}

/** Login to sync server, returns SyncAccount on success */
export async function loginToSyncServer(
  serverUrl: string,
  email: string,
  password: string,
): Promise<SyncAccount> {
  const deviceId = await getOrCreateSyncDeviceId()

  const res = await fetch(`${serverUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  })

  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error((data as any).error || `Login failed: ${res.status}`)
  }

  const { userId, sessionId } = (await res.json()) as { userId: string; sessionId: string }
  const account: SyncAccount = { serverUrl, sessionId, userId, deviceId }
  await saveSyncAccount(account)
  return account
}

/** Create account on sync server */
export async function signupToSyncServer(
  serverUrl: string,
  email: string,
  password: string,
): Promise<SyncAccount> {
  const deviceId = await getOrCreateSyncDeviceId()

  const res = await fetch(`${serverUrl}/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  })

  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error((data as any).error || `Signup failed: ${res.status}`)
  }

  const { userId, sessionId } = (await res.json()) as { userId: string; sessionId: string }
  const account: SyncAccount = { serverUrl, sessionId, userId, deviceId }
  await saveSyncAccount(account)
  return account
}

/** Logout from sync server */
export async function logoutFromSyncServer(): Promise<void> {
  const account = await getSyncAccount()
  if (account) {
    try {
      await fetch(`${account.serverUrl}/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${account.sessionId}` },
      })
    } catch {
      // Ignore network errors on logout
    }
  }
  await clearSyncAccount()
}
```

### sync-login-modal.tsx

Modal with email/password form, toggle between login/signup:

```
[Modal]
  [Title: "Connect to Sync Server"]
  [Server URL input] (default: pre-filled, e.g. https://sync.skwotty.app)
  [Email input]
  [Password input]
  [Login / Create Account toggle]
  [Submit button]
  [Error text if failed]
  [Cancel button]
```

- Use `useState` for form fields and loading/error state
- On submit: call `loginToSyncServer()` or `signupToSyncServer()`
- On success: call `onSuccess(account)` callback
- Style: dark theme matching app (`bg-card`, `border-border`, `text-foreground`)

---

## Task 23: Sync Integration + Context

Wire the sync client into the app lifecycle. Create a SyncContext that provides sync state and actions to all screens.

**Files:**
- Create `packages/mobile/lib/sync-context.tsx`
- Update `packages/mobile/app/_layout.tsx`

### sync-context.tsx

React context that manages the SyncClient lifecycle:

```typescript
import { createContext, useContext, useEffect, useState, useCallback, useRef } from "react"
import { SyncClient, type SyncState, type SyncAccount } from "@skwotty/core"
import { getDatabase } from "./database"
import { useUserId } from "./user-context"
import { getSyncAccount, clearSyncAccount } from "./sync-account"
import { secureSyncStorage } from "./sync-storage"

interface SyncContextValue {
  state: SyncState
  account: SyncAccount | null
  isEnabled: boolean
  lastSyncTime: string | null
  syncNow: () => Promise<void>
  connect: (account: SyncAccount) => Promise<void>
  disconnect: () => Promise<void>
}

const SyncContext = createContext<SyncContextValue>({
  state: "idle",
  account: null,
  isEnabled: false,
  lastSyncTime: null,
  syncNow: async () => {},
  connect: async () => {},
  disconnect: async () => {},
})

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const userId = useUserId()
  const [state, setState] = useState<SyncState>("idle")
  const [account, setAccount] = useState<SyncAccount | null>(null)
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(null)
  const clientRef = useRef<SyncClient | null>(null)

  // Load saved account on mount
  useEffect(() => {
    getSyncAccount().then(saved => {
      if (saved) setAccount(saved)
    })
  }, [])

  // Initialize/teardown sync client when account changes
  useEffect(() => {
    if (!account) {
      clientRef.current?.stop()
      clientRef.current = null
      return
    }

    const db = getDatabase()
    const client = new SyncClient({
      db,
      localUserId: userId,
      account,
      storage: secureSyncStorage,
      onStateChange: (s) => {
        setState(s)
        if (s === "idle") setLastSyncTime(new Date().toISOString())
      },
      onError: (err) => console.warn("Sync error:", err.message),
    })

    clientRef.current = client
    client.init().then(() => client.start())

    return () => { client.stop() }
  }, [account, userId])

  const syncNow = useCallback(async () => {
    await clientRef.current?.sync()
  }, [])

  const connect = useCallback(async (newAccount: SyncAccount) => {
    setAccount(newAccount)
  }, [])

  const disconnect = useCallback(async () => {
    clientRef.current?.stop()
    clientRef.current = null
    await clearSyncAccount()
    setAccount(null)
    setState("idle")
  }, [])

  return (
    <SyncContext.Provider value={{
      state, account, isEnabled: !!account,
      lastSyncTime, syncNow, connect, disconnect,
    }}>
      {children}
    </SyncContext.Provider>
  )
}

export function useSync() {
  return useContext(SyncContext)
}
```

### Update _layout.tsx

Wrap the app in `SyncProvider` (inside `UserIdProvider`, after DB is initialized):

```tsx
<QueryClientProvider client={queryClient}>
  <UserIdProvider value={userId}>
    <SyncProvider>
      <Slot />
    </SyncProvider>
  </UserIdProvider>
</QueryClientProvider>
```

---

## Task 24: Settings Screen + Sync UI

Add a Settings tab with sync account management, sync status, and manual sync trigger.

**Files:**
- Create `packages/mobile/app/(tabs)/settings.tsx`
- Update `packages/mobile/app/(tabs)/_layout.tsx` (add Settings tab)

### settings.tsx

```
[ScrollView]
  [Section: Sync]
    if not connected:
      [Connect to Sync Server] → opens SyncLoginModal
    if connected:
      [Sync Status: idle/syncing/error] with colored dot
      [Last synced: 2 min ago]
      [Sync Now button]
      [Server: https://sync.skwotty.app]
      [Account: user@email.com] (from account)
      [Disconnect button] → confirmation → logoutFromSyncServer()

  [Section: About]
    [App version]
    [Device ID (truncated)]
```

### _layout.tsx update

Add a 5th tab for Settings with the `Settings` (lucide) icon.

---

## Task 25: Change Tracking in Services

The sync log must be populated when data changes. Add a `recordSyncChange` call after every write operation in the core services. This is done via a wrapper/decorator pattern — not modifying core services directly (they shouldn't know about sync). Instead, create a service wrapper on mobile that intercepts mutations and records changes.

**Files:**
- Create `packages/mobile/lib/sync-recorder.ts`
- Update `packages/mobile/lib/services.ts`

### sync-recorder.ts

Wraps service methods to record changes after successful writes:

```typescript
import { recordSyncChange, type AsyncDatabase } from "@skwotty/core"

/**
 * Check if _sync_log table exists (only record changes if sync has been initialized)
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
```

### services.ts update

Wrap the core services to add sync change tracking. For each mutation method, call `maybeRecordSyncChange` after the core service completes. Focus on the main data tables:

- **workouts**: create, update (status change), delete
- **exercises**: create, delete (custom only)
- **workout_exercises**: addExercise, removeExercise
- **workout_sets**: addSet, updateSet, deleteSet

Pattern: wrap each service's mutation methods. The query methods (getAll, getById, etc.) don't need wrapping.

```typescript
// Example wrapper for workouts.create:
const originalCreate = services.workouts.create.bind(services.workouts)
services.workouts.create = async (userId, data) => {
  const result = await originalCreate(userId, data)
  await maybeRecordSyncChange(db, "workouts", result.id, "INSERT", result)
  return result
}
```

Do this for all mutating service methods. Keep it simple — wrap at the `getServices()` level.

---

## Commit Strategy

1. `feat(core): add platform-agnostic sync client with parameterized queries`
2. `feat(mobile): add sync account management and login modal`
3. `feat(mobile): add sync context and wire into app layout`
4. `feat(mobile): add settings screen with sync UI`
5. `feat(mobile): add sync change tracking to service mutations`
