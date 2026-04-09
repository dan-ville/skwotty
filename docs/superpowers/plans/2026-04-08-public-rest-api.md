# Public REST API Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a public REST API at `packages/api/` (Cloudflare Worker) that exposes CRUD operations for Workouts, Exercises, Templates, and User settings, authenticated via API keys, writing to the same D1 database as the sync server.

**Architecture:** New Hono-based Cloudflare Worker sharing D1 with the sync server. Thin route handlers call `@skwotty/core` service factories via a D1-to-AsyncDatabase adapter. API key auth with SHA-256 hashed keys. Changeset recording on every write for sync compatibility.

**Tech Stack:** Hono, Cloudflare Workers, D1, `@skwotty/core` (services + DTOs + Zod validation), TypeScript

**Spec:** `docs/superpowers/specs/2026-04-08-public-rest-api-design.md`

---

## File Structure

```
packages/api/
  package.json
  tsconfig.json
  wrangler.toml
  src/
    index.ts                    # Hono app, CORS, route registration, error handler
    types.ts                    # Bindings, Variables (context), AppEnv type
    middleware/
      auth.ts                   # API key + session token validation
      rate-limit.ts             # Per-key 100 req/min
    routes/
      keys.ts                   # POST/GET/DELETE /v1/keys
      workouts.ts               # Full workout CRUD + nested exercises/sets
      exercises.ts              # Exercise library CRUD
      templates.ts              # Template CRUD
      user.ts                   # GET/PUT /v1/me
    lib/
      d1-adapter.ts             # AsyncDatabase wrapper for D1
      changeset.ts              # Write sync-compatible changesets to D1
      response.ts               # JSON envelope helpers

packages/web/src/
  routes/_app/settings.tsx      # Modify: add ApiKeysSection
  lib/api/
    hooks/use-api-keys.ts       # New: TanStack Query hook for API key management
    client/api-keys.ts          # New: HTTP client for /v1/keys endpoints
    types.ts                    # Modify: add ApiKey type
    keys.ts                     # Modify: add apiKeys query key factory
    index.ts                    # Modify: export new hook

packages/sync-server/src/
  db/schema.sql                 # Modify: add api_keys table
```

---

### Task 1: Package Scaffolding

**Files:**
- Create: `packages/api/package.json`
- Create: `packages/api/tsconfig.json`
- Create: `packages/api/wrangler.toml`
- Create: `packages/api/src/types.ts`
- Create: `packages/api/src/index.ts`

- [ ] **Step 1: Create `packages/api/package.json`**

```json
{
  "name": "@skwotty/api",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "wrangler dev",
    "deploy": "wrangler deploy",
    "db:migrate": "wrangler d1 execute skwotty-sync --file=../sync-server/src/db/schema.sql"
  },
  "dependencies": {
    "hono": "^4.7.0",
    "@skwotty/core": "workspace:*"
  },
  "devDependencies": {
    "@cloudflare/workers-types": "^4.20250214.0",
    "typescript": "^5.8.3",
    "wrangler": "^4.8.0"
  }
}
```

- [ ] **Step 2: Create `packages/api/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ESNext",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "lib": ["ESNext"],
    "types": ["@cloudflare/workers-types"],
    "paths": {
      "@skwotty/core": ["../core/src/index.ts"]
    }
  },
  "include": ["src"]
}
```

- [ ] **Step 3: Create `packages/api/wrangler.toml`**

```toml
name = "skwotty-api"
main = "src/index.ts"
compatibility_date = "2025-01-01"

[[d1_databases]]
binding = "DB"
database_name = "skwotty-sync"
database_id = "8d023e8e-3e2f-426b-afa3-c9ec8048bcca"
```

- [ ] **Step 4: Create `packages/api/src/types.ts`**

```typescript
import type { Hono } from "hono"

export type Bindings = {
  DB: D1Database
}

export type Variables = {
  userId: string
}

export type AppEnv = { Bindings: Bindings; Variables: Variables }
```

- [ ] **Step 5: Create `packages/api/src/index.ts`** (minimal, just health check)

```typescript
import { Hono } from "hono"
import { cors } from "hono/cors"
import type { AppEnv } from "./types"

const app = new Hono<AppEnv>()

app.use("*", cors())

app.get("/health", (c) => c.json({ ok: true }))

export default app
```

- [ ] **Step 6: Install dependencies and verify**

Run: `cd packages/api && pnpm install`
Run: `pnpm run dev` — verify it starts and `/health` responds with `{ "ok": true }`

- [ ] **Step 7: Commit**

```bash
git add packages/api/
git commit -m "feat(api): scaffold packages/api cloudflare worker"
```

---

### Task 2: D1 AsyncDatabase Adapter

**Files:**
- Create: `packages/api/src/lib/d1-adapter.ts`

- [ ] **Step 1: Create `packages/api/src/lib/d1-adapter.ts`**

```typescript
import type { AsyncDatabase } from "@skwotty/core"

export function createD1Adapter(d1: D1Database): AsyncDatabase {
  const adapter: AsyncDatabase = {
    async execute(sql: string, params?: unknown[]): Promise<void> {
      await d1.prepare(sql).bind(...(params ?? [])).run()
    },

    async query<T = Record<string, unknown>>(
      sql: string,
      params?: unknown[],
    ): Promise<T[]> {
      const result = await d1.prepare(sql).bind(...(params ?? [])).all()
      return result.results as T[]
    },

    async queryFirst<T = Record<string, unknown>>(
      sql: string,
      params?: unknown[],
    ): Promise<T | null> {
      const result = await d1.prepare(sql).bind(...(params ?? [])).first()
      return (result as T) ?? null
    },

    async transaction<T>(fn: (db: AsyncDatabase) => Promise<T>): Promise<T> {
      // D1 does not support interactive transactions.
      // Execute sequentially — acceptable for our use case since
      // Workers handle one request at a time per isolate.
      return fn(adapter)
    },
  }
  return adapter
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/lib/d1-adapter.ts
git commit -m "feat(api): D1 AsyncDatabase adapter for core services"
```

---

### Task 3: Response Helpers

**Files:**
- Create: `packages/api/src/lib/response.ts`

- [ ] **Step 1: Create `packages/api/src/lib/response.ts`**

```typescript
import type { Context } from "hono"
import type { AppEnv } from "../types"

type Ctx = Context<AppEnv>

export function success(c: Ctx, data: unknown, status: 200 | 201 = 200) {
  return c.json({ data }, status)
}

export function paginated(
  c: Ctx,
  data: unknown[],
  total: number,
  limit: number,
  offset: number,
) {
  return c.json({ data, pagination: { total, limit, offset } })
}

export function noContent(c: Ctx) {
  return c.body(null, 204)
}

export function error(
  c: Ctx,
  code: string,
  message: string,
  status: 400 | 401 | 403 | 404 | 429 | 500,
) {
  return c.json({ error: { code, message } }, status)
}

/** Parse limit/offset from query params with defaults and bounds */
export function parsePagination(c: Ctx): { limit: number; offset: number } {
  const limit = Math.min(Math.max(parseInt(c.req.query("limit") ?? "50") || 50, 1), 100)
  const offset = Math.max(parseInt(c.req.query("offset") ?? "0") || 0, 0)
  return { limit, offset }
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/lib/response.ts
git commit -m "feat(api): response envelope helpers"
```

---

### Task 4: Changeset Recording

**Files:**
- Create: `packages/api/src/lib/changeset.ts`

- [ ] **Step 1: Create `packages/api/src/lib/changeset.ts`**

The sync server stores changesets as JSON strings in the `data` column. Each changeset has a unique ID and is associated with a user + device. The API uses device ID `"api"` so all real devices pick up API-originated changes.

```typescript
export async function recordChangeset(
  d1: D1Database,
  userId: string,
  table: string,
  rowId: string,
  operation: "INSERT" | "UPDATE" | "DELETE",
  data: Record<string, unknown> | null = null,
): Promise<void> {
  const id = crypto.randomUUID()
  const changesetData = JSON.stringify({
    table,
    rowId,
    operation,
    data,
    timestamp: new Date().toISOString(),
  })
  await d1
    .prepare(
      "INSERT INTO sync_changesets (id, user_id, device_id, data) VALUES (?, ?, ?, ?)",
    )
    .bind(id, userId, "api", changesetData)
    .run()
}

/** Record multiple changesets in a single D1 batch */
export async function recordChangesetBatch(
  d1: D1Database,
  userId: string,
  entries: {
    table: string
    rowId: string
    operation: "INSERT" | "UPDATE" | "DELETE"
    data: Record<string, unknown> | null
  }[],
): Promise<void> {
  if (entries.length === 0) return
  const stmts = entries.map((entry) => {
    const id = crypto.randomUUID()
    const changesetData = JSON.stringify({
      table: entry.table,
      rowId: entry.rowId,
      operation: entry.operation,
      data: entry.data,
      timestamp: new Date().toISOString(),
    })
    return d1
      .prepare(
        "INSERT INTO sync_changesets (id, user_id, device_id, data) VALUES (?, ?, ?, ?)",
      )
      .bind(id, userId, "api", changesetData)
      .run()
  })
  await d1.batch(stmts)
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/lib/changeset.ts
git commit -m "feat(api): sync changeset recording for API writes"
```

---

### Task 5: API Key Schema & Auth Middleware

**Files:**
- Modify: `packages/sync-server/src/db/schema.sql`
- Create: `packages/api/src/middleware/auth.ts`

- [ ] **Step 1: Add `api_keys` table to sync server schema**

Append to `packages/sync-server/src/db/schema.sql`:

```sql
-- API Keys
CREATE TABLE IF NOT EXISTS api_keys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  last_used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  revoked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON api_keys(key_hash);
CREATE INDEX IF NOT EXISTS idx_api_keys_user ON api_keys(user_id);
```

- [ ] **Step 2: Run the migration on D1**

Run: `cd packages/sync-server && pnpm run db:migrate`

This re-runs the full schema.sql which uses `CREATE TABLE IF NOT EXISTS`, so existing tables are unaffected.

- [ ] **Step 3: Create `packages/api/src/middleware/auth.ts`**

```typescript
import { createMiddleware } from "hono/factory"
import type { AppEnv } from "../types"
import { error } from "../lib/response"

async function sha256(input: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(input)
  const hash = await crypto.subtle.digest("SHA-256", data)
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

export const authMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const header = c.req.header("Authorization")
  if (!header?.startsWith("Bearer ")) {
    return error(c, "unauthorized", "Missing Authorization header", 401)
  }

  const token = header.slice(7)
  const db = c.env.DB

  if (token.startsWith("sk_")) {
    // API key auth
    const keyHash = await sha256(token)
    const row = await db
      .prepare(
        "SELECT id, user_id FROM api_keys WHERE key_hash = ? AND revoked_at IS NULL",
      )
      .bind(keyHash)
      .first<{ id: string; user_id: string }>()

    if (!row) {
      return error(c, "unauthorized", "Invalid API key", 401)
    }

    c.set("userId", row.user_id)

    // Update last_used_at (fire-and-forget, don't block response)
    c.executionCtx.waitUntil(
      db
        .prepare("UPDATE api_keys SET last_used_at = datetime('now') WHERE id = ?")
        .bind(row.id)
        .run(),
    )
  } else {
    // Session token auth (for bootstrapping)
    const session = await db
      .prepare(
        "SELECT user_id FROM sessions WHERE id = ? AND expires_at > datetime('now')",
      )
      .bind(token)
      .first<{ user_id: string }>()

    if (!session) {
      return error(c, "unauthorized", "Invalid session token", 401)
    }

    c.set("userId", session.user_id)
  }

  await next()
})
```

- [ ] **Step 4: Commit**

```bash
git add packages/sync-server/src/db/schema.sql packages/api/src/middleware/auth.ts
git commit -m "feat(api): api_keys schema + auth middleware"
```

---

### Task 6: Rate Limiting Middleware

**Files:**
- Create: `packages/api/src/middleware/rate-limit.ts`

- [ ] **Step 1: Create `packages/api/src/middleware/rate-limit.ts`**

Simple in-memory rate limiter. Workers isolates are short-lived so this resets on deploy, which is fine — it prevents abuse, not exact metering.

```typescript
import { createMiddleware } from "hono/factory"
import type { AppEnv } from "../types"
import { error } from "../lib/response"

const WINDOW_MS = 60_000
const MAX_REQUESTS = 100

const windows = new Map<string, { count: number; resetAt: number }>()

export const rateLimitMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const userId = c.get("userId")
  const now = Date.now()

  let entry = windows.get(userId)
  if (!entry || now >= entry.resetAt) {
    entry = { count: 0, resetAt: now + WINDOW_MS }
    windows.set(userId, entry)
  }

  entry.count++

  if (entry.count > MAX_REQUESTS) {
    const retryAfter = Math.ceil((entry.resetAt - now) / 1000)
    c.header("Retry-After", String(retryAfter))
    return error(c, "rate_limited", "Too many requests", 429)
  }

  await next()
})
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/middleware/rate-limit.ts
git commit -m "feat(api): per-user rate limiting middleware"
```

---

### Task 7: API Keys Routes

**Files:**
- Create: `packages/api/src/routes/keys.ts`

- [ ] **Step 1: Create `packages/api/src/routes/keys.ts`**

```typescript
import { Hono } from "hono"
import type { AppEnv } from "../types"
import { success, error, noContent } from "../lib/response"

export const keysRoutes = new Hono<AppEnv>()

async function sha256(input: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(input)
  const hash = await crypto.subtle.digest("SHA-256", data)
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

function generateApiKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
  return `sk_${hex}`
}

// POST /v1/keys — create a new API key
keysRoutes.post("/", async (c) => {
  const userId = c.get("userId")
  const body = await c.req.json<{ name?: string }>()
  const name = body.name?.trim()

  if (!name) {
    return error(c, "validation_error", "name is required", 400)
  }

  const rawKey = generateApiKey()
  const keyHash = await sha256(rawKey)
  const keyPrefix = rawKey.slice(0, 7) + "..."
  const id = crypto.randomUUID()

  await c.env.DB.prepare(
    "INSERT INTO api_keys (id, user_id, name, key_hash, key_prefix, created_at) VALUES (?, ?, ?, ?, ?, datetime('now'))",
  )
    .bind(id, userId, name, keyHash, keyPrefix)
    .run()

  return success(
    c,
    { id, name, key: rawKey, keyPrefix, createdAt: new Date().toISOString() },
    201,
  )
})

// GET /v1/keys — list active keys (masked)
keysRoutes.get("/", async (c) => {
  const userId = c.get("userId")
  const rows = await c.env.DB.prepare(
    "SELECT id, name, key_prefix, created_at, last_used_at FROM api_keys WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC",
  )
    .bind(userId)
    .all<{
      id: string
      name: string
      key_prefix: string
      created_at: string
      last_used_at: string | null
    }>()

  const data = rows.results.map((r) => ({
    id: r.id,
    name: r.name,
    keyPrefix: r.key_prefix,
    createdAt: r.created_at,
    lastUsedAt: r.last_used_at,
  }))

  return success(c, data)
})

// DELETE /v1/keys/:id — revoke a key
keysRoutes.delete("/:id", async (c) => {
  const userId = c.get("userId")
  const keyId = c.req.param("id")

  const row = await c.env.DB.prepare(
    "SELECT id FROM api_keys WHERE id = ? AND user_id = ? AND revoked_at IS NULL",
  )
    .bind(keyId, userId)
    .first()

  if (!row) {
    return error(c, "not_found", "API key not found", 404)
  }

  await c.env.DB.prepare(
    "UPDATE api_keys SET revoked_at = datetime('now') WHERE id = ?",
  )
    .bind(keyId)
    .run()

  return noContent(c)
})
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/routes/keys.ts
git commit -m "feat(api): API key management routes (create/list/revoke)"
```

---

### Task 8: Exercises Routes

**Files:**
- Create: `packages/api/src/routes/exercises.ts`

- [ ] **Step 1: Create `packages/api/src/routes/exercises.ts`**

```typescript
import { Hono } from "hono"
import {
  createExerciseService,
  createExerciseDto,
  updateExerciseDto,
  listExercisesQuery,
  NotFoundError,
} from "@skwotty/core"
import type { AppEnv } from "../types"
import { createD1Adapter } from "../lib/d1-adapter"
import { recordChangeset } from "../lib/changeset"
import { success, error, paginated, noContent, parsePagination } from "../lib/response"

export const exercisesRoutes = new Hono<AppEnv>()

// GET /v1/exercises
exercisesRoutes.get("/", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createExerciseService(db)
  const { limit, offset } = parsePagination(c)

  const filters = listExercisesQuery.parse({
    category: c.req.query("category") || undefined,
    equipment: c.req.query("equipment") || undefined,
    muscle: c.req.query("muscle") || undefined,
    search: c.req.query("search") || undefined,
  })

  const all = await svc.list(userId, filters)
  const total = all.length
  const page = all.slice(offset, offset + limit)
  return paginated(c, page, total, limit, offset)
})

// POST /v1/exercises
exercisesRoutes.post("/", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createExerciseService(db)

  const body = await c.req.json()
  const input = createExerciseDto.parse(body)
  const result = await svc.create(userId, input)

  await recordChangeset(c.env.DB, userId, "exercises", result.id, "INSERT", result as any)

  return success(c, result, 201)
})

// GET /v1/exercises/:id
exercisesRoutes.get("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createExerciseService(db)

  try {
    const result = await svc.getById(userId, c.req.param("id"))
    return success(c, result)
  } catch (e) {
    if (e instanceof NotFoundError) return error(c, "not_found", e.message, 404)
    throw e
  }
})

// PUT /v1/exercises/:id
exercisesRoutes.put("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createExerciseService(db)
  const id = c.req.param("id")

  const body = await c.req.json()
  const input = updateExerciseDto.parse(body)

  try {
    const result = await svc.update(userId, id, input)
    await recordChangeset(c.env.DB, userId, "exercises", id, "UPDATE", result as any)
    return success(c, result)
  } catch (e) {
    if (e instanceof NotFoundError) return error(c, "not_found", e.message, 404)
    throw e
  }
})

// DELETE /v1/exercises/:id
exercisesRoutes.delete("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createExerciseService(db)
  const id = c.req.param("id")

  try {
    await svc.delete(userId, id)
    await recordChangeset(c.env.DB, userId, "exercises", id, "DELETE")
    return noContent(c)
  } catch (e) {
    if (e instanceof NotFoundError) return error(c, "not_found", e.message, 404)
    throw e
  }
})
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/routes/exercises.ts
git commit -m "feat(api): exercises CRUD routes"
```

---

### Task 9: Workouts Routes

**Files:**
- Create: `packages/api/src/routes/workouts.ts`

- [ ] **Step 1: Create `packages/api/src/routes/workouts.ts`**

This is the largest route file — it handles workouts plus nested exercises and sets.

```typescript
import { Hono } from "hono"
import {
  createWorkoutService,
  createWorkoutDto,
  updateWorkoutDto,
  listWorkoutsQuery,
  addExerciseDto,
  updateWorkoutExerciseDto,
  addSetDto,
  updateSetDto,
  NotFoundError,
  ForbiddenError,
} from "@skwotty/core"
import type { AppEnv } from "../types"
import { createD1Adapter } from "../lib/d1-adapter"
import { recordChangeset, recordChangesetBatch } from "../lib/changeset"
import { success, error, paginated, noContent, parsePagination } from "../lib/response"

export const workoutsRoutes = new Hono<AppEnv>()

// ── Workouts ──

// GET /v1/workouts
workoutsRoutes.get("/", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createWorkoutService(db)
  const { limit, offset } = parsePagination(c)

  const filters = listWorkoutsQuery.parse({
    status: c.req.query("status") || undefined,
    from: c.req.query("from") || undefined,
    to: c.req.query("to") || undefined,
  })

  const all = await svc.listFast(userId, filters)
  const total = all.length
  const page = all.slice(offset, offset + limit)
  return paginated(c, page, total, limit, offset)
})

// POST /v1/workouts
workoutsRoutes.post("/", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createWorkoutService(db)

  const body = await c.req.json()
  const input = createWorkoutDto.parse(body)
  const result = await svc.create(userId, input)

  // Record changesets for the workout and all child rows
  const entries: Parameters<typeof recordChangesetBatch>[2] = [
    { table: "workouts", rowId: result.id, operation: "INSERT", data: result as any },
  ]
  for (const ex of result.exercises ?? []) {
    entries.push({ table: "workout_exercises", rowId: ex.id, operation: "INSERT", data: ex as any })
    for (const set of ex.sets ?? []) {
      entries.push({ table: "workout_sets", rowId: set.id, operation: "INSERT", data: set as any })
    }
  }
  await recordChangesetBatch(c.env.DB, userId, entries)

  return success(c, result, 201)
})

// GET /v1/workouts/:id
workoutsRoutes.get("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createWorkoutService(db)

  try {
    const result = await svc.getById(userId, c.req.param("id"))
    return success(c, result)
  } catch (e) {
    if (e instanceof NotFoundError) return error(c, "not_found", e.message, 404)
    if (e instanceof ForbiddenError) return error(c, "forbidden", e.message, 403)
    throw e
  }
})

// PUT /v1/workouts/:id
workoutsRoutes.put("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createWorkoutService(db)
  const id = c.req.param("id")

  const body = await c.req.json()
  const input = updateWorkoutDto.parse(body)

  try {
    const result = await svc.update(userId, id, input)
    await recordChangeset(c.env.DB, userId, "workouts", id, "UPDATE", result as any)
    return success(c, result)
  } catch (e) {
    if (e instanceof NotFoundError) return error(c, "not_found", e.message, 404)
    if (e instanceof ForbiddenError) return error(c, "forbidden", e.message, 403)
    throw e
  }
})

// DELETE /v1/workouts/:id
workoutsRoutes.delete("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createWorkoutService(db)
  const id = c.req.param("id")

  try {
    await svc.delete(userId, id)
    await recordChangeset(c.env.DB, userId, "workouts", id, "DELETE")
    return noContent(c)
  } catch (e) {
    if (e instanceof NotFoundError) return error(c, "not_found", e.message, 404)
    throw e
  }
})

// ── Workout Exercises ──

// POST /v1/workouts/:id/exercises
workoutsRoutes.post("/:id/exercises", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createWorkoutService(db)
  const workoutId = c.req.param("id")

  const body = await c.req.json()
  const input = addExerciseDto.parse(body)

  try {
    const result = await svc.addExercise(userId, workoutId, input)
    await recordChangeset(c.env.DB, userId, "workout_exercises", result.id, "INSERT", result as any)
    return success(c, result, 201)
  } catch (e) {
    if (e instanceof NotFoundError) return error(c, "not_found", e.message, 404)
    throw e
  }
})

// PUT /v1/workouts/:id/exercises/:entryId
workoutsRoutes.put("/:id/exercises/:entryId", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createWorkoutService(db)
  const workoutId = c.req.param("id")
  const entryId = c.req.param("entryId")

  const body = await c.req.json()
  const input = updateWorkoutExerciseDto.parse(body)

  try {
    const result = await svc.updateExercise(userId, workoutId, entryId, input)
    await recordChangeset(c.env.DB, userId, "workout_exercises", entryId, "UPDATE", result as any)
    return success(c, result)
  } catch (e) {
    if (e instanceof NotFoundError) return error(c, "not_found", e.message, 404)
    throw e
  }
})

// DELETE /v1/workouts/:id/exercises/:entryId
workoutsRoutes.delete("/:id/exercises/:entryId", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createWorkoutService(db)
  const workoutId = c.req.param("id")
  const entryId = c.req.param("entryId")

  try {
    await svc.deleteExercise(userId, workoutId, entryId)
    await recordChangeset(c.env.DB, userId, "workout_exercises", entryId, "DELETE")
    return noContent(c)
  } catch (e) {
    if (e instanceof NotFoundError) return error(c, "not_found", e.message, 404)
    throw e
  }
})

// ── Workout Sets ──

// POST /v1/workouts/:id/exercises/:entryId/sets
workoutsRoutes.post("/:id/exercises/:entryId/sets", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createWorkoutService(db)
  const workoutId = c.req.param("id")
  const entryId = c.req.param("entryId")

  const body = await c.req.json()
  const input = addSetDto.parse(body)

  try {
    const result = await svc.addSet(userId, workoutId, entryId, input)
    await recordChangeset(c.env.DB, userId, "workout_sets", result.id, "INSERT", result as any)
    return success(c, result, 201)
  } catch (e) {
    if (e instanceof NotFoundError) return error(c, "not_found", e.message, 404)
    throw e
  }
})

// PUT /v1/workouts/:id/exercises/:entryId/sets/:setId
workoutsRoutes.put("/:id/exercises/:entryId/sets/:setId", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createWorkoutService(db)
  const workoutId = c.req.param("id")
  const entryId = c.req.param("entryId")
  const setId = c.req.param("setId")

  const body = await c.req.json()
  const input = updateSetDto.parse(body)

  try {
    const result = await svc.updateSet(userId, workoutId, entryId, setId, input)
    await recordChangeset(c.env.DB, userId, "workout_sets", setId, "UPDATE", result as any)
    return success(c, result)
  } catch (e) {
    if (e instanceof NotFoundError) return error(c, "not_found", e.message, 404)
    throw e
  }
})

// DELETE /v1/workouts/:id/exercises/:entryId/sets/:setId
workoutsRoutes.delete("/:id/exercises/:entryId/sets/:setId", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createWorkoutService(db)
  const workoutId = c.req.param("id")
  const entryId = c.req.param("entryId")
  const setId = c.req.param("setId")

  try {
    await svc.deleteSet(userId, workoutId, entryId, setId)
    await recordChangeset(c.env.DB, userId, "workout_sets", setId, "DELETE")
    return noContent(c)
  } catch (e) {
    if (e instanceof NotFoundError) return error(c, "not_found", e.message, 404)
    throw e
  }
})
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/routes/workouts.ts
git commit -m "feat(api): workouts CRUD routes with nested exercises and sets"
```

---

### Task 10: Templates Routes

**Files:**
- Create: `packages/api/src/routes/templates.ts`

- [ ] **Step 1: Create `packages/api/src/routes/templates.ts`**

```typescript
import { Hono } from "hono"
import {
  createTemplateService,
  createWorkoutDto,
  updateWorkoutDto,
  NotFoundError,
} from "@skwotty/core"
import type { AppEnv } from "../types"
import { createD1Adapter } from "../lib/d1-adapter"
import { recordChangeset, recordChangesetBatch } from "../lib/changeset"
import { success, error, paginated, noContent, parsePagination } from "../lib/response"

export const templatesRoutes = new Hono<AppEnv>()

// GET /v1/templates
templatesRoutes.get("/", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createTemplateService(db)
  const { limit, offset } = parsePagination(c)

  const all = await svc.list(userId)
  const total = all.length
  const page = all.slice(offset, offset + limit)
  return paginated(c, page, total, limit, offset)
})

// POST /v1/templates
templatesRoutes.post("/", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createTemplateService(db)

  const body = await c.req.json()
  const input = createWorkoutDto.parse({ ...body, status: "template" })
  const result = await svc.create(userId, input)

  const entries: Parameters<typeof recordChangesetBatch>[2] = [
    { table: "workouts", rowId: result.id, operation: "INSERT", data: result as any },
  ]
  for (const ex of result.exercises ?? []) {
    entries.push({ table: "workout_exercises", rowId: ex.id, operation: "INSERT", data: ex as any })
    for (const set of ex.sets ?? []) {
      entries.push({ table: "workout_sets", rowId: set.id, operation: "INSERT", data: set as any })
    }
  }
  await recordChangesetBatch(c.env.DB, userId, entries)

  return success(c, result, 201)
})

// GET /v1/templates/:id
templatesRoutes.get("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createTemplateService(db)

  try {
    const result = await svc.getById(userId, c.req.param("id"))
    return success(c, result)
  } catch (e) {
    if (e instanceof NotFoundError) return error(c, "not_found", e.message, 404)
    throw e
  }
})

// PUT /v1/templates/:id
templatesRoutes.put("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createTemplateService(db)
  const id = c.req.param("id")

  const body = await c.req.json()
  const input = updateWorkoutDto.parse(body)

  try {
    const result = await svc.update(userId, id, input)
    await recordChangeset(c.env.DB, userId, "workouts", id, "UPDATE", result as any)
    return success(c, result)
  } catch (e) {
    if (e instanceof NotFoundError) return error(c, "not_found", e.message, 404)
    throw e
  }
})

// DELETE /v1/templates/:id
templatesRoutes.delete("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createTemplateService(db)
  const id = c.req.param("id")

  try {
    await svc.delete(userId, id)
    await recordChangeset(c.env.DB, userId, "workouts", id, "DELETE")
    return noContent(c)
  } catch (e) {
    if (e instanceof NotFoundError) return error(c, "not_found", e.message, 404)
    throw e
  }
})
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/routes/templates.ts
git commit -m "feat(api): templates CRUD routes"
```

---

### Task 11: User Routes

**Files:**
- Create: `packages/api/src/routes/user.ts`

- [ ] **Step 1: Create `packages/api/src/routes/user.ts`**

```typescript
import { Hono } from "hono"
import { createUserService, updateSettingsDto } from "@skwotty/core"
import type { AppEnv } from "../types"
import { createD1Adapter } from "../lib/d1-adapter"
import { success, error } from "../lib/response"

export const userRoutes = new Hono<AppEnv>()

// Stub hash/compare — user route doesn't need password ops
const noopDeps = {
  compare: async () => false,
  hash: async () => "",
}

// GET /v1/me
userRoutes.get("/", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createUserService(db, noopDeps)

  const result = await svc.getSettings(userId)
  return success(c, result)
})

// PUT /v1/me
userRoutes.put("/", async (c) => {
  const userId = c.get("userId")
  const db = createD1Adapter(c.env.DB)
  const svc = createUserService(db, noopDeps)

  const body = await c.req.json()
  const input = updateSettingsDto.parse(body)
  const result = await svc.updateSettings(userId, input)
  return success(c, result)
})
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/routes/user.ts
git commit -m "feat(api): user settings routes (GET/PUT /v1/me)"
```

---

### Task 12: Wire Up Routes + Global Error Handler

**Files:**
- Modify: `packages/api/src/index.ts`

- [ ] **Step 1: Update `packages/api/src/index.ts`** to register all routes with middleware

Replace the entire file:

```typescript
import { Hono } from "hono"
import { cors } from "hono/cors"
import { NotFoundError, ForbiddenError } from "@skwotty/core"
import { ZodError } from "zod"
import type { AppEnv } from "./types"
import { authMiddleware } from "./middleware/auth"
import { rateLimitMiddleware } from "./middleware/rate-limit"
import { keysRoutes } from "./routes/keys"
import { workoutsRoutes } from "./routes/workouts"
import { exercisesRoutes } from "./routes/exercises"
import { templatesRoutes } from "./routes/templates"
import { userRoutes } from "./routes/user"
import { error } from "./lib/response"

const app = new Hono<AppEnv>()

app.use("*", cors())

// Health check (no auth)
app.get("/health", (c) => c.json({ ok: true }))

// All /v1/* routes require auth + rate limiting
app.use("/v1/*", authMiddleware)
app.use("/v1/*", rateLimitMiddleware)

// Register routes
app.route("/v1/keys", keysRoutes)
app.route("/v1/workouts", workoutsRoutes)
app.route("/v1/exercises", exercisesRoutes)
app.route("/v1/templates", templatesRoutes)
app.route("/v1/me", userRoutes)

// Global error handler
app.onError((err, c) => {
  if (err instanceof ZodError) {
    return error(c, "validation_error", err.errors.map((e) => e.message).join(", "), 400)
  }
  if (err instanceof NotFoundError) {
    return error(c, "not_found", err.message, 404)
  }
  if (err instanceof ForbiddenError) {
    return error(c, "forbidden", err.message, 403)
  }
  console.error("Unhandled error:", err)
  return error(c, "internal_error", "Internal server error", 500)
})

export default app
```

- [ ] **Step 2: Verify the worker starts**

Run: `cd packages/api && pnpm run dev`
Expected: Worker starts without errors

- [ ] **Step 3: Commit**

```bash
git add packages/api/src/index.ts
git commit -m "feat(api): wire up all routes with auth, rate limiting, error handler"
```

---

### Task 13: Web App — API Keys Client & Hook

**Files:**
- Create: `packages/web/src/lib/api/client/api-keys.ts`
- Create: `packages/web/src/lib/api/hooks/use-api-keys.ts`
- Modify: `packages/web/src/lib/api/types.ts`
- Modify: `packages/web/src/lib/api/keys.ts`
- Modify: `packages/web/src/lib/api/index.ts`

- [ ] **Step 1: Add types to `packages/web/src/lib/api/types.ts`**

Append to the file:

```typescript
// API Keys
export type ApiKey = {
  id: string
  name: string
  keyPrefix: string
  createdAt: string
  lastUsedAt: string | null
}

export type ApiKeyWithSecret = ApiKey & {
  key: string
}
```

- [ ] **Step 2: Add query key to `packages/web/src/lib/api/keys.ts`**

Add to the `queryKeys` object:

```typescript
apiKeys: {
  all: ["api-keys"] as const,
},
```

- [ ] **Step 3: Create `packages/web/src/lib/api/hooks/use-api-keys.ts`**

```typescript
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { queryKeys } from "../keys"
import type { ApiKey, ApiKeyWithSecret } from "../types"

function getApiBaseUrl(): string {
  // The API server URL — same pattern as sync server config
  return localStorage.getItem("api-server-url") || "https://skwotty-api.dvillegaspro.workers.dev"
}

function getAuthHeaders(): HeadersInit {
  const sessionId = localStorage.getItem("sync-session-id") || ""
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${sessionId}`,
  }
}

async function fetchApi<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers: { ...getAuthHeaders(), ...init?.headers },
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body?.error?.message || `API error ${res.status}`)
  }
  if (res.status === 204) return undefined as T
  const json = await res.json()
  return json.data
}

export function useApiKeys() {
  const queryClient = useQueryClient()
  const key = queryKeys.apiKeys.all

  const query = useQuery<ApiKey[]>({
    queryKey: key,
    queryFn: () => fetchApi<ApiKey[]>("/v1/keys"),
  })

  const create = useMutation<ApiKeyWithSecret, Error, { name: string }>({
    mutationFn: ({ name }) =>
      fetchApi<ApiKeyWithSecret>("/v1/keys", {
        method: "POST",
        body: JSON.stringify({ name }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: key })
    },
  })

  const revoke = useMutation<void, Error, string>({
    mutationFn: (id) =>
      fetchApi<void>(`/v1/keys/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: key })
    },
  })

  return {
    data: query.data,
    isLoading: query.isLoading,
    error: query.error,
    create,
    revoke,
  }
}
```

- [ ] **Step 4: Export from `packages/web/src/lib/api/index.ts`**

Add the export:

```typescript
export { useApiKeys } from "./hooks/use-api-keys"
```

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/lib/api/types.ts packages/web/src/lib/api/keys.ts packages/web/src/lib/api/hooks/use-api-keys.ts packages/web/src/lib/api/index.ts
git commit -m "feat(web): API keys client hook for settings UI"
```

---

### Task 14: Web App — API Keys Settings Section

**Files:**
- Modify: `packages/web/src/routes/_app/settings.tsx`

- [ ] **Step 1: Add imports to settings.tsx**

Add to the import block:

```typescript
import { Key, Copy, Trash2 as TrashIcon, Plus as PlusIcon } from "lucide-react"
import { useApiKeys } from "@/lib/api"
```

Note: `Trash2` may already be imported — check and alias as needed.

- [ ] **Step 2: Add `<ApiKeysSection />` to the settings page render**

In the `SettingsPage` function, add between `<DisplaySection />` and `<DataSection />`:

```tsx
<ApiKeysSection />
```

- [ ] **Step 3: Create the `ApiKeysSection` component**

Add at the end of the file (before any default export, if present):

```typescript
// ── API Keys Section ──

function ApiKeysSection() {
  const { toast } = useToast()
  const { data: keys, isLoading, create, revoke } = useApiKeys()
  const [newKeyName, setNewKeyName] = useState("")
  const [showCreate, setShowCreate] = useState(false)
  const [createdKey, setCreatedKey] = useState<string | null>(null)

  // Check if user has sync account
  const sessionId = typeof window !== "undefined" ? localStorage.getItem("sync-session-id") : null
  if (!sessionId) {
    return (
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="mb-4 flex items-center gap-2">
          <Key className="h-5 w-5 text-muted-foreground" />
          <h2 className="font-semibold">API Keys</h2>
        </div>
        <p className="text-sm text-muted-foreground">
          Connect a sync account to generate API keys.
        </p>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Key className="h-5 w-5 text-muted-foreground" />
          <h2 className="font-semibold">API Keys</h2>
        </div>
        {!showCreate && !createdKey && (
          <button
            onClick={() => setShowCreate(true)}
            className="flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-white hover:bg-primary/90"
          >
            <PlusIcon className="h-4 w-4" />
            Generate Key
          </button>
        )}
      </div>

      {/* Create key form */}
      {showCreate && !createdKey && (
        <div className="mb-4 space-y-3 rounded-lg border border-border bg-secondary/30 p-3">
          <input
            type="text"
            value={newKeyName}
            onChange={(e) => setNewKeyName(e.target.value)}
            placeholder="Key name (e.g. 'my script', 'zapier')"
            className="h-11 w-full rounded-xl border border-border bg-secondary px-4 outline-none focus:border-primary"
            autoFocus
          />
          <div className="flex gap-2">
            <button
              onClick={() => {
                if (!newKeyName.trim()) return
                create.mutate(
                  { name: newKeyName.trim() },
                  {
                    onSuccess: (data) => {
                      setCreatedKey(data.key)
                      setShowCreate(false)
                      setNewKeyName("")
                    },
                    onError: () => toast("Failed to create key", "error"),
                  },
                )
              }}
              disabled={!newKeyName.trim() || create.isPending}
              className="flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-white hover:bg-primary/90 disabled:opacity-50"
            >
              Generate
            </button>
            <button
              onClick={() => {
                setShowCreate(false)
                setNewKeyName("")
              }}
              className="flex h-10 items-center rounded-lg px-4 text-sm text-muted-foreground hover:text-foreground"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Show newly created key */}
      {createdKey && (
        <div className="mb-4 space-y-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
          <p className="text-sm font-medium text-amber-500">
            Copy this key now — it won't be shown again.
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 rounded-lg bg-secondary px-3 py-2 font-mono text-sm break-all">
              {createdKey}
            </code>
            <button
              onClick={() => {
                navigator.clipboard.writeText(createdKey)
                toast("Copied to clipboard", "success")
              }}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg hover:bg-secondary"
            >
              <Copy className="h-4 w-4" />
            </button>
          </div>
          <button
            onClick={() => setCreatedKey(null)}
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            Done
          </button>
        </div>
      )}

      {/* Key list */}
      {isLoading ? (
        <div className="flex justify-center py-4">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : !keys?.length ? (
        <p className="text-sm text-muted-foreground">
          No API keys yet. Generate one to get started.
        </p>
      ) : (
        <div className="space-y-2">
          {keys.map((k) => (
            <div
              key={k.id}
              className="flex items-center justify-between rounded-lg border border-border bg-secondary/30 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="font-medium text-sm truncate">{k.name}</p>
                <p className="text-xs text-muted-foreground font-mono">
                  {k.keyPrefix} · Created{" "}
                  {new Date(k.createdAt).toLocaleDateString()}
                  {k.lastUsedAt &&
                    ` · Last used ${new Date(k.lastUsedAt).toLocaleDateString()}`}
                </p>
              </div>
              <button
                onClick={() => {
                  if (confirm("Revoke this API key? This cannot be undone."))
                    revoke.mutate(k.id, {
                      onSuccess: () => toast("Key revoked", "success"),
                      onError: () => toast("Failed to revoke", "error"),
                    })
                }}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-destructive hover:bg-destructive/10"
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Commit**

```bash
git add packages/web/src/routes/_app/settings.tsx
git commit -m "feat(web): API keys management UI in settings page"
```

---

### Task 15: Verify Core Exports & Fix Import Issues

**Files:**
- Possibly modify: `packages/core/src/index.ts`

- [ ] **Step 1: Verify all imports used by the API routes are exported from `@skwotty/core`**

Check that these are all exported:
- `createWorkoutService`, `createExerciseService`, `createTemplateService`, `createUserService`
- `createWorkoutDto`, `updateWorkoutDto`, `listWorkoutsQuery`
- `createExerciseDto`, `updateExerciseDto`, `listExercisesQuery`
- `addExerciseDto`, `updateWorkoutExerciseDto`, `addSetDto`, `updateSetDto`
- `updateSettingsDto`
- `NotFoundError`, `ForbiddenError`
- `AsyncDatabase` type

Run: `cd packages/api && pnpm run dev`

If any import fails, add the missing export to `packages/core/src/index.ts`.

The DTO name `updateWorkoutExerciseDto` may be named differently in core (possibly `updateExerciseDto` from workout.dto.ts, which conflicts with `updateExerciseDto` from exercise.dto.ts). If so, the route files should import with aliases:

```typescript
import { updateExerciseDto as updateWorkoutExerciseDto } from "@skwotty/core"
```

Or the core index should re-export with a distinct name. Check the core index exports and fix accordingly.

- [ ] **Step 2: Run type check**

Run: `cd packages/api && npx tsc --noEmit`

Fix any type errors.

- [ ] **Step 3: Commit any fixes**

```bash
git add -A
git commit -m "fix(api): resolve core import names and type issues"
```

---

### Task 16: Deploy & Smoke Test

- [ ] **Step 1: Deploy the API worker**

Run: `cd packages/api && npx wrangler deploy`

Note the deployed URL (likely `https://skwotty-api.dvillegaspro.workers.dev`).

- [ ] **Step 2: Run the D1 migration to create api_keys table**

Run: `cd packages/sync-server && pnpm run db:migrate`

- [ ] **Step 3: Smoke test — health check**

```bash
curl https://skwotty-api.dvillegaspro.workers.dev/health
```

Expected: `{"ok":true}`

- [ ] **Step 4: Smoke test — create API key using sync session**

Get your sync session token from browser localStorage (`sync-session-id`), then:

```bash
curl -X POST https://skwotty-api.dvillegaspro.workers.dev/v1/keys \
  -H "Authorization: Bearer YOUR_SESSION_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "test key"}'
```

Expected: `201` with `{ "data": { "id": "...", "name": "test key", "key": "sk_...", ... } }`

Save the `key` value.

- [ ] **Step 5: Smoke test — list exercises using API key**

```bash
curl https://skwotty-api.dvillegaspro.workers.dev/v1/exercises?limit=3 \
  -H "Authorization: Bearer sk_YOUR_KEY_HERE"
```

Expected: `200` with `{ "data": [...], "pagination": { ... } }`

- [ ] **Step 6: Smoke test — create and retrieve a workout**

```bash
curl -X POST https://skwotty-api.dvillegaspro.workers.dev/v1/workouts \
  -H "Authorization: Bearer sk_YOUR_KEY_HERE" \
  -H "Content-Type: application/json" \
  -d '{"name": "API Test Workout"}'
```

Expected: `201` with workout data.

Then retrieve it:

```bash
curl https://skwotty-api.dvillegaspro.workers.dev/v1/workouts/WORKOUT_ID \
  -H "Authorization: Bearer sk_YOUR_KEY_HERE"
```

Expected: `200` with full workout.

- [ ] **Step 7: Commit deployment config if any changes were needed**

```bash
git add -A
git commit -m "chore(api): deployment fixes from smoke testing"
```

---

### Task 17: Push & Update Web App

- [ ] **Step 1: Update the API base URL in the web app hook if needed**

If the deployed URL differs from the default in `use-api-keys.ts`, update it.

- [ ] **Step 2: Deploy web app**

Push to master to trigger Vercel auto-deploy:

```bash
git push origin master
```

- [ ] **Step 3: Verify API Keys UI in production**

Navigate to Settings in the deployed web app. The API Keys section should appear (only if you have a sync account connected). Test creating, viewing, and revoking a key.
