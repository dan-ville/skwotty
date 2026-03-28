# Replace SQLocal with @subframe7536/sqlite-wasm Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace SQLocal with `@subframe7536/sqlite-wasm` using IndexedDB storage to eliminate COEP/COOP header requirements that block the SQLocal web worker.

**Architecture:** Swap the browser SQLite engine from SQLocal (OPFS-backed, requires SharedArrayBuffer/COEP/COOP) to `@subframe7536/sqlite-wasm` with `useIdbStorage` (IndexedDB-backed, no special headers). The `AsyncDatabase` interface from `@skwotty/core` stays unchanged — only the adapter layer and initialization code change. All files that directly import from `sqlocal` get updated to use the new library's API.

**Tech Stack:** `@subframe7536/sqlite-wasm` (wa-sqlite wrapper with IDB VFS), Vite, TypeScript

---

### File Structure

| Action | File | Responsibility |
|--------|------|---------------|
| Delete | `src/lib/sqlocal-adapter.ts` | Old SQLocal adapter |
| Create | `src/lib/sqlite-wasm-adapter.ts` | New adapter bridging `@subframe7536/sqlite-wasm` to `AsyncDatabase` |
| Rewrite | `src/lib/database.ts` | Init database with new library, expose raw `run` function |
| Modify | `src/lib/services.ts` | Update import from sqlocal-adapter to sqlite-wasm-adapter |
| Modify | `src/lib/migration/importer.ts` | Replace `SQLocal` type with new `DatabaseHandle` type |
| Modify | `src/lib/data-io/import/index.ts` | Replace `getSQLocal()` with new database accessor |
| Modify | `src/lib/api/client/index.ts` | Update import from database.ts |
| Modify | `src/routes/_app.tsx` | Update imports from database.ts and services.ts |
| Modify | `src/lib/sync/sync-context.tsx` | Update imports from sqlocal-adapter and database |
| Modify | `vite.config.ts` | Remove sqlocal plugin and worker config |
| Modify | `vercel.json` | Remove COOP/COEP headers |
| Modify | `public/_headers` | Remove COOP/COEP headers |
| Modify | `package.json` | Swap sqlocal for @subframe7536/sqlite-wasm |

---

### Task 1: Install new dependency, remove old

**Files:**
- Modify: `packages/web/package.json`

- [ ] **Step 1: Remove sqlocal, install @subframe7536/sqlite-wasm**

```bash
cd packages/web
pnpm remove sqlocal
pnpm add @subframe7536/sqlite-wasm
```

- [ ] **Step 2: Verify installation**

```bash
ls node_modules/@subframe7536/sqlite-wasm/dist/
```

Expected: Directory exists with JS/WASM files.

- [ ] **Step 3: Commit**

```bash
git add packages/web/package.json pnpm-lock.yaml
git commit -m "chore: replace sqlocal with @subframe7536/sqlite-wasm"
```

---

### Task 2: Create the new sqlite-wasm adapter

**Files:**
- Create: `packages/web/src/lib/sqlite-wasm-adapter.ts`
- Delete: `packages/web/src/lib/sqlocal-adapter.ts`

- [ ] **Step 1: Create sqlite-wasm-adapter.ts**

```typescript
/**
 * @subframe7536/sqlite-wasm AsyncDatabase adapter.
 * Wraps the sqlite-wasm run() function to conform to @skwotty/core's AsyncDatabase interface.
 */
import type { AsyncDatabase } from "@skwotty/core"
import type { SQLiteDB } from "@subframe7536/sqlite-wasm"

export function createSqliteWasmAdapter(db: SQLiteDB): AsyncDatabase {
  return {
    async execute(sql: string, params?: unknown[]): Promise<void> {
      await db.run(sql, params as any[])
    },

    async query<T>(sql: string, params?: unknown[]): Promise<T[]> {
      const rows = await db.run(sql, params as any[])
      return rows as T[]
    },

    async queryFirst<T>(sql: string, params?: unknown[]): Promise<T | null> {
      const rows = await db.run(sql, params as any[])
      return (rows[0] as T) ?? null
    },

    async transaction<T>(fn: (db: AsyncDatabase) => Promise<T>): Promise<T> {
      const self = this as AsyncDatabase
      await db.run("BEGIN")
      try {
        const result = await fn(self)
        await db.run("COMMIT")
        return result
      } catch (e) {
        await db.run("ROLLBACK")
        throw e
      }
    },
  }
}
```

- [ ] **Step 2: Delete the old sqlocal-adapter.ts**

```bash
rm packages/web/src/lib/sqlocal-adapter.ts
```

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/lib/sqlite-wasm-adapter.ts
git add packages/web/src/lib/sqlocal-adapter.ts
git commit -m "feat: add sqlite-wasm adapter, remove sqlocal adapter"
```

---

### Task 3: Rewrite database.ts

**Files:**
- Rewrite: `packages/web/src/lib/database.ts`

The key change: replace `new SQLocal("skwotty.sqlite3")` with `initSQLite(useIdbStorage("skwotty"))`. The `getSQLocal()` function becomes `getDb()` returning the `SQLiteDB` instance. The `initDatabaseManually` function switches from `sq.sql` template tags and `sq.exec()` to `db.run()`.

- [ ] **Step 1: Rewrite database.ts**

```typescript
import { initSQLite, type SQLiteDB } from "@subframe7536/sqlite-wasm"
import { useIdbStorage } from "@subframe7536/sqlite-wasm/idb"
import type { SqliteDatabase } from "@skwotty/core"

let dbInstance: SqliteDatabase | null = null
let sqliteDb: SQLiteDB | null = null

/**
 * Get or initialize the local SQLite database for the browser.
 * Uses @subframe7536/sqlite-wasm with IndexedDB storage — no COEP/COOP needed.
 */
export async function getDatabase(deviceUserId: string): Promise<SqliteDatabase> {
  if (dbInstance) return dbInstance

  sqliteDb = await initSQLite(useIdbStorage("skwotty"))

  await initDatabaseManually(sqliteDb, deviceUserId)

  // Return a SqliteDatabase adapter for type compatibility.
  // Sync methods throw — all real queries use the async SQLiteDB instance.
  dbInstance = {
    exec(sql: string) {
      throw new Error("Use async database queries in browser context")
    },
    run(sql: string, params?: unknown[]) {
      throw new Error("Use async database queries in browser context")
    },
    get<T = unknown>(sql: string, params?: unknown[]): T | undefined {
      throw new Error("Use async database queries in browser context")
    },
    all<T = unknown>(sql: string, params?: unknown[]): T[] {
      throw new Error("Use async database queries in browser context")
    },
  }

  return dbInstance
}

async function initDatabaseManually(db: SQLiteDB, deviceUserId: string): Promise<void> {
  // Enable foreign keys
  await db.run("PRAGMA foreign_keys = ON")

  // Create version table
  await db.run(`
    CREATE TABLE IF NOT EXISTS _schema_version (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `)

  // Check current version
  const rows = await db.run("SELECT MAX(version) as version FROM _schema_version")
  const currentVersion = (rows[0] as any)?.version ?? 0

  if (currentVersion < 1) {
    const { SCHEMA_V1 } = await import("@skwotty/core")

    const statements = SCHEMA_V1
      .split(/;\s*\n/)
      .map((s: string) => s.trim())
      .filter((s: string) => s.length > 0 && !s.startsWith("--"))

    for (const statement of statements) {
      await db.run(statement)
    }

    await db.run("INSERT INTO _schema_version (version) VALUES (?)", [1])
    console.log("Applied migration v1: Initial schema")
  }

  if (currentVersion < 2) {
    await db.run(`CREATE TABLE IF NOT EXISTS media (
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
    )`)
    await db.run("CREATE INDEX IF NOT EXISTS idx_media_user_id ON media(user_id)")
    await db.run("CREATE INDEX IF NOT EXISTS idx_media_entity ON media(entity_type, entity_id)")
    await db.run("INSERT INTO _schema_version (version) VALUES (?)", [2])
    console.log("Applied migration v2: Media table")
  }

  // Create device user if doesn't exist
  const existingUser = await db.run("SELECT id FROM users WHERE id = ?", [deviceUserId])
  if (existingUser.length === 0) {
    await db.run("INSERT INTO users (id, name) VALUES (?, ?)", [deviceUserId, "Local User"])
    console.log(`Created device user: ${deviceUserId}`)
  }

  // Seed exercises if empty
  const exerciseCount = await db.run("SELECT COUNT(*) as count FROM exercises WHERE is_custom = 0")
  if ((exerciseCount[0] as any)?.count === 0) {
    const { defaultExercises } = await import("@skwotty/core")
    for (const ex of defaultExercises) {
      await db.run(
        `INSERT INTO exercises (id, user_id, name, category, primary_muscles, secondary_muscles, equipment, is_custom, is_bodyweight)
         VALUES (?, NULL, ?, ?, ?, ?, ?, 0, ?)`,
        [crypto.randomUUID(), ex.name, ex.category, JSON.stringify(ex.primaryMuscles), JSON.stringify(ex.secondaryMuscles), ex.equipment, ex.isBodyweight ? 1 : 0]
      )
    }
    console.log(`Seeded ${defaultExercises.length} exercises.`)
  }
}

/**
 * Get the raw SQLiteDB instance for direct async queries.
 */
export function getDb(): SQLiteDB | null {
  return sqliteDb
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/web/src/lib/database.ts
git commit -m "feat: rewrite database.ts to use @subframe7536/sqlite-wasm with IDB storage"
```

---

### Task 4: Update services.ts

**Files:**
- Modify: `packages/web/src/lib/services.ts`

Change the import from `sqlocal` type to `SQLiteDB` type, and from `sqlocal-adapter` to `sqlite-wasm-adapter`.

- [ ] **Step 1: Update imports and createLocalServices signature**

Replace lines 6-7:

```typescript
import type { SQLocal } from "sqlocal"
import { createSQLocalAdapter } from "./sqlocal-adapter"
```

With:

```typescript
import type { SQLiteDB } from "@subframe7536/sqlite-wasm"
import { createSqliteWasmAdapter } from "./sqlite-wasm-adapter"
```

- [ ] **Step 2: Update createLocalServices function signature**

Replace line 152:

```typescript
export function createLocalServices(sq: SQLocal, userId: string) {
```

With:

```typescript
export function createLocalServices(sq: SQLiteDB, userId: string) {
```

- [ ] **Step 3: Update adapter creation**

Replace line 153:

```typescript
  const db = createSQLocalAdapter(sq)
```

With:

```typescript
  const db = createSqliteWasmAdapter(sq)
```

- [ ] **Step 4: Commit**

```bash
git add packages/web/src/lib/services.ts
git commit -m "refactor: update services.ts to use sqlite-wasm adapter"
```

---

### Task 5: Update migration/importer.ts

**Files:**
- Modify: `packages/web/src/lib/migration/importer.ts`

Replace `SQLocal` type usage with `SQLiteDB`. The `execSql` helper calls `db.run()` instead of `sq.exec()`. The `sq.sql` template tag queries become `db.run()` with parameter binding.

- [ ] **Step 1: Update imports**

Replace line 5:

```typescript
import type { SQLocal } from "sqlocal"
```

With:

```typescript
import type { SQLiteDB } from "@subframe7536/sqlite-wasm"
```

- [ ] **Step 2: Update execSql helper**

Replace lines 168-170:

```typescript
async function execSql(sq: SQLocal, sql: string): Promise<void> {
  await sq.exec(sql, [])
}
```

With:

```typescript
async function execSql(db: SQLiteDB, sql: string): Promise<void> {
  await db.run(sql)
}
```

- [ ] **Step 3: Update importData function signature**

Replace lines 173-176 — change parameter name from `sq` to `db` and type from `SQLocal` to `SQLiteDB`:

```typescript
export async function importData(
  db: SQLiteDB,
  userId: string,
  data: MigrationData,
  onProgress?: (step: string, current: number, total: number) => void,
  options?: { skipSettings?: boolean; skipWorkoutIds?: Set<string> },
): Promise<ImportSummary> {
```

- [ ] **Step 4: Replace all `sq.sql` template tag queries with `db.run()`**

Replace the exercise query (lines 217-219):

```typescript
  const existingExercises = await sq.sql<{ id: string; name: string }>`
    SELECT id, name FROM exercises WHERE is_custom = 0 OR user_id = ${userId}
  `
```

With:

```typescript
  const existingExercises = await db.run(
    "SELECT id, name FROM exercises WHERE is_custom = 0 OR user_id = ?",
    [userId],
  ) as { id: string; name: string }[]
```

- [ ] **Step 5: Replace all remaining `sq` references with `db`**

Every call to `execSql(sq, ...)` becomes `execSql(db, ...)`. There are approximately 15 occurrences. Use find-and-replace: `execSql(sq,` → `execSql(db,`.

- [ ] **Step 6: Commit**

```bash
git add packages/web/src/lib/migration/importer.ts
git commit -m "refactor: update importer.ts to use sqlite-wasm"
```

---

### Task 6: Update data-io/import/index.ts

**Files:**
- Modify: `packages/web/src/lib/data-io/import/index.ts`

Replace `getSQLocal()` with `getDb()`. Replace `sq.sql` template tag queries with `db.run()`.

- [ ] **Step 1: Update imports**

Replace line 6:

```typescript
import { getSQLocal } from "@/lib/database"
```

With:

```typescript
import { getDb } from "@/lib/database"
```

- [ ] **Step 2: Update previewImport function**

Replace lines 59-64:

```typescript
  const sq = getSQLocal()
  if (sq && data.workouts.length > 0) {
    const userId = getDeviceUserId()
    const existingWorkouts = await sq.sql<{ name: string; started_at: string | null }>`
      SELECT name, started_at FROM workouts WHERE user_id = ${userId} AND status != 'template'
    `
```

With:

```typescript
  const db = getDb()
  if (db && data.workouts.length > 0) {
    const userId = getDeviceUserId()
    const existingWorkouts = await db.run(
      "SELECT name, started_at FROM workouts WHERE user_id = ? AND status != 'template'",
      [userId],
    ) as { name: string; started_at: string | null }[]
```

- [ ] **Step 3: Update executeImport function**

Replace lines 98-99:

```typescript
  const sq = getSQLocal()
  if (!sq) throw new Error("Database not initialized")
```

With:

```typescript
  const db = getDb()
  if (!db) throw new Error("Database not initialized")
```

Replace lines 106-108:

```typescript
    const existingWorkouts = await sq.sql<{ name: string; started_at: string | null }>`
      SELECT name, started_at FROM workouts WHERE user_id = ${userId} AND status != 'template'
    `
```

With:

```typescript
    const existingWorkouts = await db.run(
      "SELECT name, started_at FROM workouts WHERE user_id = ? AND status != 'template'",
      [userId],
    ) as { name: string; started_at: string | null }[]
```

Replace line 123:

```typescript
  return importData(sq, userId, data, onProgress, {
```

With:

```typescript
  return importData(db, userId, data, onProgress, {
```

- [ ] **Step 4: Commit**

```bash
git add packages/web/src/lib/data-io/import/index.ts
git commit -m "refactor: update data-io import to use sqlite-wasm"
```

---

### Task 7: Update api/client/index.ts

**Files:**
- Modify: `packages/web/src/lib/api/client/index.ts`

Replace `getSQLocal()` with `getDb()`, update `createLocalServices` call.

- [ ] **Step 1: Update imports**

Replace line 2:

```typescript
import { getSQLocal } from "../../database"
```

With:

```typescript
import { getDb } from "../../database"
```

- [ ] **Step 2: Update getServices function**

Replace lines 8-10:

```typescript
  const sq = getSQLocal()
  if (!sq) throw new Error("Database not initialized. Call initApi() first.")
  _services = createLocalServices(sq, getDeviceUserId())
```

With:

```typescript
  const db = getDb()
  if (!db) throw new Error("Database not initialized. Call initApi() first.")
  _services = createLocalServices(db, getDeviceUserId())
```

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/lib/api/client/index.ts
git commit -m "refactor: update api client to use sqlite-wasm"
```

---

### Task 8: Update _app.tsx

**Files:**
- Modify: `packages/web/src/routes/_app.tsx`

Replace `getSQLocal()` with `getDb()`.

- [ ] **Step 1: Update imports**

Replace line 8:

```typescript
import { getDatabase, getSQLocal } from "@/lib/database"
```

With:

```typescript
import { getDatabase, getDb } from "@/lib/database"
```

- [ ] **Step 2: Update AppLayout component**

Replace lines 27-29:

```typescript
    const sq = getSQLocal()
    if (sq) {
      setServices(createLocalServices(sq, getDeviceUserId()))
```

With:

```typescript
    const db = getDb()
    if (db) {
      setServices(createLocalServices(db, getDeviceUserId()))
```

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/routes/_app.tsx
git commit -m "refactor: update _app.tsx to use sqlite-wasm"
```

---

### Task 9: Update sync/sync-context.tsx

**Files:**
- Modify: `packages/web/src/lib/sync/sync-context.tsx`

Replace `createSQLocalAdapter` with `createSqliteWasmAdapter`, replace `getSQLocal` with `getDb`.

- [ ] **Step 1: Update imports**

Replace lines 5-6:

```typescript
import { createSQLocalAdapter } from "../sqlocal-adapter"
import { getSQLocal } from "../database"
```

With:

```typescript
import { createSqliteWasmAdapter } from "../sqlite-wasm-adapter"
import { getDb } from "../database"
```

- [ ] **Step 2: Update SyncProvider effect**

Replace lines 82-85:

```typescript
    const sq = getSQLocal()
    if (!sq) return

    const db = createSQLocalAdapter(sq)
```

With:

```typescript
    const sqliteDb = getDb()
    if (!sqliteDb) return

    const db = createSqliteWasmAdapter(sqliteDb)
```

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/lib/sync/sync-context.tsx
git commit -m "refactor: update sync context to use sqlite-wasm"
```

---

### Task 10: Update vite.config.ts — remove sqlocal plugin

**Files:**
- Modify: `packages/web/vite.config.ts`

Remove the `sqlocal/vite` import and plugin call. Remove the `worker: { format: "es" }` config (only needed for SQLocal's OPFS worker).

- [ ] **Step 1: Remove sqlocal import**

Remove line 6:

```typescript
import sqlocal from "sqlocal/vite"
```

- [ ] **Step 2: Remove sqlocal() from plugins array**

Remove `sqlocal(),` from the plugins array (line 14).

- [ ] **Step 3: Remove worker config**

Remove lines 32-34:

```typescript
  worker: {
    format: "es",
  },
```

- [ ] **Step 4: Verify the final vite.config.ts looks like:**

```typescript
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { TanStackRouterVite } from "@tanstack/router-plugin/vite"
import { VitePWA } from "vite-plugin-pwa"
import pkg from "../../package.json" with { type: "json" }

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    TanStackRouterVite(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      workbox: {
        globPatterns: ["**/*.{js,css,html,wasm}"],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // 5MB for wasm
      },
      manifest: false, // use public/manifest.json
    }),
  ],
  resolve: {
    alias: {
      "@": "/src",
    },
  },
})
```

- [ ] **Step 5: Commit**

```bash
git add packages/web/vite.config.ts
git commit -m "chore: remove sqlocal vite plugin and worker config"
```

---

### Task 11: Remove COEP/COOP headers

**Files:**
- Modify: `packages/web/vercel.json`
- Modify: `packages/web/public/_headers`

These headers were only needed for SharedArrayBuffer (SQLocal's OPFS). With IndexedDB storage, they're unnecessary and were causing the original blocking issue.

- [ ] **Step 1: Update vercel.json**

Replace the entire file with:

```json
{
  "rewrites": [
    { "source": "/((?!assets/).*)", "destination": "/index.html" }
  ]
}
```

- [ ] **Step 2: Delete public/_headers**

```bash
rm packages/web/public/_headers
```

- [ ] **Step 3: Commit**

```bash
git add packages/web/vercel.json packages/web/public/_headers
git commit -m "fix: remove COEP/COOP headers — no longer needed with IDB storage"
```

---

### Task 12: Build and smoke test

**Files:** None (verification only)

- [ ] **Step 1: Run TypeScript type check**

```bash
cd packages/web
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 2: Run build**

```bash
pnpm run build
```

Expected: Build succeeds with no errors.

- [ ] **Step 3: Run dev server and test manually**

```bash
pnpm run dev
```

Open browser, verify:
1. App loads without COEP/COOP errors in console
2. Dashboard renders
3. Can create a workout
4. Data persists after page reload
5. No "worker blocked" errors in DevTools

- [ ] **Step 4: Run tests if any**

```bash
pnpm run test
```

- [ ] **Step 5: Commit any fixes, then final commit**

```bash
git add -A
git commit -m "feat: complete migration from sqlocal to @subframe7536/sqlite-wasm"
```
