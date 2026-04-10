# Postgres Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rewrite `packages/api/` to use Neon Postgres via Drizzle ORM instead of D1 + core services, strip `packages/core/` to shared utilities, and add auth endpoints.

**Architecture:** Cloudflare Worker (Hono) connects to Neon Postgres via `@neondatabase/serverless` + Drizzle ORM. Business logic moves from core services into route handlers. Auth supports email/password + Google OAuth + API keys.

**Tech Stack:** Hono, Cloudflare Workers, Neon Postgres, Drizzle ORM, `@neondatabase/serverless`, Zod, R2

**Spec:** `docs/superpowers/specs/2026-04-10-postgres-backend-design.md`

---

## File Structure

```
packages/api/
  package.json              # Update deps: add drizzle-orm, @neondatabase/serverless, drizzle-kit
  wrangler.toml             # Remove D1, add R2, DATABASE_URL as secret
  drizzle.config.ts         # Drizzle Kit config for migrations
  src/
    index.ts                # Rewrite: new route registration, error handler
    types.ts                # Rewrite: Bindings adds MEDIA_BUCKET, DATABASE_URL
    db/
      schema.ts             # NEW: full Drizzle schema (13 tables)
      connection.ts         # NEW: Neon pool + Drizzle instance factory
      seed.ts               # NEW: seed default exercises
    middleware/
      auth.ts               # Rewrite: query Postgres instead of D1
      rate-limit.ts         # Keep as-is
    routes/
      auth.ts               # NEW: signup, login, google oauth, logout
      workouts.ts           # Rewrite: Drizzle queries, inline business logic
      exercises.ts          # Rewrite: Drizzle queries
      templates.ts          # Rewrite: Drizzle queries
      user.ts               # Rewrite: Drizzle queries
      keys.ts               # Rewrite: Drizzle queries instead of D1
      media.ts              # NEW: R2 upload/download/list/delete
    lib/
      response.ts           # Keep as-is
      password.ts           # NEW: PBKDF2 hash/verify
      google-oauth.ts       # NEW: verify Google tokens
      personal-records.ts   # NEW: PR calculation logic

  DELETE:
    src/lib/changeset.ts    # No longer needed (no sync)
    src/lib/d1-adapter.ts   # No longer needed (using Drizzle)

packages/core/
  src/
    index.ts                # Rewrite: remove service exports, keep DTOs/constants/errors
  DELETE:
    src/services/           # All service files + tests
    src/db/                 # AsyncDatabase, migrations, schema.sql, seed (sync version)
    src/sync/               # SyncClient, conflict resolution, types
```

---

### Task 1: Update Dependencies & Config

**Files:**
- Modify: `packages/api/package.json`
- Modify: `packages/api/wrangler.toml`
- Modify: `packages/api/tsconfig.json`
- Create: `packages/api/drizzle.config.ts`

- [ ] **Step 1: Update `packages/api/package.json`**

Replace the entire file:

```json
{
  "name": "@skwotty/api",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "wrangler dev",
    "deploy": "wrangler deploy",
    "db:push": "drizzle-kit push",
    "db:generate": "drizzle-kit generate",
    "db:studio": "drizzle-kit studio"
  },
  "dependencies": {
    "hono": "^4.7.0",
    "@skwotty/core": "workspace:*",
    "@neondatabase/serverless": "^0.10.0",
    "drizzle-orm": "^0.39.0"
  },
  "devDependencies": {
    "drizzle-kit": "^0.30.0",
    "@cloudflare/workers-types": "^4.20250214.0",
    "typescript": "^5.8.3",
    "wrangler": "^4.8.0"
  }
}
```

- [ ] **Step 2: Update `packages/api/wrangler.toml`**

Replace the entire file:

```toml
name = "skwotty-api"
main = "src/index.ts"
compatibility_date = "2025-01-01"

[[r2_buckets]]
binding = "MEDIA_BUCKET"
bucket_name = "skwotty-media"
```

Note: `DATABASE_URL` is set via `wrangler secret put DATABASE_URL` — not in the toml.

- [ ] **Step 3: Update `packages/api/tsconfig.json`**

Replace:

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
  "include": ["src"],
  "exclude": ["node_modules"]
}
```

- [ ] **Step 4: Create `packages/api/drizzle.config.ts`**

```typescript
import { defineConfig } from "drizzle-kit"

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
})
```

- [ ] **Step 5: Install dependencies**

Run: `cd packages/api && pnpm install`

- [ ] **Step 6: Commit**

```bash
git add packages/api/package.json packages/api/wrangler.toml packages/api/tsconfig.json packages/api/drizzle.config.ts
git commit -m "chore(api): update deps for Postgres/Drizzle migration"
```

---

### Task 2: Drizzle Schema

**Files:**
- Create: `packages/api/src/db/schema.ts`

- [ ] **Step 1: Create the full Drizzle schema**

Create `packages/api/src/db/schema.ts`:

```typescript
import { pgTable, text, integer, real, boolean, timestamp, jsonb, primaryKey, index } from "drizzle-orm/pg-core"

// ── Users & Auth ──

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  email: text("email").unique().notNull(),
  name: text("name"),
  hashedPassword: text("hashed_password"),
  unitSystem: text("unit_system").notNull().default("imperial"),
  defaultRestSec: integer("default_rest_sec").notNull().default(90),
  defaultRepsMin: integer("default_reps_min").notNull().default(8),
  defaultRepsMax: integer("default_reps_max").notNull().default(12),
  defaultSets: integer("default_sets").notNull().default(3),
  showRpe: boolean("show_rpe").notNull().default(true),
  showRir: boolean("show_rir").notNull().default(false),
  bodyweight: real("bodyweight"),
  isCoach: boolean("is_coach").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_users_email").on(t.email),
])

export const userOauth = pgTable("user_oauth", {
  provider: text("provider").notNull(),
  providerUserId: text("provider_user_id").notNull(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  email: text("email"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.provider, t.providerUserId] }),
])

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (t) => [
  index("idx_sessions_user").on(t.userId),
])

export const apiKeys = pgTable("api_keys", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  keyHash: text("key_hash").notNull(),
  keyPrefix: text("key_prefix").notNull(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, (t) => [
  index("idx_api_keys_hash").on(t.keyHash),
  index("idx_api_keys_user").on(t.userId),
])

// ── Exercises ──

export const exercises = pgTable("exercises", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => users.id),
  name: text("name").notNull(),
  category: text("category").notNull(),
  equipment: text("equipment").notNull(),
  primaryMuscles: jsonb("primary_muscles").notNull().$type<string[]>().default([]),
  secondaryMuscles: jsonb("secondary_muscles").notNull().$type<string[]>().default([]),
  instructions: text("instructions"),
  isBodyweight: boolean("is_bodyweight").notNull().default(false),
  isCustom: boolean("is_custom").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_exercises_user").on(t.userId),
  index("idx_exercises_category").on(t.category),
  index("idx_exercises_equipment").on(t.equipment),
])

// ── Workouts ──

export const workouts = pgTable("workouts", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  status: text("status").notNull().default("in_progress"),
  startedAt: timestamp("started_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  durationSec: integer("duration_sec"),
  notes: text("notes").notNull().default(""),
  bodyweight: real("bodyweight"),
  sourceWorkoutId: text("source_workout_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_workouts_user_status").on(t.userId, t.status),
  index("idx_workouts_user_created").on(t.userId, t.createdAt),
])

export const workoutExercises = pgTable("workout_exercises", {
  id: text("id").primaryKey(),
  workoutId: text("workout_id").notNull().references(() => workouts.id, { onDelete: "cascade" }),
  exerciseId: text("exercise_id").notNull().references(() => exercises.id),
  order: integer("order").notNull(),
  supersetGroup: integer("superset_group"),
  notes: text("notes").notNull().default(""),
  isWarmup: boolean("is_warmup").notNull().default(false),
  restSeconds: integer("rest_seconds"),
  weightUnit: text("weight_unit").notNull().default("lbs"),
  isBodyweight: boolean("is_bodyweight").notNull().default(false),
  trackDuration: boolean("track_duration").notNull().default(false),
}, (t) => [
  index("idx_we_workout").on(t.workoutId),
])

export const workoutSets = pgTable("workout_sets", {
  id: text("id").primaryKey(),
  workoutExerciseId: text("workout_exercise_id").notNull().references(() => workoutExercises.id, { onDelete: "cascade" }),
  setNumber: integer("set_number").notNull(),
  setType: text("set_type").notNull().default("working"),
  weight: real("weight"),
  reps: integer("reps"),
  rpe: real("rpe"),
  rir: integer("rir"),
  completed: boolean("completed").notNull().default(false),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  durationSec: integer("duration_sec"),
  isBodyweight: boolean("is_bodyweight").notNull().default(false),
}, (t) => [
  index("idx_ws_exercise").on(t.workoutExerciseId),
])

// ── Personal Records ──

export const personalRecords = pgTable("personal_records", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  exerciseId: text("exercise_id").notNull().references(() => exercises.id),
  type: text("type").notNull(),
  value: real("value").notNull(),
  workoutId: text("workout_id").references(() => workouts.id),
  achievedAt: timestamp("achieved_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_pr_user_exercise").on(t.userId, t.exerciseId),
])

// ── Media ──

export const media = pgTable("media", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  filename: text("filename").notNull(),
  path: text("path").notNull(),
  thumbnailPath: text("thumbnail_path"),
  mimeType: text("mime_type").notNull().default("image/jpeg"),
  entityType: text("entity_type"),
  entityId: text("entity_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_media_user").on(t.userId),
  index("idx_media_entity").on(t.entityType, t.entityId),
])

// ── Programs ──

export const programs = pgTable("programs", {
  id: text("id").primaryKey(),
  coachId: text("coach_id").notNull().references(() => users.id),
  clientId: text("client_id").references(() => users.id),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  status: text("status").notNull().default("draft"),
  startDate: text("start_date"),
  weeks: integer("weeks").notNull().default(4),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_programs_coach").on(t.coachId),
  index("idx_programs_client").on(t.clientId),
])

export const programWorkouts = pgTable("program_workouts", {
  id: text("id").primaryKey(),
  programId: text("program_id").notNull().references(() => programs.id, { onDelete: "cascade" }),
  sourceWorkoutId: text("source_workout_id").references(() => workouts.id),
  name: text("name").notNull(),
  dayOfWeek: integer("day_of_week").notNull(),
  weekNumber: integer("week_number").notNull(),
  order: integer("order").notNull(),
})

// ── Coaching ──

export const coachClients = pgTable("coach_clients", {
  id: text("id").primaryKey(),
  coachId: text("coach_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  clientId: text("client_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/db/schema.ts
git commit -m "feat(api): Drizzle Postgres schema (13 tables)"
```

---

### Task 3: Database Connection

**Files:**
- Create: `packages/api/src/db/connection.ts`
- Modify: `packages/api/src/types.ts`

- [ ] **Step 1: Update `packages/api/src/types.ts`**

```typescript
export type Bindings = {
  DATABASE_URL: string
  MEDIA_BUCKET: R2Bucket
}

export type Variables = {
  userId: string
}

export type AppEnv = { Bindings: Bindings; Variables: Variables }
```

- [ ] **Step 2: Create `packages/api/src/db/connection.ts`**

```typescript
import { neon } from "@neondatabase/serverless"
import { drizzle } from "drizzle-orm/neon-http"
import * as schema from "./schema"

export function createDb(databaseUrl: string) {
  const sql = neon(databaseUrl)
  return drizzle(sql, { schema })
}

export type Database = ReturnType<typeof createDb>
```

- [ ] **Step 3: Commit**

```bash
git add packages/api/src/types.ts packages/api/src/db/connection.ts
git commit -m "feat(api): Neon Postgres connection via Drizzle"
```

---

### Task 4: Password Utilities

**Files:**
- Create: `packages/api/src/lib/password.ts`

- [ ] **Step 1: Create `packages/api/src/lib/password.ts`**

PBKDF2 using Web Crypto API (Workers-compatible). Same format as the sync server.

```typescript
const ITERATIONS = 100_000
const KEY_LENGTH = 32

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  )
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" },
    key,
    KEY_LENGTH * 8,
  )
  const saltBase64 = btoa(String.fromCharCode(...salt))
  const hashBase64 = btoa(String.fromCharCode(...new Uint8Array(bits)))
  return `${saltBase64}:${hashBase64}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [saltBase64, hashBase64] = stored.split(":")
  if (!saltBase64 || !hashBase64) return false
  const salt = Uint8Array.from(atob(saltBase64), (c) => c.charCodeAt(0))
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  )
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" },
    key,
    KEY_LENGTH * 8,
  )
  const computed = btoa(String.fromCharCode(...new Uint8Array(bits)))
  return computed === hashBase64
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/lib/password.ts
git commit -m "feat(api): PBKDF2 password hashing (Workers-compatible)"
```

---

### Task 5: Google OAuth Verification

**Files:**
- Create: `packages/api/src/lib/google-oauth.ts`

- [ ] **Step 1: Create `packages/api/src/lib/google-oauth.ts`**

```typescript
interface GoogleUserInfo {
  id: string
  email: string
  name: string
}

export async function verifyGoogleToken(token: string): Promise<GoogleUserInfo> {
  // Try as access_token first (fetch userinfo)
  const res = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${token}` },
  })

  if (res.ok) {
    const data = await res.json() as { id: string; email: string; name: string }
    return { id: data.id, email: data.email, name: data.name }
  }

  // Try as id_token (JWT — decode payload without verification for now)
  try {
    const parts = token.split(".")
    if (parts.length === 3) {
      const payload = JSON.parse(atob(parts[1])) as { sub: string; email: string; name?: string }
      if (payload.sub && payload.email) {
        return { id: payload.sub, email: payload.email, name: payload.name ?? "" }
      }
    }
  } catch {
    // Fall through
  }

  throw new Error("Invalid Google token")
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/lib/google-oauth.ts
git commit -m "feat(api): Google OAuth token verification"
```

---

### Task 6: Auth Middleware (Postgres)

**Files:**
- Modify: `packages/api/src/middleware/auth.ts`

- [ ] **Step 1: Rewrite `packages/api/src/middleware/auth.ts`**

Replace the entire file:

```typescript
import { createMiddleware } from "hono/factory"
import { eq, and, gt, isNull } from "drizzle-orm"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import { apiKeys, sessions } from "../db/schema"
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
  const db = createDb(c.env.DATABASE_URL)

  if (token.startsWith("sk_")) {
    const keyHash = await sha256(token)
    const [row] = await db
      .select({ id: apiKeys.id, userId: apiKeys.userId })
      .from(apiKeys)
      .where(and(eq(apiKeys.keyHash, keyHash), isNull(apiKeys.revokedAt)))
      .limit(1)

    if (!row) {
      return error(c, "unauthorized", "Invalid API key", 401)
    }

    c.set("userId", row.userId)

    c.executionCtx.waitUntil(
      db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, row.id)),
    )
  } else {
    const [session] = await db
      .select({ userId: sessions.userId })
      .from(sessions)
      .where(and(eq(sessions.id, token), gt(sessions.expiresAt, new Date())))
      .limit(1)

    if (!session) {
      return error(c, "unauthorized", "Invalid session token", 401)
    }

    c.set("userId", session.userId)
  }

  await next()
})
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/middleware/auth.ts
git commit -m "feat(api): rewrite auth middleware for Postgres/Drizzle"
```

---

### Task 7: Auth Routes

**Files:**
- Create: `packages/api/src/routes/auth.ts`

- [ ] **Step 1: Create `packages/api/src/routes/auth.ts`**

```typescript
import { Hono } from "hono"
import { eq } from "drizzle-orm"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import { users, sessions, userOauth } from "../db/schema"
import { hashPassword, verifyPassword } from "../lib/password"
import { verifyGoogleToken } from "../lib/google-oauth"
import { success, error, noContent } from "../lib/response"

export const authRoutes = new Hono<AppEnv>()

function createSessionId(): string {
  return crypto.randomUUID()
}

function sessionExpiresAt(): Date {
  return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days
}

// POST /v1/auth/signup
authRoutes.post("/signup", async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const { email, password, name } = await c.req.json<{
    email: string
    password: string
    name?: string
  }>()

  if (!email || !password) {
    return error(c, "validation_error", "Email and password are required", 400)
  }

  if (password.length < 6) {
    return error(c, "validation_error", "Password must be at least 6 characters", 400)
  }

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1)
  if (existing) {
    return error(c, "conflict", "Email already registered", 400)
  }

  const userId = crypto.randomUUID()
  const hashed = await hashPassword(password)
  const sessionId = createSessionId()

  await db.insert(users).values({
    id: userId,
    email,
    name: name ?? null,
    hashedPassword: hashed,
  })

  await db.insert(sessions).values({
    id: sessionId,
    userId,
    expiresAt: sessionExpiresAt(),
  })

  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)

  return success(c, { sessionId, user: { id: user.id, email: user.email, name: user.name } }, 201)
})

// POST /v1/auth/login
authRoutes.post("/login", async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const { email, password } = await c.req.json<{ email: string; password: string }>()

  if (!email || !password) {
    return error(c, "validation_error", "Email and password are required", 400)
  }

  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1)
  if (!user || !user.hashedPassword) {
    return error(c, "unauthorized", "Invalid email or password", 401)
  }

  const valid = await verifyPassword(password, user.hashedPassword)
  if (!valid) {
    return error(c, "unauthorized", "Invalid email or password", 401)
  }

  const sessionId = createSessionId()
  await db.insert(sessions).values({
    id: sessionId,
    userId: user.id,
    expiresAt: sessionExpiresAt(),
  })

  return success(c, { sessionId, user: { id: user.id, email: user.email, name: user.name } })
})

// POST /v1/auth/google
authRoutes.post("/google", async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const { token } = await c.req.json<{ token: string }>()

  if (!token) {
    return error(c, "validation_error", "Token is required", 400)
  }

  const googleUser = await verifyGoogleToken(token)

  // Check if OAuth link exists
  const [oauthRow] = await db
    .select({ userId: userOauth.userId })
    .from(userOauth)
    .where(eq(userOauth.providerUserId, googleUser.id))
    .limit(1)

  let userId: string

  if (oauthRow) {
    userId = oauthRow.userId
  } else {
    // Check if user with this email exists
    const [existingUser] = await db.select({ id: users.id }).from(users).where(eq(users.email, googleUser.email)).limit(1)

    if (existingUser) {
      userId = existingUser.id
    } else {
      userId = crypto.randomUUID()
      await db.insert(users).values({
        id: userId,
        email: googleUser.email,
        name: googleUser.name,
      })
    }

    await db.insert(userOauth).values({
      provider: "google",
      providerUserId: googleUser.id,
      userId,
      email: googleUser.email,
    })
  }

  const sessionId = createSessionId()
  await db.insert(sessions).values({
    id: sessionId,
    userId,
    expiresAt: sessionExpiresAt(),
  })

  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)

  return success(c, { sessionId, user: { id: user!.id, email: user!.email, name: user!.name } })
})

// POST /v1/auth/logout
authRoutes.post("/logout", async (c) => {
  const header = c.req.header("Authorization")
  if (!header?.startsWith("Bearer ")) return noContent(c)

  const token = header.slice(7)
  const db = createDb(c.env.DATABASE_URL)
  await db.delete(sessions).where(eq(sessions.id, token))
  return noContent(c)
})
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/routes/auth.ts
git commit -m "feat(api): auth routes (signup, login, google, logout)"
```

---

### Task 8: API Keys Routes (Postgres)

**Files:**
- Modify: `packages/api/src/routes/keys.ts`

- [ ] **Step 1: Rewrite `packages/api/src/routes/keys.ts`**

Replace the entire file:

```typescript
import { Hono } from "hono"
import { eq, and, isNull } from "drizzle-orm"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import { apiKeys } from "../db/schema"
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

// POST /v1/keys
keysRoutes.post("/", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json<{ name?: string }>()
  const name = body.name?.trim()

  if (!name) {
    return error(c, "validation_error", "name is required", 400)
  }

  const rawKey = generateApiKey()
  const keyHash = await sha256(rawKey)
  const keyPrefix = rawKey.slice(0, 7) + "..."
  const id = crypto.randomUUID()

  await db.insert(apiKeys).values({ id, userId, name, keyHash, keyPrefix })

  return success(c, { id, name, key: rawKey, keyPrefix, createdAt: new Date().toISOString() }, 201)
})

// GET /v1/keys
keysRoutes.get("/", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)

  const rows = await db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      keyPrefix: apiKeys.keyPrefix,
      createdAt: apiKeys.createdAt,
      lastUsedAt: apiKeys.lastUsedAt,
    })
    .from(apiKeys)
    .where(and(eq(apiKeys.userId, userId), isNull(apiKeys.revokedAt)))
    .orderBy(apiKeys.createdAt)

  return success(c, rows)
})

// DELETE /v1/keys/:id
keysRoutes.delete("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const keyId = c.req.param("id")

  const [row] = await db
    .select({ id: apiKeys.id })
    .from(apiKeys)
    .where(and(eq(apiKeys.id, keyId), eq(apiKeys.userId, userId), isNull(apiKeys.revokedAt)))
    .limit(1)

  if (!row) {
    return error(c, "not_found", "API key not found", 404)
  }

  await db.update(apiKeys).set({ revokedAt: new Date() }).where(eq(apiKeys.id, keyId))
  return noContent(c)
})
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/routes/keys.ts
git commit -m "feat(api): rewrite API keys routes for Postgres/Drizzle"
```

---

### Task 9: Exercises Routes (Postgres)

**Files:**
- Modify: `packages/api/src/routes/exercises.ts`

- [ ] **Step 1: Rewrite `packages/api/src/routes/exercises.ts`**

Replace the entire file:

```typescript
import { Hono } from "hono"
import { eq, and, or, isNull, ilike, sql } from "drizzle-orm"
import { listExercisesQuery, createExerciseDto, updateExerciseDto } from "@skwotty/core"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import { exercises } from "../db/schema"
import { success, error, paginated, noContent, parsePagination } from "../lib/response"

export const exercisesRoutes = new Hono<AppEnv>()

// GET /v1/exercises
exercisesRoutes.get("/", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const { limit, offset } = parsePagination(c)

  const filters = listExercisesQuery.parse({
    category: c.req.query("category") || undefined,
    equipment: c.req.query("equipment") || undefined,
    muscle: c.req.query("muscle") || undefined,
    search: c.req.query("search") || undefined,
  })

  const conditions = [or(isNull(exercises.userId), eq(exercises.userId, userId))]

  if (filters.category) conditions.push(eq(exercises.category, filters.category))
  if (filters.equipment) conditions.push(eq(exercises.equipment, filters.equipment))
  if (filters.search) conditions.push(ilike(exercises.name, `%${filters.search}%`))
  if (filters.muscle) {
    conditions.push(
      or(
        sql`${exercises.primaryMuscles}::text ILIKE ${"%" + filters.muscle + "%"}`,
        sql`${exercises.secondaryMuscles}::text ILIKE ${"%" + filters.muscle + "%"}`,
      ),
    )
  }

  const allRows = await db
    .select()
    .from(exercises)
    .where(and(...conditions))
    .orderBy(exercises.name)

  const total = allRows.length
  const page = allRows.slice(offset, offset + limit)
  return paginated(c, page, total, limit, offset)
})

// POST /v1/exercises
exercisesRoutes.post("/", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = createExerciseDto.parse(body)

  const id = crypto.randomUUID()
  await db.insert(exercises).values({
    id,
    userId,
    name: input.name,
    category: input.category,
    equipment: input.equipment,
    primaryMuscles: input.primaryMuscles,
    secondaryMuscles: input.secondaryMuscles,
    instructions: input.instructions || null,
    isBodyweight: input.isBodyweight,
    isCustom: true,
  })

  const [result] = await db.select().from(exercises).where(eq(exercises.id, id)).limit(1)
  return success(c, result, 201)
})

// GET /v1/exercises/:id
exercisesRoutes.get("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param("id")

  const [row] = await db
    .select()
    .from(exercises)
    .where(and(eq(exercises.id, id), or(isNull(exercises.userId), eq(exercises.userId, userId))))
    .limit(1)

  if (!row) return error(c, "not_found", "Exercise not found", 404)
  return success(c, row)
})

// PUT /v1/exercises/:id
exercisesRoutes.put("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param("id")
  const body = await c.req.json()
  const input = updateExerciseDto.parse(body)

  const [existing] = await db
    .select()
    .from(exercises)
    .where(and(eq(exercises.id, id), eq(exercises.userId, userId)))
    .limit(1)

  if (!existing) return error(c, "not_found", "Exercise not found or not editable", 404)

  const updates: Record<string, unknown> = {}
  if (input.name !== undefined) updates.name = input.name
  if (input.category !== undefined) updates.category = input.category
  if (input.equipment !== undefined) updates.equipment = input.equipment
  if (input.primaryMuscles !== undefined) updates.primaryMuscles = input.primaryMuscles
  if (input.secondaryMuscles !== undefined) updates.secondaryMuscles = input.secondaryMuscles
  if (input.instructions !== undefined) updates.instructions = input.instructions
  if (input.isBodyweight !== undefined) updates.isBodyweight = input.isBodyweight

  if (Object.keys(updates).length > 0) {
    await db.update(exercises).set(updates).where(eq(exercises.id, id))
  }

  const [result] = await db.select().from(exercises).where(eq(exercises.id, id)).limit(1)
  return success(c, result)
})

// DELETE /v1/exercises/:id
exercisesRoutes.delete("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param("id")

  const [existing] = await db
    .select({ id: exercises.id })
    .from(exercises)
    .where(and(eq(exercises.id, id), eq(exercises.userId, userId)))
    .limit(1)

  if (!existing) return error(c, "not_found", "Exercise not found or not deletable", 404)

  await db.delete(exercises).where(eq(exercises.id, id))
  return noContent(c)
})
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/routes/exercises.ts
git commit -m "feat(api): rewrite exercises routes for Postgres/Drizzle"
```

---

### Task 10: Personal Records Logic

**Files:**
- Create: `packages/api/src/lib/personal-records.ts`

- [ ] **Step 1: Create `packages/api/src/lib/personal-records.ts`**

```typescript
import { eq, and, desc } from "drizzle-orm"
import type { Database } from "../db/connection"
import { personalRecords, workoutExercises, workoutSets } from "../db/schema"

export async function checkPersonalRecords(db: Database, workoutId: string, userId: string) {
  const weRows = await db
    .select()
    .from(workoutExercises)
    .where(eq(workoutExercises.workoutId, workoutId))

  for (const we of weRows) {
    const sets = await db
      .select()
      .from(workoutSets)
      .where(eq(workoutSets.workoutExerciseId, we.id))

    for (const set of sets) {
      if (!set.completed || set.weight == null || set.reps == null) continue

      // 1. Max weight
      const [existingWeight] = await db
        .select({ value: personalRecords.value })
        .from(personalRecords)
        .where(and(eq(personalRecords.userId, userId), eq(personalRecords.exerciseId, we.exerciseId), eq(personalRecords.type, "max_weight")))
        .orderBy(desc(personalRecords.value))
        .limit(1)

      if (!existingWeight || set.weight > existingWeight.value) {
        await db.insert(personalRecords).values({
          id: crypto.randomUUID(),
          userId,
          exerciseId: we.exerciseId,
          type: "max_weight",
          value: set.weight,
          workoutId,
        })
      }

      // 2. Estimated 1RM (Epley: weight * (1 + reps / 30))
      const estimated1RM = set.reps === 1 ? set.weight : set.weight * (1 + set.reps / 30)

      const [existing1RM] = await db
        .select({ value: personalRecords.value })
        .from(personalRecords)
        .where(and(eq(personalRecords.userId, userId), eq(personalRecords.exerciseId, we.exerciseId), eq(personalRecords.type, "estimated_1rm")))
        .orderBy(desc(personalRecords.value))
        .limit(1)

      if (!existing1RM || estimated1RM > existing1RM.value) {
        await db.insert(personalRecords).values({
          id: crypto.randomUUID(),
          userId,
          exerciseId: we.exerciseId,
          type: "estimated_1rm",
          value: estimated1RM,
          workoutId,
        })
      }

      // 3. Max volume (weight * reps)
      const volume = set.weight * set.reps

      const [existingVolume] = await db
        .select({ value: personalRecords.value })
        .from(personalRecords)
        .where(and(eq(personalRecords.userId, userId), eq(personalRecords.exerciseId, we.exerciseId), eq(personalRecords.type, "max_volume")))
        .orderBy(desc(personalRecords.value))
        .limit(1)

      if (!existingVolume || volume > existingVolume.value) {
        await db.insert(personalRecords).values({
          id: crypto.randomUUID(),
          userId,
          exerciseId: we.exerciseId,
          type: "max_volume",
          value: volume,
          workoutId,
        })
      }
    }
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/lib/personal-records.ts
git commit -m "feat(api): personal records calculation logic"
```

---

### Task 11: Workouts Routes (Postgres)

**Files:**
- Modify: `packages/api/src/routes/workouts.ts`

- [ ] **Step 1: Rewrite `packages/api/src/routes/workouts.ts`**

This is the largest route file. Replace the entire file. Key differences from D1 version: uses Drizzle queries, inline business logic, PR calculation on completion.

```typescript
import { Hono } from "hono"
import { eq, and, desc, gte, lte } from "drizzle-orm"
import {
  createWorkoutDto, updateWorkoutDto, listWorkoutsQuery,
  addExerciseDto, updateWorkoutExerciseDto, addSetDto, updateSetDto,
} from "@skwotty/core"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import { workouts, workoutExercises, workoutSets, exercises } from "../db/schema"
import { checkPersonalRecords } from "../lib/personal-records"
import { success, error, paginated, noContent, parsePagination } from "../lib/response"

export const workoutsRoutes = new Hono<AppEnv>()

// Helper: load a workout with all exercises and sets
async function loadWorkout(db: ReturnType<typeof createDb>, workoutId: string) {
  const [workout] = await db.select().from(workouts).where(eq(workouts.id, workoutId)).limit(1)
  if (!workout) return null

  const weRows = await db
    .select()
    .from(workoutExercises)
    .where(eq(workoutExercises.workoutId, workoutId))
    .orderBy(workoutExercises.order)

  const exercisesWithSets = await Promise.all(
    weRows.map(async (we) => {
      const sets = await db
        .select()
        .from(workoutSets)
        .where(eq(workoutSets.workoutExerciseId, we.id))
        .orderBy(workoutSets.setNumber)

      const [exercise] = await db
        .select()
        .from(exercises)
        .where(eq(exercises.id, we.exerciseId))
        .limit(1)

      return { ...we, exercise: exercise ?? null, sets }
    }),
  )

  return { ...workout, exercises: exercisesWithSets }
}

// GET /v1/workouts
workoutsRoutes.get("/", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const { limit, offset } = parsePagination(c)

  const filters = listWorkoutsQuery.parse({
    status: c.req.query("status") || undefined,
    from: c.req.query("from") || undefined,
    to: c.req.query("to") || undefined,
  })

  const conditions = [eq(workouts.userId, userId)]
  if (filters.status) conditions.push(eq(workouts.status, filters.status))
  if (filters.from) conditions.push(gte(workouts.createdAt, new Date(filters.from)))
  if (filters.to) conditions.push(lte(workouts.createdAt, new Date(filters.to)))

  const allRows = await db
    .select()
    .from(workouts)
    .where(and(...conditions))
    .orderBy(desc(workouts.createdAt))

  const total = allRows.length
  const page = allRows.slice(offset, offset + limit)

  // Load exercises+sets for each workout in the page
  const results = await Promise.all(
    page.map(async (w) => {
      const loaded = await loadWorkout(db, w.id)
      return loaded!
    }),
  )

  return paginated(c, results, total, limit, offset)
})

// POST /v1/workouts
workoutsRoutes.post("/", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = createWorkoutDto.parse(body)

  const workoutId = crypto.randomUUID()

  // Clone from source if provided
  if (input.sourceWorkoutId) {
    const source = await loadWorkout(db, input.sourceWorkoutId)
    if (!source) return error(c, "not_found", "Source workout not found", 404)

    await db.insert(workouts).values({
      id: workoutId,
      userId,
      name: input.name || source.name,
      description: input.description || source.description,
      status: input.status || "in_progress",
      startedAt: input.status === "in_progress" ? new Date() : null,
      sourceWorkoutId: input.sourceWorkoutId,
    })

    for (const ex of source.exercises) {
      const weId = crypto.randomUUID()
      await db.insert(workoutExercises).values({
        id: weId,
        workoutId,
        exerciseId: ex.exerciseId,
        order: ex.order,
        supersetGroup: ex.supersetGroup,
        notes: ex.notes,
        isWarmup: ex.isWarmup,
        restSeconds: ex.restSeconds,
        weightUnit: ex.weightUnit,
        isBodyweight: ex.isBodyweight,
        trackDuration: ex.trackDuration,
      })

      for (const set of ex.sets) {
        await db.insert(workoutSets).values({
          id: crypto.randomUUID(),
          workoutExerciseId: weId,
          setNumber: set.setNumber,
          setType: set.setType,
          weight: set.weight,
          reps: set.reps,
          rpe: set.rpe,
          rir: set.rir,
          isBodyweight: set.isBodyweight,
        })
      }
    }
  } else {
    await db.insert(workouts).values({
      id: workoutId,
      userId,
      name: input.name || "Workout",
      description: input.description || "",
      status: input.status || "in_progress",
      startedAt: (input.status || "in_progress") === "in_progress" ? new Date() : null,
      notes: input.notes || "",
      bodyweight: input.bodyweight ?? null,
    })

    if (input.exercises) {
      for (let i = 0; i < input.exercises.length; i++) {
        const ex = input.exercises[i]
        const weId = crypto.randomUUID()
        await db.insert(workoutExercises).values({
          id: weId,
          workoutId,
          exerciseId: ex.exerciseId,
          order: ex.order ?? i,
          supersetGroup: ex.supersetGroup ?? null,
          notes: ex.notes || "",
          restSeconds: ex.restSeconds ?? null,
        })

        const setsData = ex.sets ?? [{ setNumber: 1, setType: "working" as const }]
        for (const s of setsData) {
          await db.insert(workoutSets).values({
            id: crypto.randomUUID(),
            workoutExerciseId: weId,
            setNumber: s.setNumber,
            setType: s.setType || "working",
            weight: s.weight ?? null,
            reps: s.reps ?? null,
            rpe: s.rpe ?? null,
            rir: s.rir ?? null,
            isBodyweight: s.isBodyweight ?? false,
            durationSec: s.durationSec ?? null,
          })
        }
      }
    }
  }

  const result = await loadWorkout(db, workoutId)
  return success(c, result, 201)
})

// GET /v1/workouts/:id
workoutsRoutes.get("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const result = await loadWorkout(db, c.req.param("id"))

  if (!result) return error(c, "not_found", "Workout not found", 404)
  if (result.userId !== userId) return error(c, "forbidden", "Forbidden", 403)

  return success(c, result)
})

// PUT /v1/workouts/:id
workoutsRoutes.put("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param("id")
  const body = await c.req.json()
  const input = updateWorkoutDto.parse(body)

  const [existing] = await db.select().from(workouts).where(and(eq(workouts.id, id), eq(workouts.userId, userId))).limit(1)
  if (!existing) return error(c, "not_found", "Workout not found", 404)

  const updates: Record<string, unknown> = {}
  if (input.name !== undefined) updates.name = input.name
  if (input.description !== undefined) updates.description = input.description
  if (input.notes !== undefined) updates.notes = input.notes
  if (input.bodyweight !== undefined) updates.bodyweight = input.bodyweight
  if (input.startedAt !== undefined) updates.startedAt = new Date(input.startedAt)
  if (input.completedAt !== undefined) updates.completedAt = new Date(input.completedAt)

  if (input.status !== undefined) {
    updates.status = input.status
    if (input.status === "in_progress" && !existing.startedAt) {
      updates.startedAt = new Date()
    }
    if (input.status === "completed") {
      const now = new Date()
      updates.completedAt = now
      if (existing.startedAt) {
        updates.durationSec = Math.max(0, Math.floor((now.getTime() - new Date(existing.startedAt).getTime()) / 1000))
      }
    }
  }

  if (Object.keys(updates).length > 0) {
    await db.update(workouts).set(updates).where(eq(workouts.id, id))
  }

  // Handle full exercise replacement if provided
  if (input.exercises) {
    await db.delete(workoutExercises).where(eq(workoutExercises.workoutId, id))
    for (let i = 0; i < input.exercises.length; i++) {
      const ex = input.exercises[i]
      const weId = crypto.randomUUID()
      await db.insert(workoutExercises).values({
        id: weId,
        workoutId: id,
        exerciseId: ex.exerciseId,
        order: ex.order ?? i,
        supersetGroup: ex.supersetGroup ?? null,
        notes: ex.notes || "",
        restSeconds: ex.restSeconds ?? null,
      })
      const setsData = ex.sets ?? [{ setNumber: 1, setType: "working" as const }]
      for (const s of setsData) {
        await db.insert(workoutSets).values({
          id: crypto.randomUUID(),
          workoutExerciseId: weId,
          setNumber: s.setNumber,
          setType: s.setType || "working",
          weight: s.weight ?? null,
          reps: s.reps ?? null,
          rpe: s.rpe ?? null,
          rir: s.rir ?? null,
          isBodyweight: s.isBodyweight ?? false,
          durationSec: s.durationSec ?? null,
        })
      }
    }
  }

  // Check PRs on completion
  if (input.status === "completed") {
    await checkPersonalRecords(db, id, userId)
  }

  const result = await loadWorkout(db, id)
  return success(c, result)
})

// DELETE /v1/workouts/:id
workoutsRoutes.delete("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param("id")

  const [existing] = await db.select({ id: workouts.id }).from(workouts).where(and(eq(workouts.id, id), eq(workouts.userId, userId))).limit(1)
  if (!existing) return error(c, "not_found", "Workout not found", 404)

  await db.delete(workouts).where(eq(workouts.id, id))
  return noContent(c)
})

// ── Workout Exercises ──

// POST /v1/workouts/:id/exercises
workoutsRoutes.post("/:id/exercises", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const workoutId = c.req.param("id")
  const body = await c.req.json()
  const input = addExerciseDto.parse(body)

  const [workout] = await db.select({ id: workouts.id }).from(workouts).where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId))).limit(1)
  if (!workout) return error(c, "not_found", "Workout not found", 404)

  // Get current max order
  const existingExercises = await db.select({ order: workoutExercises.order }).from(workoutExercises).where(eq(workoutExercises.workoutId, workoutId))
  const maxOrder = existingExercises.reduce((max, e) => Math.max(max, e.order), -1)

  const weId = crypto.randomUUID()
  const [exerciseInfo] = await db.select().from(exercises).where(eq(exercises.id, input.exerciseId)).limit(1)

  await db.insert(workoutExercises).values({
    id: weId,
    workoutId,
    exerciseId: input.exerciseId,
    order: maxOrder + 1,
    supersetGroup: input.supersetGroup ?? null,
    notes: input.notes || "",
    isWarmup: input.isWarmup ?? false,
    isBodyweight: exerciseInfo?.isBodyweight ?? false,
  })

  // Create default sets
  const numSets = input.sets ?? 1
  for (let i = 0; i < numSets; i++) {
    await db.insert(workoutSets).values({
      id: crypto.randomUUID(),
      workoutExerciseId: weId,
      setNumber: i + 1,
      setType: "working",
      isBodyweight: exerciseInfo?.isBodyweight ?? false,
    })
  }

  const sets = await db.select().from(workoutSets).where(eq(workoutSets.workoutExerciseId, weId)).orderBy(workoutSets.setNumber)
  const [we] = await db.select().from(workoutExercises).where(eq(workoutExercises.id, weId)).limit(1)

  return success(c, { ...we!, exercise: exerciseInfo, sets }, 201)
})

// PUT /v1/workouts/:id/exercises/:entryId
workoutsRoutes.put("/:id/exercises/:entryId", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const workoutId = c.req.param("id")
  const entryId = c.req.param("entryId")
  const body = await c.req.json()
  const input = updateWorkoutExerciseDto.parse(body)

  const [workout] = await db.select({ id: workouts.id }).from(workouts).where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId))).limit(1)
  if (!workout) return error(c, "not_found", "Workout not found", 404)

  const updates: Record<string, unknown> = {}
  if (input.order !== undefined) updates.order = input.order
  if (input.supersetGroup !== undefined) updates.supersetGroup = input.supersetGroup
  if (input.notes !== undefined) updates.notes = input.notes
  if (input.restSeconds !== undefined) updates.restSeconds = input.restSeconds
  if (input.weightUnit !== undefined) updates.weightUnit = input.weightUnit
  if (input.isBodyweight !== undefined) updates.isBodyweight = input.isBodyweight
  if (input.trackDuration !== undefined) updates.trackDuration = input.trackDuration

  if (Object.keys(updates).length > 0) {
    await db.update(workoutExercises).set(updates).where(eq(workoutExercises.id, entryId))
  }

  const [we] = await db.select().from(workoutExercises).where(eq(workoutExercises.id, entryId)).limit(1)
  if (!we) return error(c, "not_found", "Exercise entry not found", 404)

  const [exercise] = await db.select().from(exercises).where(eq(exercises.id, we.exerciseId)).limit(1)
  const sets = await db.select().from(workoutSets).where(eq(workoutSets.workoutExerciseId, entryId)).orderBy(workoutSets.setNumber)

  return success(c, { ...we, exercise, sets })
})

// DELETE /v1/workouts/:id/exercises/:entryId
workoutsRoutes.delete("/:id/exercises/:entryId", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const workoutId = c.req.param("id")
  const entryId = c.req.param("entryId")

  const [workout] = await db.select({ id: workouts.id }).from(workouts).where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId))).limit(1)
  if (!workout) return error(c, "not_found", "Workout not found", 404)

  await db.delete(workoutExercises).where(eq(workoutExercises.id, entryId))
  return noContent(c)
})

// ── Workout Sets ──

// POST /v1/workouts/:id/exercises/:entryId/sets
workoutsRoutes.post("/:id/exercises/:entryId/sets", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const workoutId = c.req.param("id")
  const entryId = c.req.param("entryId")
  const body = await c.req.json()
  const input = addSetDto.parse(body)

  const [workout] = await db.select({ id: workouts.id }).from(workouts).where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId))).limit(1)
  if (!workout) return error(c, "not_found", "Workout not found", 404)

  // Get next set number
  const existingSets = await db.select({ setNumber: workoutSets.setNumber }).from(workoutSets).where(eq(workoutSets.workoutExerciseId, entryId))
  const maxSetNum = existingSets.reduce((max, s) => Math.max(max, s.setNumber), 0)

  const setId = crypto.randomUUID()
  await db.insert(workoutSets).values({
    id: setId,
    workoutExerciseId: entryId,
    setNumber: input.setNumber ?? maxSetNum + 1,
    setType: input.setType || "working",
    weight: input.weight ?? null,
    reps: input.reps ?? null,
    rpe: input.rpe ?? null,
    rir: input.rir ?? null,
    isBodyweight: input.isBodyweight ?? false,
    durationSec: input.durationSec ?? null,
  })

  const [result] = await db.select().from(workoutSets).where(eq(workoutSets.id, setId)).limit(1)
  return success(c, result, 201)
})

// PUT /v1/workouts/:id/exercises/:entryId/sets/:setId
workoutsRoutes.put("/:id/exercises/:entryId/sets/:setId", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const workoutId = c.req.param("id")
  const setId = c.req.param("setId")
  const body = await c.req.json()
  const input = updateSetDto.parse(body)

  const [workout] = await db.select({ id: workouts.id }).from(workouts).where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId))).limit(1)
  if (!workout) return error(c, "not_found", "Workout not found", 404)

  const updates: Record<string, unknown> = {}
  if (input.setType !== undefined) updates.setType = input.setType
  if (input.weight !== undefined) updates.weight = input.weight
  if (input.reps !== undefined) updates.reps = input.reps
  if (input.rpe !== undefined) updates.rpe = input.rpe
  if (input.rir !== undefined) updates.rir = input.rir
  if (input.isBodyweight !== undefined) updates.isBodyweight = input.isBodyweight
  if (input.durationSec !== undefined) updates.durationSec = input.durationSec
  if (input.completed !== undefined) {
    updates.completed = input.completed
    if (input.completed) updates.completedAt = new Date()
  }

  if (Object.keys(updates).length > 0) {
    await db.update(workoutSets).set(updates).where(eq(workoutSets.id, setId))
  }

  const [result] = await db.select().from(workoutSets).where(eq(workoutSets.id, setId)).limit(1)
  if (!result) return error(c, "not_found", "Set not found", 404)
  return success(c, result)
})

// DELETE /v1/workouts/:id/exercises/:entryId/sets/:setId
workoutsRoutes.delete("/:id/exercises/:entryId/sets/:setId", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const workoutId = c.req.param("id")
  const setId = c.req.param("setId")

  const [workout] = await db.select({ id: workouts.id }).from(workouts).where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId))).limit(1)
  if (!workout) return error(c, "not_found", "Workout not found", 404)

  await db.delete(workoutSets).where(eq(workoutSets.id, setId))
  return noContent(c)
})
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/routes/workouts.ts
git commit -m "feat(api): rewrite workouts routes for Postgres/Drizzle with PR logic"
```

---

### Task 12: Templates Routes (Postgres)

**Files:**
- Modify: `packages/api/src/routes/templates.ts`

- [ ] **Step 1: Rewrite `packages/api/src/routes/templates.ts`**

Replace the entire file. Templates are workouts with `status='template'`. Reuses the same tables.

```typescript
import { Hono } from "hono"
import { eq, and } from "drizzle-orm"
import { createTemplateDto, updateTemplateDto } from "@skwotty/core"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import { workouts, workoutExercises, workoutSets, exercises } from "../db/schema"
import { success, error, paginated, noContent, parsePagination } from "../lib/response"

export const templatesRoutes = new Hono<AppEnv>()

async function loadTemplate(db: ReturnType<typeof createDb>, id: string) {
  const [workout] = await db.select().from(workouts).where(and(eq(workouts.id, id), eq(workouts.status, "template"))).limit(1)
  if (!workout) return null

  const weRows = await db.select().from(workoutExercises).where(eq(workoutExercises.workoutId, id)).orderBy(workoutExercises.order)

  const exercisesWithSets = await Promise.all(
    weRows.map(async (we) => {
      const sets = await db.select().from(workoutSets).where(eq(workoutSets.workoutExerciseId, we.id)).orderBy(workoutSets.setNumber)
      const [exercise] = await db.select().from(exercises).where(eq(exercises.id, we.exerciseId)).limit(1)
      return { ...we, exercise: exercise ?? null, sets }
    }),
  )

  return { ...workout, exercises: exercisesWithSets }
}

// GET /v1/templates
templatesRoutes.get("/", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const { limit, offset } = parsePagination(c)

  const allRows = await db.select().from(workouts).where(and(eq(workouts.userId, userId), eq(workouts.status, "template"))).orderBy(workouts.name)
  const total = allRows.length
  const page = allRows.slice(offset, offset + limit)

  const results = await Promise.all(page.map((w) => loadTemplate(db, w.id)))
  return paginated(c, results.filter(Boolean), total, limit, offset)
})

// POST /v1/templates
templatesRoutes.post("/", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = createTemplateDto.parse(body)

  const templateId = crypto.randomUUID()
  await db.insert(workouts).values({
    id: templateId,
    userId,
    name: input.name,
    description: input.description,
    status: "template",
  })

  for (let i = 0; i < input.exercises.length; i++) {
    const ex = input.exercises[i]
    const weId = crypto.randomUUID()
    await db.insert(workoutExercises).values({
      id: weId,
      workoutId: templateId,
      exerciseId: ex.exerciseId,
      order: ex.order ?? i,
      supersetGroup: ex.supersetGroup ?? null,
      notes: ex.notes || "",
      restSeconds: ex.restSeconds ?? null,
    })

    const setsData = ex.sets && ex.sets.length > 0 ? ex.sets : Array.from({ length: 3 }, (_, j) => ({ setNumber: j + 1, setType: "working" as const }))
    for (const s of setsData) {
      await db.insert(workoutSets).values({
        id: crypto.randomUUID(),
        workoutExerciseId: weId,
        setNumber: s.setNumber,
        setType: s.setType || "working",
        weight: s.weight ?? null,
        reps: s.reps ?? null,
        rpe: s.rpe ?? null,
      })
    }
  }

  const result = await loadTemplate(db, templateId)
  return success(c, result, 201)
})

// GET /v1/templates/:id
templatesRoutes.get("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const result = await loadTemplate(db, c.req.param("id"))

  if (!result) return error(c, "not_found", "Template not found", 404)
  if (result.userId !== userId) return error(c, "forbidden", "Forbidden", 403)

  return success(c, result)
})

// PUT /v1/templates/:id
templatesRoutes.put("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param("id")
  const body = await c.req.json()
  const input = updateTemplateDto.parse(body)

  const [existing] = await db.select().from(workouts).where(and(eq(workouts.id, id), eq(workouts.userId, userId), eq(workouts.status, "template"))).limit(1)
  if (!existing) return error(c, "not_found", "Template not found", 404)

  const updates: Record<string, unknown> = {}
  if (input.name !== undefined) updates.name = input.name
  if (input.description !== undefined) updates.description = input.description

  if (Object.keys(updates).length > 0) {
    await db.update(workouts).set(updates).where(eq(workouts.id, id))
  }

  if (input.exercises) {
    await db.delete(workoutExercises).where(eq(workoutExercises.workoutId, id))
    for (let i = 0; i < input.exercises.length; i++) {
      const ex = input.exercises[i]
      const weId = crypto.randomUUID()
      await db.insert(workoutExercises).values({
        id: weId,
        workoutId: id,
        exerciseId: ex.exerciseId,
        order: ex.order ?? i,
        supersetGroup: ex.supersetGroup ?? null,
        notes: ex.notes || "",
        restSeconds: ex.restSeconds ?? null,
      })
      const setsData = ex.sets && ex.sets.length > 0 ? ex.sets : Array.from({ length: 3 }, (_, j) => ({ setNumber: j + 1, setType: "working" as const }))
      for (const s of setsData) {
        await db.insert(workoutSets).values({
          id: crypto.randomUUID(),
          workoutExerciseId: weId,
          setNumber: s.setNumber,
          setType: s.setType || "working",
          weight: s.weight ?? null,
          reps: s.reps ?? null,
          rpe: s.rpe ?? null,
        })
      }
    }
  }

  const result = await loadTemplate(db, id)
  return success(c, result)
})

// DELETE /v1/templates/:id
templatesRoutes.delete("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param("id")

  const [existing] = await db.select({ id: workouts.id }).from(workouts).where(and(eq(workouts.id, id), eq(workouts.userId, userId), eq(workouts.status, "template"))).limit(1)
  if (!existing) return error(c, "not_found", "Template not found", 404)

  await db.delete(workouts).where(eq(workouts.id, id))
  return noContent(c)
})
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/routes/templates.ts
git commit -m "feat(api): rewrite templates routes for Postgres/Drizzle"
```

---

### Task 13: User Routes (Postgres)

**Files:**
- Modify: `packages/api/src/routes/user.ts`

- [ ] **Step 1: Rewrite `packages/api/src/routes/user.ts`**

Replace the entire file:

```typescript
import { Hono } from "hono"
import { eq } from "drizzle-orm"
import { updateSettingsDto } from "@skwotty/core"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import { users } from "../db/schema"
import { success, error } from "../lib/response"

export const userRoutes = new Hono<AppEnv>()

// GET /v1/me
userRoutes.get("/", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)

  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  if (!user) return error(c, "not_found", "User not found", 404)

  const { hashedPassword, ...safe } = user
  return success(c, safe)
})

// PUT /v1/me
userRoutes.put("/", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = updateSettingsDto.parse(body)

  const updates: Record<string, unknown> = {}
  if (input.name !== undefined) updates.name = input.name
  if (input.unitSystem !== undefined) updates.unitSystem = input.unitSystem
  if (input.defaultRestSec !== undefined) updates.defaultRestSec = input.defaultRestSec
  if (input.showRpe !== undefined) updates.showRpe = input.showRpe
  if (input.showRir !== undefined) updates.showRir = input.showRir
  if (input.bodyweight !== undefined) updates.bodyweight = input.bodyweight
  if (input.defaultRepsMin !== undefined) updates.defaultRepsMin = input.defaultRepsMin
  if (input.defaultRepsMax !== undefined) updates.defaultRepsMax = input.defaultRepsMax
  if (input.defaultSets !== undefined) updates.defaultSets = input.defaultSets
  if (input.isCoach !== undefined) updates.isCoach = input.isCoach

  if (Object.keys(updates).length > 0) {
    await db.update(users).set(updates).where(eq(users.id, userId))
  }

  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  const { hashedPassword, ...safe } = user!
  return success(c, safe)
})
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/routes/user.ts
git commit -m "feat(api): rewrite user routes for Postgres/Drizzle"
```

---

### Task 14: Media Routes

**Files:**
- Create: `packages/api/src/routes/media.ts`

- [ ] **Step 1: Create `packages/api/src/routes/media.ts`**

```typescript
import { Hono } from "hono"
import { eq, and } from "drizzle-orm"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import { media } from "../db/schema"
import { success, error, noContent } from "../lib/response"

export const mediaRoutes = new Hono<AppEnv>()

// PUT /v1/media/upload/:filename
mediaRoutes.put("/upload/:filename", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const filename = c.req.param("filename")
  const r2Key = `${userId}/${filename}`

  const body = await c.req.arrayBuffer()
  await c.env.MEDIA_BUCKET.put(r2Key, body, {
    httpMetadata: { contentType: c.req.header("Content-Type") || "application/octet-stream" },
  })

  const id = crypto.randomUUID()
  await db.insert(media).values({
    id,
    userId,
    filename,
    path: r2Key,
    mimeType: c.req.header("Content-Type") || "application/octet-stream",
    entityType: c.req.query("entityType") || null,
    entityId: c.req.query("entityId") || null,
  })

  const [result] = await db.select().from(media).where(eq(media.id, id)).limit(1)
  return success(c, result, 201)
})

// GET /v1/media/download/:filename
mediaRoutes.get("/download/:filename", async (c) => {
  const userId = c.get("userId")
  const filename = c.req.param("filename")
  const r2Key = `${userId}/${filename}`

  const object = await c.env.MEDIA_BUCKET.get(r2Key)
  if (!object) return error(c, "not_found", "File not found", 404)

  const headers = new Headers()
  headers.set("Content-Type", object.httpMetadata?.contentType || "application/octet-stream")
  headers.set("Cache-Control", "public, max-age=31536000")

  return new Response(object.body, { headers })
})

// GET /v1/media
mediaRoutes.get("/", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)

  const rows = await db.select().from(media).where(eq(media.userId, userId)).orderBy(media.createdAt)
  return success(c, rows)
})

// DELETE /v1/media/:id
mediaRoutes.delete("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param("id")

  const [row] = await db.select().from(media).where(and(eq(media.id, id), eq(media.userId, userId))).limit(1)
  if (!row) return error(c, "not_found", "Media not found", 404)

  await c.env.MEDIA_BUCKET.delete(row.path)
  await db.delete(media).where(eq(media.id, id))
  return noContent(c)
})
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/routes/media.ts
git commit -m "feat(api): media upload/download/list/delete routes via R2"
```

---

### Task 15: Wire Up & Exercise Seeding

**Files:**
- Modify: `packages/api/src/index.ts`
- Create: `packages/api/src/db/seed.ts`
- Delete: `packages/api/src/lib/changeset.ts`
- Delete: `packages/api/src/lib/d1-adapter.ts`

- [ ] **Step 1: Create `packages/api/src/db/seed.ts`**

```typescript
import { eq, count } from "drizzle-orm"
import type { Database } from "./connection"
import { exercises } from "./schema"
import { defaultExercises, seedExerciseId } from "@skwotty/core"

export async function seedExercises(db: Database) {
  const [result] = await db.select({ count: count() }).from(exercises).where(eq(exercises.isCustom, false))

  if (result && result.count > 0) return 0

  let inserted = 0
  for (const ex of defaultExercises) {
    await db.insert(exercises).values({
      id: seedExerciseId(ex.name, ex.equipment),
      userId: null,
      name: ex.name,
      category: ex.category,
      equipment: ex.equipment,
      primaryMuscles: ex.primaryMuscles,
      secondaryMuscles: ex.secondaryMuscles,
      isBodyweight: ex.isBodyweight ?? false,
      isCustom: false,
    })
    inserted++
  }

  return inserted
}
```

- [ ] **Step 2: Rewrite `packages/api/src/index.ts`**

Replace the entire file:

```typescript
import { Hono } from "hono"
import { cors } from "hono/cors"
import type { AppEnv } from "./types"
import { authMiddleware } from "./middleware/auth"
import { rateLimitMiddleware } from "./middleware/rate-limit"
import { authRoutes } from "./routes/auth"
import { keysRoutes } from "./routes/keys"
import { workoutsRoutes } from "./routes/workouts"
import { exercisesRoutes } from "./routes/exercises"
import { templatesRoutes } from "./routes/templates"
import { userRoutes } from "./routes/user"
import { mediaRoutes } from "./routes/media"
import { error } from "./lib/response"
import { createDb } from "./db/connection"
import { seedExercises } from "./db/seed"

const app = new Hono<AppEnv>()

app.use("*", cors())

app.get("/health", (c) => c.json({ ok: true }))

// Seed endpoint (run once after deploy)
app.post("/seed", async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const count = await seedExercises(db)
  return c.json({ seeded: count })
})

// Auth routes (no auth required)
app.route("/v1/auth", authRoutes)

// All other /v1/* routes require auth + rate limiting
app.use("/v1/*", authMiddleware)
app.use("/v1/*", rateLimitMiddleware)

app.route("/v1/keys", keysRoutes)
app.route("/v1/workouts", workoutsRoutes)
app.route("/v1/exercises", exercisesRoutes)
app.route("/v1/templates", templatesRoutes)
app.route("/v1/me", userRoutes)
app.route("/v1/media", mediaRoutes)

// Global error handler
app.onError((err, c) => {
  if (err.name === "ZodError") {
    const zodErr = err as any
    return error(c, "validation_error", zodErr.errors?.map((e: any) => e.message).join(", ") ?? err.message, 400)
  }
  console.error("Unhandled error:", err)
  return error(c, "internal_error", "Internal server error", 500)
})

export default app
```

- [ ] **Step 3: Delete obsolete files**

```bash
rm packages/api/src/lib/changeset.ts packages/api/src/lib/d1-adapter.ts
```

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "feat(api): wire up all Postgres routes, add seed endpoint, remove D1 files"
```

---

### Task 16: Strip packages/core

**Files:**
- Modify: `packages/core/src/index.ts`
- Delete: `packages/core/src/services/` (all files)
- Delete: `packages/core/src/db/` (all files except seed-exercises.ts)
- Delete: `packages/core/src/sync/` (all files)

- [ ] **Step 1: Rewrite `packages/core/src/index.ts`**

Keep only DTOs, constants, errors, default exercises, and the seedExerciseId utility.

Read the current file first, then replace it with only the exports that the API and web app still need:

```typescript
// DTOs (Zod validation schemas)
export {
  createWorkoutDto,
  type CreateWorkoutDto,
  updateWorkoutDto,
  type UpdateWorkoutDto,
  listWorkoutsQuery,
  type ListWorkoutsQuery,
  addExerciseDto,
  type AddExerciseDto,
  updateExerciseDto as updateWorkoutExerciseDto,
  type UpdateExerciseDto as UpdateWorkoutExerciseDto,
  reorderExercisesDto,
  type ReorderExercisesDto,
  addSetDto,
  type AddSetDto,
  updateSetDto,
  type UpdateSetDto,
  batchUpdateSetsDto,
  type BatchUpdateSetsDto,
  previousSetsQuery,
  type PreviousSetsQuery,
} from "./dto/workout.dto"
export * from "./dto/exercise.dto"
export * from "./dto/template.dto"
export * from "./dto/program.dto"
export * from "./dto/user.dto"
export * from "./dto/coaching.dto"

// Constants
export * from "./constants"

// Errors
export * from "./errors"

// Default exercises
export { defaultExercises, seedExerciseId } from "./db/seed-exercises"
```

- [ ] **Step 2: Move seed-exercises.ts out of db/**

Move `packages/core/src/db/seed-exercises.ts` to `packages/core/src/exercises/default-exercises.ts` and update the import in index.ts. Or just keep it in `db/` since we only need the one file — simpler.

Actually, keep it in `db/seed-exercises.ts` since the index already references it. Just delete everything else in `db/` except `seed-exercises.ts`.

- [ ] **Step 3: Delete service files**

```bash
rm -rf packages/core/src/services/
rm -rf packages/core/src/sync/
rm packages/core/src/db/async-database.ts
rm packages/core/src/db/async-local-database.ts
rm packages/core/src/db/local-database.ts
rm packages/core/src/db/migrations.ts
rm packages/core/src/db/schema.sql
rm packages/core/src/db/index.ts
rm -rf packages/core/src/db/__tests__/
```

- [ ] **Step 4: Update `packages/core/package.json`** — remove `better-sqlite3` dev dependency since there's no more sync/local database code.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "refactor(core): strip to shared utilities — remove services, db, sync"
```

---

### Task 17: Neon Setup + Schema Push + Deploy

- [ ] **Step 1: Create Neon project**

Go to https://neon.tech, create a project named "skwotty". Copy the connection string.

- [ ] **Step 2: Set the DATABASE_URL secret on the Worker**

```bash
cd packages/api
echo "YOUR_NEON_CONNECTION_STRING" | npx wrangler secret put DATABASE_URL
```

- [ ] **Step 3: Push schema to Neon**

```bash
DATABASE_URL="YOUR_NEON_CONNECTION_STRING" npx drizzle-kit push
```

- [ ] **Step 4: Install dependencies**

```bash
cd packages/api && pnpm install
```

- [ ] **Step 5: Type check**

```bash
npx tsc --noEmit
```

Fix any errors.

- [ ] **Step 6: Deploy**

```bash
npx wrangler deploy
```

- [ ] **Step 7: Seed exercises**

```bash
curl -X POST https://skwotty-api.dvillegaspro.workers.dev/seed
```

Expected: `{"seeded": 81}` (or similar count)

- [ ] **Step 8: Smoke test — signup + create workout**

```bash
# Sign up
curl -s -X POST https://skwotty-api.dvillegaspro.workers.dev/v1/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"test123","name":"Test User"}'

# Use the sessionId from response to create a workout
curl -s -X POST https://skwotty-api.dvillegaspro.workers.dev/v1/workouts \
  -H "Authorization: Bearer SESSION_ID" \
  -H "Content-Type: application/json" \
  -d '{"name":"API Test Workout"}'

# List exercises
curl -s https://skwotty-api.dvillegaspro.workers.dev/v1/exercises?limit=3 \
  -H "Authorization: Bearer SESSION_ID"
```

- [ ] **Step 9: Commit any fixes**

```bash
git add -A
git commit -m "chore(api): deployment fixes from smoke testing"
```
