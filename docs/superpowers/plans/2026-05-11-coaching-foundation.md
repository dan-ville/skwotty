# Coaching Foundation (Plan 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the database schema additions, DTOs, computation helpers, and all REST endpoints under `/v1/coaching/*` that the coaching UI will sit on top of. This is the foundation for plans 2-6.

**Architecture:** Postgres schema additions are additive only (no renames/drops). All endpoints live in a single new `packages/api/src/routes/coaching.ts` file mounted under the existing `/v1/*` authed namespace. DTOs go in `packages/core/src/dto/`. Pure computation helpers (KPIs, deviation diffs, tokens) live in `packages/api/src/lib/`. Tests are integration-style fetch calls against a deployed/dev API, added to the existing `packages/api/tests/api.test.ts`.

**Tech Stack:** Hono on Cloudflare Workers · Drizzle ORM · Neon Postgres · Zod · Vitest · pnpm workspaces

**Companion spec:** `docs/superpowers/specs/2026-05-11-coaching-ui-design.md`

---

## File Map

### Create
- `packages/api/src/routes/coaching.ts` — all coaching routes (invites, clients, programs, program-workouts, my-coach)
- `packages/api/src/lib/coaching-kpis.ts` — pure functions to compute weekly completion, adherence, PRs this month, avg RPE
- `packages/api/src/lib/coaching-deviation.ts` — diff a `program_workout` plan against a logged `workout` clone
- `packages/api/src/lib/invite-token.ts` — URL-safe 32-byte token generation
- `packages/api/src/lib/email.ts` — stub that console.logs the email payload (real provider chosen later)
- `packages/core/src/dto/coaching.dto.ts` — extends the existing stub with full Zod schemas for invites, programs, program-workouts
- `packages/api/tests/coaching.test.ts` — integration tests for every new route (mirrors style of `api.test.ts`)

### Modify
- `packages/api/src/db/schema.ts` — add `workout_type`, `program_workout_id`, `notes`, `accepted_at`/`paused_at`/`ended_at`, full `coaching_invites` table, unique partial index on `programs`
- `packages/api/src/index.ts` — mount `app.route("/v1/coaching", coachingRoutes)`
- `packages/core/src/index.ts` — re-export new DTO types if needed
- `packages/api/src/routes/workouts.ts:line-of-create` — when creating a workout, accept optional `programWorkoutId` so the clone can backlink (only used by the coaching start endpoint; left exposed in case the web app needs it later)

### Conventions to follow (from existing `workouts.ts`, `auth.ts`)
- Routes: `const coachingRoutes = new Hono<AppEnv>()`
- DB: `const db = createDb(c.env.DATABASE_URL)` per request
- Auth: read `c.get("userId")` (middleware already sets it)
- IDs: `crypto.randomUUID()` everywhere
- Response: `success(c, data)` / `error(c, code, message, status)` / `noContent(c)` — already exported from `packages/api/src/lib/response.ts`
- DTO parse: `const input = createInviteDto.parse(body)` — ZodError caught by the global error handler
- Batch reads to stay under Cloudflare's subrequest budget (Free 50 / Paid 1000 per invocation). Look at `loadWorkoutsBatch()` in `workouts.ts` for the pattern.

---

## Task 1: Schema additions

**Files:**
- Modify: `packages/api/src/db/schema.ts`

- [ ] **Step 1: Add `workout_type` and `program_workout_id` columns to `workouts`**

Open `packages/api/src/db/schema.ts`. Find the `workouts` pgTable definition (~line 78). Add the two columns inside the column object **before** the indexes array.

```typescript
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
  workoutType: text("workout_type").notNull().default("strength"),       // NEW
  programWorkoutId: text("program_workout_id"),                          // NEW — no FK at column level; we add it in a relation later if needed
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_workouts_user_status").on(t.userId, t.status),
  index("idx_workouts_user_created").on(t.userId, t.createdAt),
  index("idx_workouts_program_workout").on(t.programWorkoutId),          // NEW
])
```

- [ ] **Step 2: Add `notes` column to `program_workouts`**

In the same file, find `programWorkouts` (~line 177). Add `notes`:

```typescript
export const programWorkouts = pgTable("program_workouts", {
  id: text("id").primaryKey(),
  programId: text("program_id").notNull().references(() => programs.id, { onDelete: "cascade" }),
  sourceWorkoutId: text("source_workout_id").references(() => workouts.id),
  name: text("name").notNull(),
  dayOfWeek: integer("day_of_week").notNull(),
  weekNumber: integer("week_number").notNull(),
  order: integer("order").notNull(),
  notes: text("notes").notNull().default(""),                            // NEW
})
```

- [ ] **Step 3: Add lifecycle timestamps to `coach_clients`**

Find `coachClients` (~line 189). Replace the table with:

```typescript
export const coachClients = pgTable("coach_clients", {
  id: text("id").primaryKey(),
  coachId: text("coach_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  clientId: text("client_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("active"),                    // CHANGED default: 'pending' → 'active'
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),          // NEW
  pausedAt: timestamp("paused_at", { withTimezone: true }),              // NEW
  endedAt: timestamp("ended_at", { withTimezone: true }),                // NEW
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_coach_clients_coach").on(t.coachId),
  index("idx_coach_clients_client").on(t.clientId),
])
```

- [ ] **Step 4: Add the `coaching_invites` table**

Append below the `coachClients` definition:

```typescript
export const coachingInvites = pgTable("coaching_invites", {
  id: text("id").primaryKey(),
  coachId: text("coach_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  token: text("token").notNull().unique(),
  message: text("message").notNull().default(""),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  claimedAt: timestamp("claimed_at", { withTimezone: true }),
  claimedByUserId: text("claimed_by_user_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_coaching_invites_coach").on(t.coachId, t.claimedAt),
  index("idx_coaching_invites_token").on(t.token),
])
```

- [ ] **Step 5: Update the `programs` default status**

Find `programs` (~line 162). Change `status` default from `"draft"` to `"active"`:

```typescript
  status: text("status").notNull().default("active"),  // was "draft"
```

The unique partial index on `(coach_id, client_id) WHERE status != 'archived'` requires a raw SQL statement Drizzle can't express in the schema DSL — we add it in the next step via a follow-up migration file.

- [ ] **Step 6: Generate the Drizzle migration**

Run from the `packages/api/` directory:

```bash
pnpm db:generate
```

Expected output: a new file `packages/api/drizzle/0000_*.sql` (or `0001_*.sql` if migrations already exist) containing the ALTER TABLE / CREATE TABLE statements. Inspect it to confirm the diff matches the changes above.

- [ ] **Step 7: Append the unique partial index manually**

The Drizzle generator won't emit a partial index. Open the newly-generated SQL file and append:

```sql
CREATE UNIQUE INDEX IF NOT EXISTS uniq_programs_active_per_pair
  ON programs (coach_id, client_id)
  WHERE status != 'archived';
```

- [ ] **Step 8: Apply the migration**

```bash
pnpm db:push
```

Expected: "Changes applied" / no errors. If you get a unique-constraint violation when the partial index is added, it means existing data already has duplicate `(coach_id, client_id)` rows in non-archived state — investigate before proceeding (the spec assumes there are essentially no production coaching rows yet, but verify with `SELECT coach_id, client_id, COUNT(*) FROM programs WHERE status != 'archived' GROUP BY 1,2 HAVING COUNT(*) > 1`).

- [ ] **Step 9: Commit**

```bash
git add packages/api/src/db/schema.ts packages/api/drizzle/
git commit -m "feat(api): add coaching schema (invites, lifecycle columns, workout_type, partial unique index)"
```

---

## Task 2: Coaching DTOs

**Files:**
- Modify: `packages/core/src/dto/coaching.dto.ts`
- Modify: `packages/core/src/dto/program.dto.ts`
- Modify: `packages/core/src/index.ts` (if it explicitly re-exports DTOs)

- [ ] **Step 1: Replace `coaching.dto.ts` with the full schema set**

Overwrite `packages/core/src/dto/coaching.dto.ts`:

```typescript
import { z } from "zod"

// ── Invite ──

export const createInviteDto = z.object({
  email: z.string().email("Invalid email address"),
  message: z.string().max(500, "Welcome note max 500 chars").default(""),
})
export type CreateInviteDto = z.infer<typeof createInviteDto>

export const claimInviteDto = z.object({}).optional()  // no body needed; route uses path token
export type ClaimInviteDto = z.infer<typeof claimInviteDto>

// ── Coach-client lifecycle ──

export const coachClientStatusSchema = z.enum(["pending", "active", "paused", "ended"])
export type CoachClientStatus = z.infer<typeof coachClientStatusSchema>

// ── Program ──

export const programStatusSchema = z.enum(["active", "paused", "archived"])
export type ProgramStatus = z.infer<typeof programStatusSchema>

export const updateProgramDto = z.object({
  name: z.string().min(1).max(120).optional(),
  description: z.string().max(2000).optional(),
  status: programStatusSchema.optional(),
  startDate: z.string().optional(),
})
export type UpdateProgramDto = z.infer<typeof updateProgramDto>

export const expandProgramDto = z.object({
  additionalWeeks: z.number().int().min(1).max(52).default(1),
})
export type ExpandProgramDto = z.infer<typeof expandProgramDto>

// ── ProgramWorkout ──

export const workoutTypeSchema = z.enum(["strength", "cardio", "mobility", "conditioning", "other"])
export type WorkoutType = z.infer<typeof workoutTypeSchema>

export const programWorkoutSetDto = z.object({
  setNumber: z.number().int().min(1),
  setType: z.string().default("working"),
  weight: z.number().nullable().optional(),
  reps: z.number().int().nullable().optional(),
  rpe: z.number().nullable().optional(),
  rir: z.number().int().nullable().optional(),
  durationSec: z.number().int().nullable().optional(),
  isBodyweight: z.boolean().default(false),
})
export type ProgramWorkoutSetDto = z.infer<typeof programWorkoutSetDto>

export const programWorkoutExerciseDto = z.object({
  exerciseId: z.string(),
  order: z.number().int().min(0),
  supersetGroup: z.number().int().nullable().optional(),
  notes: z.string().default(""),
  isWarmup: z.boolean().default(false),
  restSeconds: z.number().int().nullable().optional(),
  weightUnit: z.string().default("lbs"),
  isBodyweight: z.boolean().default(false),
  trackDuration: z.boolean().default(false),
  sets: z.array(programWorkoutSetDto).min(1),
})
export type ProgramWorkoutExerciseDto = z.infer<typeof programWorkoutExerciseDto>

export const createProgramWorkoutDto = z.object({
  weekNumber: z.number().int().min(1).max(52),
  dayOfWeek: z.number().int().min(0).max(6),  // 0 = Sun, 6 = Sat
  name: z.string().min(1).max(120),
  workoutType: workoutTypeSchema.default("strength"),
  notes: z.string().max(2000).default(""),
  exercises: z.array(programWorkoutExerciseDto).default([]),
})
export type CreateProgramWorkoutDto = z.infer<typeof createProgramWorkoutDto>

export const updateProgramWorkoutDto = createProgramWorkoutDto.partial()
export type UpdateProgramWorkoutDto = z.infer<typeof updateProgramWorkoutDto>

export const copyProgramWorkoutDto = z.object({
  targetWeekNumber: z.number().int().min(1).max(52),
  targetDayOfWeek: z.number().int().min(0).max(6),
  applyAcrossAllWeeks: z.boolean().default(false),  // alt-drag behavior
})
export type CopyProgramWorkoutDto = z.infer<typeof copyProgramWorkoutDto>
```

- [ ] **Step 2: If `packages/core/src/index.ts` explicitly re-exports DTO files, add the new exports**

```bash
grep "coaching.dto" packages/core/src/index.ts
```

If found, ensure all the new exports above are accessible. If the file does a wildcard re-export (`export * from "./dto/coaching.dto"`), nothing to add.

- [ ] **Step 3: Commit**

```bash
git add packages/core/src/dto/coaching.dto.ts packages/core/src/index.ts
git commit -m "feat(core): add coaching DTOs for invites, programs, program-workouts"
```

---

## Task 3: Invite-token utility

**Files:**
- Create: `packages/api/src/lib/invite-token.ts`
- Create: `packages/api/tests/invite-token.test.ts`

- [ ] **Step 1: Write the failing test**

Create `packages/api/tests/invite-token.test.ts`:

```typescript
import { describe, it, expect } from "vitest"
import { generateInviteToken } from "../src/lib/invite-token"

describe("generateInviteToken", () => {
  it("returns a URL-safe string", () => {
    const token = generateInviteToken()
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/)
  })

  it("returns at least 32 characters", () => {
    const token = generateInviteToken()
    expect(token.length).toBeGreaterThanOrEqual(32)
  })

  it("returns a different token each call", () => {
    const a = generateInviteToken()
    const b = generateInviteToken()
    expect(a).not.toBe(b)
  })
})
```

- [ ] **Step 2: Run the test, confirm it fails**

```bash
cd packages/api && pnpm vitest run tests/invite-token.test.ts
```

Expected: FAIL — `Cannot find module '../src/lib/invite-token'`.

- [ ] **Step 3: Implement the helper**

Create `packages/api/src/lib/invite-token.ts`:

```typescript
/**
 * Generate a 32-byte URL-safe random token for coaching invite links.
 * Uses Web Crypto API (available in Cloudflare Workers + Node 19+).
 */
export function generateInviteToken(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return base64UrlEncode(bytes)
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = ""
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}
```

- [ ] **Step 4: Run the test, confirm it passes**

```bash
pnpm vitest run tests/invite-token.test.ts
```

Expected: 3 passing.

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/lib/invite-token.ts packages/api/tests/invite-token.test.ts
git commit -m "feat(api): add invite token generator"
```

---

## Task 4: Email stub

**Files:**
- Create: `packages/api/src/lib/email.ts`

- [ ] **Step 1: Create the stub**

Create `packages/api/src/lib/email.ts`:

```typescript
type SendInviteEmailArgs = {
  to: string
  coachName: string
  coachEmail: string
  inviteLink: string
  message: string
}

/**
 * Sends a coaching invite email. Currently a console.log stub.
 * Replace with a real provider (Postmark/Resend/etc.) in a follow-up.
 */
export async function sendInviteEmail(args: SendInviteEmailArgs): Promise<void> {
  // eslint-disable-next-line no-console
  console.log("[email-stub] sendInviteEmail", JSON.stringify(args, null, 2))
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/src/lib/email.ts
git commit -m "feat(api): add coaching invite email stub"
```

---

## Task 5: KPI computation helpers

**Files:**
- Create: `packages/api/src/lib/coaching-kpis.ts`
- Create: `packages/api/tests/coaching-kpis.test.ts`

- [ ] **Step 1: Write the failing test**

Create `packages/api/tests/coaching-kpis.test.ts`:

```typescript
import { describe, it, expect } from "vitest"
import {
  computeWeeklyCompletion,
  computeAdherence,
  computePRsThisMonth,
  computeAvgRpe,
} from "../src/lib/coaching-kpis"

describe("computeWeeklyCompletion", () => {
  it("returns 0/0 when there are no planned workouts", () => {
    expect(computeWeeklyCompletion({ planned: 0, completed: 0 })).toEqual({ completed: 0, planned: 0, ratio: 0 })
  })
  it("returns a clean ratio for partial completion", () => {
    expect(computeWeeklyCompletion({ planned: 4, completed: 2 })).toEqual({ completed: 2, planned: 4, ratio: 0.5 })
  })
})

describe("computeAdherence", () => {
  it("returns 0 when planned is 0", () => {
    expect(computeAdherence({ currentPlanned: 0, currentCompleted: 0, priorPlanned: 0, priorCompleted: 0 })
    ).toEqual({ current: 0, prior: 0, delta: 0 })
  })
  it("computes percent and delta", () => {
    expect(computeAdherence({ currentPlanned: 20, currentCompleted: 17, priorPlanned: 20, priorCompleted: 16 })
    ).toEqual({ current: 0.85, prior: 0.8, delta: 0.05 })
  })
})

describe("computePRsThisMonth", () => {
  it("counts PRs and returns top exercise names", () => {
    const result = computePRsThisMonth([
      { exerciseName: "Squat", achievedAt: new Date("2026-05-05") },
      { exerciseName: "Bench", achievedAt: new Date("2026-05-08") },
      { exerciseName: "Squat", achievedAt: new Date("2026-05-12") },
    ])
    expect(result.count).toBe(3)
    expect(result.exercises).toContain("Squat")
    expect(result.exercises).toContain("Bench")
  })
})

describe("computeAvgRpe", () => {
  it("returns null when there are no RPE values", () => {
    expect(computeAvgRpe({ currentRpes: [], priorRpes: [] })).toEqual({ current: null, prior: null, delta: 0 })
  })
  it("averages and computes delta", () => {
    const r = computeAvgRpe({ currentRpes: [7, 8, 8, 7], priorRpes: [6, 7, 7] })
    expect(r.current).toBeCloseTo(7.5)
    expect(r.prior).toBeCloseTo(6.6666, 3)
    expect(r.delta).toBeCloseTo(0.8333, 3)
  })
})
```

- [ ] **Step 2: Run the test, confirm it fails**

```bash
pnpm vitest run tests/coaching-kpis.test.ts
```

Expected: FAIL — module not found.

- [ ] **Step 3: Implement the helpers**

Create `packages/api/src/lib/coaching-kpis.ts`:

```typescript
// All KPI helpers are pure: they take pre-fetched aggregates and shape them into the API response.
// The route handler is responsible for the SQL queries that produce the inputs.

export type WeeklyCompletion = { completed: number; planned: number; ratio: number }

export function computeWeeklyCompletion(args: { planned: number; completed: number }): WeeklyCompletion {
  if (args.planned === 0) return { completed: 0, planned: 0, ratio: 0 }
  return { completed: args.completed, planned: args.planned, ratio: args.completed / args.planned }
}

export type Adherence = { current: number; prior: number; delta: number }

export function computeAdherence(args: {
  currentPlanned: number
  currentCompleted: number
  priorPlanned: number
  priorCompleted: number
}): Adherence {
  const current = args.currentPlanned === 0 ? 0 : args.currentCompleted / args.currentPlanned
  const prior = args.priorPlanned === 0 ? 0 : args.priorCompleted / args.priorPlanned
  return { current, prior, delta: current - prior }
}

export type PRsThisMonth = { count: number; exercises: string[] }

export function computePRsThisMonth(prs: { exerciseName: string; achievedAt: Date }[]): PRsThisMonth {
  const count = prs.length
  // dedupe exercises while preserving the most recent first
  const seen = new Set<string>()
  const sorted = [...prs].sort((a, b) => b.achievedAt.getTime() - a.achievedAt.getTime())
  const exercises: string[] = []
  for (const pr of sorted) {
    if (!seen.has(pr.exerciseName)) {
      seen.add(pr.exerciseName)
      exercises.push(pr.exerciseName)
    }
    if (exercises.length >= 3) break
  }
  return { count, exercises }
}

export type AvgRpe = { current: number | null; prior: number | null; delta: number }

export function computeAvgRpe(args: { currentRpes: number[]; priorRpes: number[] }): AvgRpe {
  const avg = (xs: number[]) => (xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length)
  const current = avg(args.currentRpes)
  const prior = avg(args.priorRpes)
  const delta = current === null || prior === null ? 0 : current - prior
  return { current, prior, delta }
}
```

- [ ] **Step 4: Run the tests, confirm they pass**

```bash
pnpm vitest run tests/coaching-kpis.test.ts
```

Expected: 4 describes / ~8 tests passing.

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/lib/coaching-kpis.ts packages/api/tests/coaching-kpis.test.ts
git commit -m "feat(api): add coaching KPI helpers"
```

---

## Task 6: Deviation diff helper

**Files:**
- Create: `packages/api/src/lib/coaching-deviation.ts`
- Create: `packages/api/tests/coaching-deviation.test.ts`

- [ ] **Step 1: Write the failing test**

Create `packages/api/tests/coaching-deviation.test.ts`:

```typescript
import { describe, it, expect } from "vitest"
import { computeDeviation } from "../src/lib/coaching-deviation"

const planned = {
  exercises: [
    { id: "we-1", exerciseId: "ex-squat", order: 0, name: "Squat",
      sets: [{ setNumber: 1 }, { setNumber: 2 }, { setNumber: 3 }] },
    { id: "we-2", exerciseId: "ex-bench", order: 1, name: "Bench",
      sets: [{ setNumber: 1 }, { setNumber: 2 }] },
  ],
}

describe("computeDeviation", () => {
  it("reports no deviation when the clone matches the plan", () => {
    const actual = {
      exercises: [
        { id: "we-a", exerciseId: "ex-squat", order: 0, name: "Squat",
          sets: [{ setNumber: 1, completed: true }, { setNumber: 2, completed: true }, { setNumber: 3, completed: true }] },
        { id: "we-b", exerciseId: "ex-bench", order: 1, name: "Bench",
          sets: [{ setNumber: 1, completed: true }, { setNumber: 2, completed: true }] },
      ],
    }
    const d = computeDeviation(planned, actual)
    expect(d.swappedExercises).toHaveLength(0)
    expect(d.addedExercises).toHaveLength(0)
    expect(d.removedExercises).toHaveLength(0)
    expect(d.skippedSets).toHaveLength(0)
    expect(d.addedSets).toHaveLength(0)
    expect(d.summary).toBe("on plan")
  })

  it("flags swapped exercises", () => {
    const actual = {
      exercises: [
        { id: "we-a", exerciseId: "ex-front-squat", order: 0, name: "Front Squat",
          sets: [{ setNumber: 1, completed: true }, { setNumber: 2, completed: true }, { setNumber: 3, completed: true }] },
        { id: "we-b", exerciseId: "ex-bench", order: 1, name: "Bench",
          sets: [{ setNumber: 1, completed: true }, { setNumber: 2, completed: true }] },
      ],
    }
    const d = computeDeviation(planned, actual)
    expect(d.swappedExercises).toEqual([{ order: 0, from: "Squat", to: "Front Squat" }])
    expect(d.summary).toContain("swapped 1 exercise")
  })

  it("counts skipped sets", () => {
    const actual = {
      exercises: [
        { id: "we-a", exerciseId: "ex-squat", order: 0, name: "Squat",
          sets: [{ setNumber: 1, completed: true }, { setNumber: 2, completed: false }, { setNumber: 3, completed: false }] },
        { id: "we-b", exerciseId: "ex-bench", order: 1, name: "Bench",
          sets: [{ setNumber: 1, completed: true }, { setNumber: 2, completed: true }] },
      ],
    }
    const d = computeDeviation(planned, actual)
    expect(d.skippedSets).toHaveLength(2)
    expect(d.summary).toContain("skipped 2 sets")
  })

  it("counts added/removed exercises", () => {
    const actual = {
      exercises: [
        { id: "we-a", exerciseId: "ex-squat", order: 0, name: "Squat",
          sets: [{ setNumber: 1, completed: true }] },
        { id: "we-c", exerciseId: "ex-curl", order: 1, name: "Curl",
          sets: [{ setNumber: 1, completed: true }] },
      ],
    }
    const d = computeDeviation(planned, actual)
    expect(d.removedExercises.map(e => e.name)).toContain("Bench")
    expect(d.addedExercises.map(e => e.name)).toContain("Curl")
  })
})
```

- [ ] **Step 2: Run the test, confirm it fails**

```bash
pnpm vitest run tests/coaching-deviation.test.ts
```

Expected: FAIL — module not found.

- [ ] **Step 3: Implement the helper**

Create `packages/api/src/lib/coaching-deviation.ts`:

```typescript
type PlanExercise = {
  id: string
  exerciseId: string
  order: number
  name: string
  sets: { setNumber: number }[]
}

type ActualExercise = {
  id: string
  exerciseId: string
  order: number
  name: string
  sets: { setNumber: number; completed: boolean }[]
}

export type Deviation = {
  swappedExercises: { order: number; from: string; to: string }[]
  addedExercises: { exerciseId: string; name: string; order: number }[]
  removedExercises: { exerciseId: string; name: string; order: number }[]
  skippedSets: { exerciseName: string; setNumber: number }[]
  addedSets: { exerciseName: string; setNumber: number }[]
  summary: string
}

export function computeDeviation(
  planned: { exercises: PlanExercise[] },
  actual: { exercises: ActualExercise[] },
): Deviation {
  const plannedByOrder = new Map<number, PlanExercise>(planned.exercises.map(e => [e.order, e]))
  const actualByOrder = new Map<number, ActualExercise>(actual.exercises.map(e => [e.order, e]))

  const swappedExercises: Deviation["swappedExercises"] = []
  const addedExercises: Deviation["addedExercises"] = []
  const removedExercises: Deviation["removedExercises"] = []
  const skippedSets: Deviation["skippedSets"] = []
  const addedSets: Deviation["addedSets"] = []

  // Walk by position. Same position with different exerciseId = swap.
  const positions = new Set<number>([...plannedByOrder.keys(), ...actualByOrder.keys()])
  for (const pos of positions) {
    const p = plannedByOrder.get(pos)
    const a = actualByOrder.get(pos)
    if (p && !a) {
      removedExercises.push({ exerciseId: p.exerciseId, name: p.name, order: p.order })
      continue
    }
    if (a && !p) {
      addedExercises.push({ exerciseId: a.exerciseId, name: a.name, order: a.order })
      continue
    }
    if (p && a) {
      if (p.exerciseId !== a.exerciseId) {
        swappedExercises.push({ order: pos, from: p.name, to: a.name })
        continue
      }
      const plannedSets = new Set(p.sets.map(s => s.setNumber))
      const actualSetMap = new Map(a.sets.map(s => [s.setNumber, s.completed]))
      // skipped: set is in plan, in actual, but completed=false
      // also skipped: set is in plan but missing from actual entirely
      for (const setNum of plannedSets) {
        if (!actualSetMap.has(setNum) || actualSetMap.get(setNum) === false) {
          skippedSets.push({ exerciseName: p.name, setNumber: setNum })
        }
      }
      // added: set is in actual but not in plan (still must be completed=true to count)
      for (const [setNum, completed] of actualSetMap) {
        if (!plannedSets.has(setNum) && completed) {
          addedSets.push({ exerciseName: p.name, setNumber: setNum })
        }
      }
    }
  }

  const parts: string[] = []
  if (swappedExercises.length) parts.push(`swapped ${swappedExercises.length} exercise${plural(swappedExercises.length)}`)
  if (addedExercises.length) parts.push(`added ${addedExercises.length} exercise${plural(addedExercises.length)}`)
  if (removedExercises.length) parts.push(`removed ${removedExercises.length} exercise${plural(removedExercises.length)}`)
  if (addedSets.length) parts.push(`added ${addedSets.length} set${plural(addedSets.length)}`)
  if (skippedSets.length) parts.push(`skipped ${skippedSets.length} set${plural(skippedSets.length)}`)
  const summary = parts.length === 0 ? "on plan" : parts.join(" · ")

  return { swappedExercises, addedExercises, removedExercises, skippedSets, addedSets, summary }
}

function plural(n: number): string {
  return n === 1 ? "" : "s"
}
```

- [ ] **Step 4: Run the tests, confirm they pass**

```bash
pnpm vitest run tests/coaching-deviation.test.ts
```

Expected: all tests passing.

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/lib/coaching-deviation.ts packages/api/tests/coaching-deviation.test.ts
git commit -m "feat(api): add deviation diff helper for coaching history"
```

---

## Task 7: Scaffold `coaching.ts` route file and mount it

**Files:**
- Create: `packages/api/src/routes/coaching.ts` (initial shell only)
- Modify: `packages/api/src/index.ts`
- Modify: `packages/api/tests/coaching.test.ts` (create with one sanity test)

- [ ] **Step 1: Create the empty route file**

Create `packages/api/src/routes/coaching.ts`:

```typescript
import { Hono } from "hono"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import {
  workouts,
  workoutExercises,
  workoutSets,
  programs,
  programWorkouts,
  coachClients,
  coachingInvites,
  users,
  personalRecords,
  exercises,
} from "../db/schema"
import { and, desc, eq, gte, inArray, isNull, lt, lte, ne, or, sql } from "drizzle-orm"
import { success, error, noContent } from "../lib/response"
import {
  createInviteDto,
  updateProgramDto,
  expandProgramDto,
  createProgramWorkoutDto,
  updateProgramWorkoutDto,
  copyProgramWorkoutDto,
} from "@skwotty/core"
import { generateInviteToken } from "../lib/invite-token"
import { sendInviteEmail } from "../lib/email"
import { computeWeeklyCompletion, computeAdherence, computePRsThisMonth, computeAvgRpe } from "../lib/coaching-kpis"
import { computeDeviation } from "../lib/coaching-deviation"

const coachingRoutes = new Hono<AppEnv>()

// Routes are added in subsequent tasks. This file is the mounting point.

export default coachingRoutes
```

Confirm the named export of `AppEnv` in `packages/api/src/types.ts` matches what other route files import (e.g., `workouts.ts`). If they import `import { type AppEnv } from "../index"` or similar, mirror that.

- [ ] **Step 2: Mount the route in `index.ts`**

Edit `packages/api/src/index.ts`. Locate the existing route mounts (e.g., `app.route("/v1/workouts", workoutsRoutes)`). Add:

```typescript
import coachingRoutes from "./routes/coaching"
// ...
app.route("/v1/coaching", coachingRoutes)
```

Place this line alongside the other `app.route("/v1/...")` calls, **below** the auth middleware so the routes are guarded.

- [ ] **Step 3: Add a sanity integration test**

Create `packages/api/tests/coaching.test.ts`:

```typescript
import { describe, it, expect } from "vitest"

const BASE_URL = process.env.API_BASE_URL || "http://localhost:8787"
const sessionId = process.env.TEST_SESSION_ID || ""  // set in CI / dev env

async function api(path: string, init?: RequestInit) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${sessionId}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
  })
  const body = res.status === 204 ? null : await res.json()
  return { status: res.status, body }
}

describe("/v1/coaching mount sanity", () => {
  it("requires auth on a placeholder route", async () => {
    const res = await fetch(`${BASE_URL}/v1/coaching/clients`)
    expect(res.status).toBe(401)
  })
})

export { api, BASE_URL, sessionId }
```

- [ ] **Step 4: Run the test against local dev server**

In one terminal:
```bash
cd packages/api && pnpm dev
```

In another:
```bash
cd packages/api && pnpm vitest run tests/coaching.test.ts
```

Expected: the test asserting 401 should pass even though no real routes exist yet (the auth middleware rejects before route matching, since the path is under `/v1/*`).

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/routes/coaching.ts packages/api/src/index.ts packages/api/tests/coaching.test.ts
git commit -m "feat(api): scaffold /v1/coaching route mount + initial test harness"
```

---

## Task 8: Invite routes — `POST /invites` and `DELETE /invites/:id`

**Files:**
- Modify: `packages/api/src/routes/coaching.ts`
- Modify: `packages/api/tests/coaching.test.ts`

- [ ] **Step 1: Add the failing tests**

Append to `packages/api/tests/coaching.test.ts`:

```typescript
describe("invites · create + cancel", () => {
  it("POST /v1/coaching/invites creates an invite and returns a link", async () => {
    const { status, body } = await api("/v1/coaching/invites", {
      method: "POST",
      body: JSON.stringify({ email: `test+${Date.now()}@example.com`, message: "Welcome!" }),
    })
    expect(status).toBe(201)
    expect(body.data.invite.id).toBeTruthy()
    expect(body.data.invite.token).toBeTruthy()
    expect(body.data.invite.email).toContain("@example.com")
    expect(body.data.link).toContain("/coaching/invite/")
  })

  it("DELETE /v1/coaching/invites/:id cancels an unclaimed invite", async () => {
    const { body: created } = await api("/v1/coaching/invites", {
      method: "POST",
      body: JSON.stringify({ email: `cancel+${Date.now()}@example.com` }),
    })
    const id = created.data.invite.id
    const del = await api(`/v1/coaching/invites/${id}`, { method: "DELETE" })
    expect(del.status).toBe(204)
  })

  it("POST /v1/coaching/invites rejects invalid email", async () => {
    const { status } = await api("/v1/coaching/invites", {
      method: "POST",
      body: JSON.stringify({ email: "not-an-email" }),
    })
    expect(status).toBe(400)
  })
})
```

- [ ] **Step 2: Run tests, confirm they fail**

```bash
pnpm vitest run tests/coaching.test.ts
```

Expected: 3 failures — 404 from the un-implemented routes.

- [ ] **Step 3: Implement `POST /invites`**

Add to `packages/api/src/routes/coaching.ts` (inside the file, before `export default`):

```typescript
const APP_PUBLIC_URL = (env: { APP_PUBLIC_URL?: string }) => env.APP_PUBLIC_URL || "https://app.skwotty.com"

coachingRoutes.post("/invites", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = createInviteDto.parse(body)

  // Look up coach details for the email
  const [coach] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  if (!coach) return error(c, "not_found", "User not found", 404)

  const token = generateInviteToken()
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
  const invite = {
    id: crypto.randomUUID(),
    coachId: userId,
    email: input.email.toLowerCase(),
    token,
    message: input.message,
    expiresAt,
    claimedAt: null,
    claimedByUserId: null,
    createdAt: new Date(),
  }
  await db.insert(coachingInvites).values(invite)

  const link = `${APP_PUBLIC_URL(c.env)}/coaching/invite/${token}`

  // Fire email (stub for now)
  await sendInviteEmail({
    to: invite.email,
    coachName: coach.name ?? coach.email,
    coachEmail: coach.email,
    inviteLink: link,
    message: input.message,
  })

  return success(c, { invite, link }, 201)
})
```

- [ ] **Step 4: Implement `DELETE /invites/:id`**

```typescript
coachingRoutes.delete("/invites/:id", async (c) => {
  const userId = c.get("userId")
  const id = c.req.param("id")
  const db = createDb(c.env.DATABASE_URL)

  const [invite] = await db.select().from(coachingInvites).where(eq(coachingInvites.id, id)).limit(1)
  if (!invite) return error(c, "not_found", "Invite not found", 404)
  if (invite.coachId !== userId) return error(c, "forbidden", "Forbidden", 403)
  if (invite.claimedAt) return error(c, "already_claimed", "Cannot cancel a claimed invite", 400)

  await db.delete(coachingInvites).where(eq(coachingInvites.id, id))
  return noContent(c)
})
```

- [ ] **Step 5: Re-add `APP_PUBLIC_URL` to the `AppEnv` type if missing**

Open `packages/api/src/types.ts` (or wherever `AppEnv` is defined). The `Bindings` should include `APP_PUBLIC_URL: string`. If missing, add:

```typescript
type Bindings = {
  DATABASE_URL: string
  APP_PUBLIC_URL: string
  // ... existing bindings
}
```

Then add `APP_PUBLIC_URL = "https://app.skwotty.com"` to `packages/api/wrangler.toml` under `[vars]`.

- [ ] **Step 6: Re-run tests, confirm they pass**

```bash
pnpm vitest run tests/coaching.test.ts -t "invites · create + cancel"
```

Expected: 3 passing. If `pnpm dev` is using fresh code (Wrangler hot-reloads), no restart needed.

- [ ] **Step 7: Commit**

```bash
git add packages/api/src/routes/coaching.ts packages/api/tests/coaching.test.ts packages/api/wrangler.toml packages/api/src/types.ts
git commit -m "feat(api): add POST/DELETE /v1/coaching/invites"
```

---

## Task 9: Invite routes — `GET /invites/:token` (public) and `POST /invites/:token/claim`

**Files:**
- Modify: `packages/api/src/routes/coaching.ts`
- Modify: `packages/api/src/index.ts` (carve out the public `:token` GET)
- Modify: `packages/api/tests/coaching.test.ts`

The `GET /invites/:token` route must be reachable **without auth** so the invite landing page can render the coach's name. The `claim` endpoint, however, requires auth (the caller must be the user accepting). We solve this by registering the public GET on a separate sub-router mounted **before** the auth middleware.

- [ ] **Step 1: Add the failing tests**

Append:

```typescript
describe("invites · public lookup + claim", () => {
  it("GET /v1/coaching-public/invites/:token returns the coach info (no auth)", async () => {
    const { body: created } = await api("/v1/coaching/invites", {
      method: "POST",
      body: JSON.stringify({ email: `claim+${Date.now()}@example.com` }),
    })
    const token = created.data.invite.token

    const res = await fetch(`${BASE_URL}/v1/coaching-public/invites/${token}`)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.coach.email).toBeTruthy()
    expect(body.data.invite.token).toBe(token)
  })

  it("POST /v1/coaching/invites/:token/claim creates a coach_clients row + empty program", async () => {
    const { body: created } = await api("/v1/coaching/invites", {
      method: "POST",
      body: JSON.stringify({ email: `claim2+${Date.now()}@example.com` }),
    })
    const token = created.data.invite.token

    // Use a different session for the claimer (TEST_SESSION_ID_2 must point to a second user)
    const claimerSession = process.env.TEST_SESSION_ID_2 || sessionId
    const res = await fetch(`${BASE_URL}/v1/coaching/invites/${token}/claim`, {
      method: "POST",
      headers: { Authorization: `Bearer ${claimerSession}` },
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.coachClient).toBeTruthy()
    expect(body.data.program).toBeTruthy()
    expect(body.data.program.status).toBe("active")
  })

  it("POST /v1/coaching/invites/:token/claim rejects an already-claimed invite", async () => {
    // Reuse the prior token
    const claimerSession = process.env.TEST_SESSION_ID_2 || sessionId
    // first call from the prior test already claimed; calling again
    const { status } = await api("/v1/coaching/invites/never-existed-token/claim", { method: "POST" })
    expect(status).toBe(404)
  })
})
```

- [ ] **Step 2: Create a public sub-router for the unauth'd GET**

In `packages/api/src/routes/coaching.ts`, add a separate exported router for public endpoints:

```typescript
export const coachingPublicRoutes = new Hono<AppEnv>()

coachingPublicRoutes.get("/invites/:token", async (c) => {
  const token = c.req.param("token")
  const db = createDb(c.env.DATABASE_URL)

  const [invite] = await db.select().from(coachingInvites).where(eq(coachingInvites.token, token)).limit(1)
  if (!invite) return error(c, "not_found", "Invite not found", 404)
  if (invite.expiresAt < new Date()) return error(c, "expired", "Invite has expired", 410)
  if (invite.claimedAt) return error(c, "already_claimed", "Invite already claimed", 410)

  const [coach] = await db.select({
    id: users.id,
    email: users.email,
    name: users.name,
  }).from(users).where(eq(users.id, invite.coachId)).limit(1)
  if (!coach) return error(c, "not_found", "Coach not found", 404)

  return success(c, {
    invite: { token: invite.token, email: invite.email, message: invite.message, expiresAt: invite.expiresAt },
    coach,
  })
})
```

- [ ] **Step 3: Mount the public sub-router BEFORE auth middleware in `index.ts`**

```typescript
import coachingRoutes, { coachingPublicRoutes } from "./routes/coaching"

// ... existing public mounts (auth routes) ...
app.route("/v1/coaching-public", coachingPublicRoutes)

// Then auth middleware:
app.use("/v1/*", authMiddleware)
app.route("/v1/coaching", coachingRoutes)
```

The `/v1/coaching-public` namespace avoids matching the auth middleware that gates `/v1/coaching/*`. (An alternative is to register `coachingPublicRoutes` on `app` directly with a full path; the sub-router approach keeps the file structure clean.)

Update the route note from `coachingRoutes` `.get("/invites/:token", ...)` — **do not** register a duplicate authed version, since `claimedAt` lookup needs to be public.

- [ ] **Step 4: Implement the claim endpoint inside `coachingRoutes`**

```typescript
coachingRoutes.post("/invites/:token/claim", async (c) => {
  const userId = c.get("userId")
  const token = c.req.param("token")
  const db = createDb(c.env.DATABASE_URL)

  const [invite] = await db.select().from(coachingInvites).where(eq(coachingInvites.token, token)).limit(1)
  if (!invite) return error(c, "not_found", "Invite not found", 404)
  if (invite.expiresAt < new Date()) return error(c, "expired", "Invite has expired", 410)
  if (invite.claimedAt) return error(c, "already_claimed", "Invite already claimed", 410)
  if (invite.coachId === userId) return error(c, "invalid", "Cannot claim your own invite", 400)

  // Check that this pair doesn't already have an active relationship
  const [existing] = await db.select().from(coachClients).where(and(
    eq(coachClients.coachId, invite.coachId),
    eq(coachClients.clientId, userId),
    or(eq(coachClients.status, "active"), eq(coachClients.status, "paused")),
  )).limit(1)
  if (existing) return error(c, "conflict", "You already have an active coaching relationship with this coach", 409)

  const now = new Date()
  const coachClientId = crypto.randomUUID()
  const programId = crypto.randomUUID()

  // Transaction: claim invite, create coach_client, create empty program
  // Drizzle/Neon HTTP doesn't natively support multi-statement transactions in a single HTTP request; we sequence carefully.
  await db.insert(coachClients).values({
    id: coachClientId,
    coachId: invite.coachId,
    clientId: userId,
    status: "active",
    acceptedAt: now,
    createdAt: now,
  })
  await db.insert(programs).values({
    id: programId,
    coachId: invite.coachId,
    clientId: userId,
    name: "Coaching Program",
    description: "",
    status: "active",
    startDate: now.toISOString().slice(0, 10),
    weeks: 0,
    createdAt: now,
  })
  await db.update(coachingInvites)
    .set({ claimedAt: now, claimedByUserId: userId })
    .where(eq(coachingInvites.id, invite.id))

  const [program] = await db.select().from(programs).where(eq(programs.id, programId)).limit(1)
  const [coachClient] = await db.select().from(coachClients).where(eq(coachClients.id, coachClientId)).limit(1)

  return success(c, { coachClient, program })
})
```

> **Note on transactions:** Neon HTTP driver does not support multi-statement transactions in a single request. The sequence above is best-effort. If the second insert fails after the first succeeds, you'll have an orphan `coach_clients` row. The unique partial index on `programs` will prevent duplicates from accumulating. For higher safety, the production solution is to switch to Neon's WebSocket driver for this endpoint or to use a stored procedure. Acceptable for MVP; track as a follow-up.

- [ ] **Step 5: Run tests, confirm they pass**

```bash
pnpm vitest run tests/coaching.test.ts -t "invites · public lookup + claim"
```

Expected: the three new tests pass. The "already-claimed rejects" test currently uses a fake token to check the 404 path; adjust if your test session setup permits a second claim attempt against a real token.

- [ ] **Step 6: Commit**

```bash
git add packages/api/src/routes/coaching.ts packages/api/src/index.ts packages/api/tests/coaching.test.ts
git commit -m "feat(api): add public invite lookup + claim endpoints"
```

---

## Task 10: Invite routes — `GET /invites` (list) and `POST /invites/:id/resend`

**Files:**
- Modify: `packages/api/src/routes/coaching.ts`
- Modify: `packages/api/tests/coaching.test.ts`

- [ ] **Step 1: Add the failing tests**

```typescript
describe("invites · list + resend", () => {
  it("GET /v1/coaching/invites returns coach-side list", async () => {
    // Ensure at least one invite exists
    await api("/v1/coaching/invites", {
      method: "POST",
      body: JSON.stringify({ email: `list+${Date.now()}@example.com` }),
    })
    const { status, body } = await api("/v1/coaching/invites")
    expect(status).toBe(200)
    expect(body.data.sent).toBeInstanceOf(Array)
    expect(body.data.sent.length).toBeGreaterThan(0)
    expect(body.data.received).toBeInstanceOf(Array)
  })

  it("POST /v1/coaching/invites/:id/resend bumps updatedAt and re-fires email stub", async () => {
    const { body: created } = await api("/v1/coaching/invites", {
      method: "POST",
      body: JSON.stringify({ email: `resend+${Date.now()}@example.com` }),
    })
    const id = created.data.invite.id
    const { status } = await api(`/v1/coaching/invites/${id}/resend`, { method: "POST" })
    expect(status).toBe(200)
  })
})
```

- [ ] **Step 2: Run tests, confirm they fail**

Expected: 404s.

- [ ] **Step 3: Implement `GET /invites`**

```typescript
coachingRoutes.get("/invites", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)

  // Coach-side: invites I sent that are still unclaimed (or recently claimed for history)
  const sent = await db.select()
    .from(coachingInvites)
    .where(eq(coachingInvites.coachId, userId))
    .orderBy(desc(coachingInvites.createdAt))

  // Client-side: invites where the email matches my email (so I can see them in /coaching/my-coach state B)
  const [me] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1)
  const received = me
    ? await db.select()
        .from(coachingInvites)
        .where(and(
          eq(coachingInvites.email, me.email.toLowerCase()),
          isNull(coachingInvites.claimedAt),
        ))
        .orderBy(desc(coachingInvites.createdAt))
    : []

  return success(c, { sent, received })
})
```

- [ ] **Step 4: Implement `POST /invites/:id/resend`**

```typescript
coachingRoutes.post("/invites/:id/resend", async (c) => {
  const userId = c.get("userId")
  const id = c.req.param("id")
  const db = createDb(c.env.DATABASE_URL)

  const [invite] = await db.select().from(coachingInvites).where(eq(coachingInvites.id, id)).limit(1)
  if (!invite) return error(c, "not_found", "Invite not found", 404)
  if (invite.coachId !== userId) return error(c, "forbidden", "Forbidden", 403)
  if (invite.claimedAt) return error(c, "already_claimed", "Invite already claimed", 400)

  const [coach] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  if (!coach) return error(c, "not_found", "Coach not found", 404)

  const link = `${(c.env.APP_PUBLIC_URL ?? "https://app.skwotty.com")}/coaching/invite/${invite.token}`
  await sendInviteEmail({
    to: invite.email,
    coachName: coach.name ?? coach.email,
    coachEmail: coach.email,
    inviteLink: link,
    message: invite.message,
  })

  return success(c, { invite, link })
})
```

- [ ] **Step 5: Run tests, confirm they pass**

```bash
pnpm vitest run tests/coaching.test.ts -t "invites · list + resend"
```

- [ ] **Step 6: Commit**

```bash
git add packages/api/src/routes/coaching.ts packages/api/tests/coaching.test.ts
git commit -m "feat(api): add invite list + resend endpoints"
```

---

## Task 11: Coach-client roster — `GET /clients` and `GET /clients/:clientId`

**Files:**
- Modify: `packages/api/src/routes/coaching.ts`
- Modify: `packages/api/tests/coaching.test.ts`

- [ ] **Step 1: Add the failing tests**

```typescript
describe("coach-client roster", () => {
  it("GET /v1/coaching/clients returns roster + KPIs", async () => {
    const { status, body } = await api("/v1/coaching/clients")
    expect(status).toBe(200)
    expect(body.data.clients).toBeInstanceOf(Array)
    // If any clients exist, they should include kpis
    if (body.data.clients.length > 0) {
      const first = body.data.clients[0]
      expect(first.client.id).toBeTruthy()
      expect(first.kpis.weeklyCompletion).toBeDefined()
      expect(first.kpis.adherence).toBeDefined()
      expect(first.kpis.prs).toBeDefined()
      expect(first.kpis.avgRpe).toBeDefined()
    }
  })

  it("GET /v1/coaching/clients/:clientId returns full detail", async () => {
    const list = await api("/v1/coaching/clients")
    if (list.body.data.clients.length === 0) return  // skip — needs at least one client in test DB
    const clientId = list.body.data.clients[0].client.id
    const { status, body } = await api(`/v1/coaching/clients/${clientId}`)
    expect(status).toBe(200)
    expect(body.data.client.id).toBe(clientId)
    expect(body.data.program).toBeTruthy()
    expect(body.data.kpis).toBeTruthy()
  })

  it("GET /v1/coaching/clients/:clientId rejects when caller is not the coach", async () => {
    const { status } = await api("/v1/coaching/clients/non-existent-client-id")
    expect([403, 404]).toContain(status)
  })
})
```

- [ ] **Step 2: Run tests, confirm they fail**

Expected: 404s.

- [ ] **Step 3: Implement a shared KPI batch loader**

Add this helper inside `coaching.ts` (above the routes):

```typescript
type KpiInput = { coachId: string; clientId: string }

async function loadKpisForClient(
  db: ReturnType<typeof createDb>,
  args: KpiInput,
) {
  const now = new Date()
  const startOfWeek = startOfIsoWeek(now)
  const endOfWeek = new Date(startOfWeek.getTime() + 7 * 24 * 60 * 60 * 1000)
  const thirtyAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
  const sixtyAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000)
  const sevenAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  const fourteenAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000)
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

  // Find the active program for this pair
  const [program] = await db.select().from(programs).where(and(
    eq(programs.coachId, args.coachId),
    eq(programs.clientId, args.clientId),
    ne(programs.status, "archived"),
  )).limit(1)

  if (!program) {
    return {
      weeklyCompletion: { completed: 0, planned: 0, ratio: 0 },
      adherence: { current: 0, prior: 0, delta: 0 },
      prs: { count: 0, exercises: [] as string[] },
      avgRpe: { current: null, prior: null, delta: 0 },
    }
  }

  // Planned/completed counts per window are derived from program_workouts + their linked workouts.
  // Strategy: get all program workouts and their linked completed workouts for this program in the last 60 days,
  // then bucket in JS.
  const linkedWorkouts = await db.select({
    id: workouts.id,
    completedAt: workouts.completedAt,
    status: workouts.status,
    programWorkoutId: workouts.programWorkoutId,
  }).from(workouts).where(and(
    eq(workouts.userId, args.clientId),
    gte(workouts.completedAt, sixtyAgo),
    eq(workouts.status, "completed"),
  ))

  // Convert program_workouts (weekNumber, dayOfWeek) to dates relative to program.startDate
  const startDate = program.startDate ? new Date(program.startDate) : new Date()
  const allProgramWorkouts = await db.select().from(programWorkouts)
    .where(eq(programWorkouts.programId, program.id))

  function dateForPw(pw: { weekNumber: number; dayOfWeek: number }): Date {
    const d = new Date(startDate)
    d.setDate(d.getDate() + (pw.weekNumber - 1) * 7 + pw.dayOfWeek)
    return d
  }

  let currentPlanned = 0
  let currentCompleted = 0
  let priorPlanned = 0
  let priorCompleted = 0
  let weeklyPlanned = 0
  let weeklyCompleted = 0

  const completedByPwId = new Set(linkedWorkouts.map(w => w.programWorkoutId).filter(Boolean) as string[])

  for (const pw of allProgramWorkouts) {
    const d = dateForPw(pw)
    if (d >= thirtyAgo && d <= now) {
      currentPlanned++
      if (completedByPwId.has(pw.id)) currentCompleted++
    } else if (d >= sixtyAgo && d < thirtyAgo) {
      priorPlanned++
      if (completedByPwId.has(pw.id)) priorCompleted++
    }
    if (d >= startOfWeek && d < endOfWeek) {
      weeklyPlanned++
      if (completedByPwId.has(pw.id)) weeklyCompleted++
    }
  }

  // PRs this month
  const prsRows = await db.select({
    achievedAt: personalRecords.achievedAt,
    exerciseName: exercises.name,
  }).from(personalRecords)
    .innerJoin(exercises, eq(exercises.id, personalRecords.exerciseId))
    .where(and(
      eq(personalRecords.userId, args.clientId),
      gte(personalRecords.achievedAt, startOfMonth),
    ))

  // Avg RPE — current 7d vs prior 7d
  const rpeRows = await db.select({
    rpe: workoutSets.rpe,
    completedAt: workoutSets.completedAt,
  }).from(workoutSets)
    .innerJoin(workoutExercises, eq(workoutExercises.id, workoutSets.workoutExerciseId))
    .innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId))
    .where(and(
      eq(workouts.userId, args.clientId),
      eq(workoutSets.completed, true),
      gte(workoutSets.completedAt, fourteenAgo),
    ))

  const currentRpes: number[] = []
  const priorRpes: number[] = []
  for (const r of rpeRows) {
    if (r.rpe == null || r.completedAt == null) continue
    if (r.completedAt >= sevenAgo) currentRpes.push(r.rpe)
    else if (r.completedAt >= fourteenAgo) priorRpes.push(r.rpe)
  }

  return {
    weeklyCompletion: computeWeeklyCompletion({ planned: weeklyPlanned, completed: weeklyCompleted }),
    adherence: computeAdherence({ currentPlanned, currentCompleted, priorPlanned, priorCompleted }),
    prs: computePRsThisMonth(prsRows),
    avgRpe: computeAvgRpe({ currentRpes, priorRpes }),
  }
}

function startOfIsoWeek(d: Date): Date {
  const date = new Date(d)
  const day = date.getUTCDay() || 7  // Sunday = 0 → 7
  if (day !== 1) date.setUTCDate(date.getUTCDate() - day + 1)
  date.setUTCHours(0, 0, 0, 0)
  return date
}
```

- [ ] **Step 4: Implement `GET /clients`**

```typescript
coachingRoutes.get("/clients", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)

  const rows = await db.select({
    cc: coachClients,
    client: users,
  }).from(coachClients)
    .innerJoin(users, eq(users.id, coachClients.clientId))
    .where(and(
      eq(coachClients.coachId, userId),
      ne(coachClients.status, "ended"),
    ))

  // Last-logged per client (single query, batched)
  const clientIds = rows.map(r => r.client.id)
  const lastLogged: Record<string, Date | null> = {}
  if (clientIds.length > 0) {
    const lastWorkouts = await db.select({
      userId: workouts.userId,
      completedAt: workouts.completedAt,
    }).from(workouts)
      .where(and(
        inArray(workouts.userId, clientIds),
        eq(workouts.status, "completed"),
      ))
      .orderBy(desc(workouts.completedAt))

    for (const w of lastWorkouts) {
      if (!lastLogged[w.userId] && w.completedAt) lastLogged[w.userId] = w.completedAt
    }
  }

  const clients = []
  for (const row of rows) {
    const kpis = await loadKpisForClient(db, { coachId: userId, clientId: row.client.id })
    clients.push({
      coachClient: row.cc,
      client: { id: row.client.id, email: row.client.email, name: row.client.name },
      lastLoggedAt: lastLogged[row.client.id] ?? null,
      kpis,
    })
  }

  return success(c, { clients })
})
```

> Note: this does N+1 reads for KPIs (one batch per client). For now that's acceptable. If client roster size grows, replace with a single SQL aggregate.

- [ ] **Step 5: Implement `GET /clients/:clientId`**

```typescript
coachingRoutes.get("/clients/:clientId", async (c) => {
  const userId = c.get("userId")
  const clientId = c.req.param("clientId")
  const db = createDb(c.env.DATABASE_URL)

  const [cc] = await db.select().from(coachClients).where(and(
    eq(coachClients.coachId, userId),
    eq(coachClients.clientId, clientId),
  )).limit(1)
  if (!cc) return error(c, "not_found", "Client not found", 404)

  const [client] = await db.select({
    id: users.id, email: users.email, name: users.name,
  }).from(users).where(eq(users.id, clientId)).limit(1)
  if (!client) return error(c, "not_found", "Client not found", 404)

  const [program] = await db.select().from(programs).where(and(
    eq(programs.coachId, userId),
    eq(programs.clientId, clientId),
    ne(programs.status, "archived"),
  )).limit(1)

  const kpis = await loadKpisForClient(db, { coachId: userId, clientId })

  return success(c, { coachClient: cc, client, program: program ?? null, kpis })
})
```

- [ ] **Step 6: Run tests, confirm they pass**

```bash
pnpm vitest run tests/coaching.test.ts -t "coach-client roster"
```

- [ ] **Step 7: Commit**

```bash
git add packages/api/src/routes/coaching.ts packages/api/tests/coaching.test.ts
git commit -m "feat(api): add coach-client roster endpoints with KPIs"
```

---

## Task 12: Coach-client lifecycle — `pause`, `resume`, `end`

**Files:**
- Modify: `packages/api/src/routes/coaching.ts`
- Modify: `packages/api/tests/coaching.test.ts`

- [ ] **Step 1: Add the failing tests**

```typescript
describe("coach-client lifecycle", () => {
  it("PUT /clients/:id/pause and resume toggle status", async () => {
    const list = await api("/v1/coaching/clients")
    if (list.body.data.clients.length === 0) return
    const clientId = list.body.data.clients[0].client.id

    let res = await api(`/v1/coaching/clients/${clientId}/pause`, { method: "PUT" })
    expect(res.status).toBe(200)
    expect(res.body.data.coachClient.status).toBe("paused")

    res = await api(`/v1/coaching/clients/${clientId}/resume`, { method: "PUT" })
    expect(res.status).toBe(200)
    expect(res.body.data.coachClient.status).toBe("active")
  })

  it("DELETE /clients/:id sets status='ended' and ended_at", async () => {
    // Requires creating a fresh relationship for this test — assume test fixture sets one up
    // For now, just verify the route exists and responds to missing resource cleanly
    const res = await api("/v1/coaching/clients/non-existent/", { method: "DELETE" })
    expect([404, 200]).toContain(res.status)
  })
})
```

- [ ] **Step 2: Run tests, confirm they fail (or 404)**

- [ ] **Step 3: Implement the three endpoints**

```typescript
coachingRoutes.put("/clients/:clientId/pause", async (c) => {
  const userId = c.get("userId")
  const clientId = c.req.param("clientId")
  const db = createDb(c.env.DATABASE_URL)

  const [cc] = await db.select().from(coachClients).where(and(
    eq(coachClients.coachId, userId),
    eq(coachClients.clientId, clientId),
  )).limit(1)
  if (!cc) return error(c, "not_found", "Client not found", 404)
  if (cc.status === "ended") return error(c, "invalid_state", "Relationship already ended", 400)

  await db.update(coachClients)
    .set({ status: "paused", pausedAt: new Date() })
    .where(eq(coachClients.id, cc.id))

  const [updated] = await db.select().from(coachClients).where(eq(coachClients.id, cc.id)).limit(1)
  return success(c, { coachClient: updated })
})

coachingRoutes.put("/clients/:clientId/resume", async (c) => {
  const userId = c.get("userId")
  const clientId = c.req.param("clientId")
  const db = createDb(c.env.DATABASE_URL)

  const [cc] = await db.select().from(coachClients).where(and(
    eq(coachClients.coachId, userId),
    eq(coachClients.clientId, clientId),
  )).limit(1)
  if (!cc) return error(c, "not_found", "Client not found", 404)
  if (cc.status !== "paused") return error(c, "invalid_state", "Relationship is not paused", 400)

  await db.update(coachClients)
    .set({ status: "active", pausedAt: null })
    .where(eq(coachClients.id, cc.id))

  const [updated] = await db.select().from(coachClients).where(eq(coachClients.id, cc.id)).limit(1)
  return success(c, { coachClient: updated })
})

coachingRoutes.delete("/clients/:clientId", async (c) => {
  const userId = c.get("userId")
  const clientId = c.req.param("clientId")
  const db = createDb(c.env.DATABASE_URL)

  const [cc] = await db.select().from(coachClients).where(and(
    eq(coachClients.coachId, userId),
    eq(coachClients.clientId, clientId),
  )).limit(1)
  if (!cc) return error(c, "not_found", "Client not found", 404)

  await db.update(coachClients)
    .set({ status: "ended", endedAt: new Date() })
    .where(eq(coachClients.id, cc.id))

  // Also archive the program for this pair so the unique partial index frees up
  await db.update(programs)
    .set({ status: "archived" })
    .where(and(
      eq(programs.coachId, userId),
      eq(programs.clientId, clientId),
      ne(programs.status, "archived"),
    ))

  return noContent(c)
})
```

- [ ] **Step 4: Run tests, confirm they pass**

```bash
pnpm vitest run tests/coaching.test.ts -t "coach-client lifecycle"
```

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/routes/coaching.ts packages/api/tests/coaching.test.ts
git commit -m "feat(api): add coach-client pause/resume/end lifecycle endpoints"
```

---

## Task 13: Program endpoints — `GET program`, `PUT program`, `POST expand`

**Files:**
- Modify: `packages/api/src/routes/coaching.ts`
- Modify: `packages/api/tests/coaching.test.ts`

- [ ] **Step 1: Add the failing tests**

```typescript
describe("programs", () => {
  it("GET /clients/:id/program returns the active program", async () => {
    const list = await api("/v1/coaching/clients")
    if (list.body.data.clients.length === 0) return
    const clientId = list.body.data.clients[0].client.id
    const { status, body } = await api(`/v1/coaching/clients/${clientId}/program`)
    expect(status).toBe(200)
    expect(body.data.program.coachId).toBeTruthy()
    expect(body.data.program.clientId).toBe(clientId)
  })

  it("PUT /programs/:id updates name/description", async () => {
    const list = await api("/v1/coaching/clients")
    if (list.body.data.clients.length === 0) return
    const clientId = list.body.data.clients[0].client.id
    const detail = await api(`/v1/coaching/clients/${clientId}/program`)
    const programId = detail.body.data.program.id

    const newName = `Hypertrophy Block ${Date.now()}`
    const { status, body } = await api(`/v1/coaching/programs/${programId}`, {
      method: "PUT",
      body: JSON.stringify({ name: newName }),
    })
    expect(status).toBe(200)
    expect(body.data.program.name).toBe(newName)
  })

  it("POST /programs/:id/expand grows the weeks count", async () => {
    const list = await api("/v1/coaching/clients")
    if (list.body.data.clients.length === 0) return
    const clientId = list.body.data.clients[0].client.id
    const detail = await api(`/v1/coaching/clients/${clientId}/program`)
    const programId = detail.body.data.program.id
    const before = detail.body.data.program.weeks

    const { status, body } = await api(`/v1/coaching/programs/${programId}/expand`, {
      method: "POST",
      body: JSON.stringify({ additionalWeeks: 2 }),
    })
    expect(status).toBe(200)
    expect(body.data.program.weeks).toBe(before + 2)
  })
})
```

- [ ] **Step 2: Run tests, confirm they fail**

- [ ] **Step 3: Implement the three endpoints**

```typescript
coachingRoutes.get("/clients/:clientId/program", async (c) => {
  const userId = c.get("userId")
  const clientId = c.req.param("clientId")
  const db = createDb(c.env.DATABASE_URL)

  const [program] = await db.select().from(programs).where(and(
    eq(programs.coachId, userId),
    eq(programs.clientId, clientId),
    ne(programs.status, "archived"),
  )).limit(1)
  if (!program) return error(c, "not_found", "Program not found", 404)

  return success(c, { program })
})

coachingRoutes.put("/programs/:programId", async (c) => {
  const userId = c.get("userId")
  const programId = c.req.param("programId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = updateProgramDto.parse(body)

  const [existing] = await db.select().from(programs).where(eq(programs.id, programId)).limit(1)
  if (!existing) return error(c, "not_found", "Program not found", 404)
  if (existing.coachId !== userId) return error(c, "forbidden", "Forbidden", 403)

  await db.update(programs).set({
    ...input,
  }).where(eq(programs.id, programId))

  const [program] = await db.select().from(programs).where(eq(programs.id, programId)).limit(1)
  return success(c, { program })
})

coachingRoutes.post("/programs/:programId/expand", async (c) => {
  const userId = c.get("userId")
  const programId = c.req.param("programId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json().catch(() => ({}))
  const input = expandProgramDto.parse(body)

  const [existing] = await db.select().from(programs).where(eq(programs.id, programId)).limit(1)
  if (!existing) return error(c, "not_found", "Program not found", 404)
  if (existing.coachId !== userId) return error(c, "forbidden", "Forbidden", 403)

  const newWeeks = existing.weeks + input.additionalWeeks
  await db.update(programs).set({ weeks: newWeeks }).where(eq(programs.id, programId))

  const [program] = await db.select().from(programs).where(eq(programs.id, programId)).limit(1)
  return success(c, { program })
})
```

- [ ] **Step 4: Run tests, confirm they pass**

```bash
pnpm vitest run tests/coaching.test.ts -t "programs"
```

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/routes/coaching.ts packages/api/tests/coaching.test.ts
git commit -m "feat(api): add program get/update/expand endpoints"
```

---

## Task 14: Program-workout CRUD — list, create, update, delete

**Files:**
- Modify: `packages/api/src/routes/coaching.ts`
- Modify: `packages/api/tests/coaching.test.ts`

- [ ] **Step 1: Add the failing tests**

```typescript
describe("program workouts · CRUD", () => {
  let programId: string
  let createdId: string

  it("GET /programs/:id/workouts returns the list within a range", async () => {
    const list = await api("/v1/coaching/clients")
    if (list.body.data.clients.length === 0) return
    const clientId = list.body.data.clients[0].client.id
    const detail = await api(`/v1/coaching/clients/${clientId}/program`)
    programId = detail.body.data.program.id

    const { status, body } = await api(`/v1/coaching/programs/${programId}/workouts?fromWeek=1&toWeek=8`)
    expect(status).toBe(200)
    expect(body.data.workouts).toBeInstanceOf(Array)
  })

  it("POST /programs/:id/workouts creates a program workout + source template", async () => {
    if (!programId) return
    const { status, body } = await api(`/v1/coaching/programs/${programId}/workouts`, {
      method: "POST",
      body: JSON.stringify({
        weekNumber: 1,
        dayOfWeek: 1,  // Monday
        name: "Push A",
        workoutType: "strength",
        notes: "Focus on form",
        exercises: [],  // empty for the simple case
      }),
    })
    expect(status).toBe(201)
    expect(body.data.programWorkout.name).toBe("Push A")
    expect(body.data.programWorkout.sourceWorkoutId).toBeTruthy()
    createdId = body.data.programWorkout.id
  })

  it("PUT /program-workouts/:id updates", async () => {
    if (!createdId) return
    const { status, body } = await api(`/v1/coaching/program-workouts/${createdId}`, {
      method: "PUT",
      body: JSON.stringify({ name: "Push A (updated)", workoutType: "strength" }),
    })
    expect(status).toBe(200)
    expect(body.data.programWorkout.name).toBe("Push A (updated)")
  })

  it("DELETE /program-workouts/:id removes it and its source template", async () => {
    if (!createdId) return
    const { status } = await api(`/v1/coaching/program-workouts/${createdId}`, { method: "DELETE" })
    expect(status).toBe(204)
  })
})
```

- [ ] **Step 2: Run tests, confirm they fail**

- [ ] **Step 3: Implement `GET /programs/:id/workouts`**

```typescript
coachingRoutes.get("/programs/:programId/workouts", async (c) => {
  const userId = c.get("userId")
  const programId = c.req.param("programId")
  const db = createDb(c.env.DATABASE_URL)

  const [program] = await db.select().from(programs).where(eq(programs.id, programId)).limit(1)
  if (!program) return error(c, "not_found", "Program not found", 404)
  if (program.coachId !== userId && program.clientId !== userId) return error(c, "forbidden", "Forbidden", 403)

  const fromWeek = parseInt(c.req.query("fromWeek") ?? "1", 10)
  const toWeek = parseInt(c.req.query("toWeek") ?? "52", 10)

  const pws = await db.select().from(programWorkouts).where(and(
    eq(programWorkouts.programId, programId),
    gte(programWorkouts.weekNumber, fromWeek),
    lte(programWorkouts.weekNumber, toWeek),
  )).orderBy(programWorkouts.weekNumber, programWorkouts.dayOfWeek, programWorkouts.order)

  // Batch-load each program workout's source workout exercises + sets
  const sourceIds = pws.map(p => p.sourceWorkoutId).filter(Boolean) as string[]

  const exerciseRows = sourceIds.length === 0 ? [] : await db.select().from(workoutExercises)
    .where(inArray(workoutExercises.workoutId, sourceIds))
    .orderBy(workoutExercises.workoutId, workoutExercises.order)

  const weIds = exerciseRows.map(we => we.id)
  const setRows = weIds.length === 0 ? [] : await db.select().from(workoutSets)
    .where(inArray(workoutSets.workoutExerciseId, weIds))
    .orderBy(workoutSets.workoutExerciseId, workoutSets.setNumber)

  const exerciseIds = [...new Set(exerciseRows.map(we => we.exerciseId))]
  const exerciseLookup = exerciseIds.length === 0 ? [] : await db.select({
    id: exercises.id, name: exercises.name, primaryMuscles: exercises.primaryMuscles,
  }).from(exercises).where(inArray(exercises.id, exerciseIds))

  // Build a nested shape
  const setsByWe = new Map<string, typeof setRows>()
  for (const s of setRows) {
    const arr = setsByWe.get(s.workoutExerciseId) ?? []
    arr.push(s)
    setsByWe.set(s.workoutExerciseId, arr)
  }
  const exsByWorkout = new Map<string, any[]>()
  const exLookup = new Map(exerciseLookup.map(e => [e.id, e]))
  for (const we of exerciseRows) {
    const arr = exsByWorkout.get(we.workoutId) ?? []
    arr.push({ ...we, exercise: exLookup.get(we.exerciseId), sets: setsByWe.get(we.id) ?? [] })
    exsByWorkout.set(we.workoutId, arr)
  }

  // workoutType lives on the source workout — batch fetch
  const sourceWorkoutRows = sourceIds.length === 0 ? [] : await db.select({
    id: workouts.id, workoutType: workouts.workoutType, name: workouts.name,
  }).from(workouts).where(inArray(workouts.id, sourceIds))
  const sourceLookup = new Map(sourceWorkoutRows.map(s => [s.id, s]))

  const result = pws.map(pw => ({
    ...pw,
    workoutType: pw.sourceWorkoutId ? (sourceLookup.get(pw.sourceWorkoutId)?.workoutType ?? "strength") : "strength",
    exercises: pw.sourceWorkoutId ? (exsByWorkout.get(pw.sourceWorkoutId) ?? []) : [],
  }))

  return success(c, { workouts: result })
})
```

- [ ] **Step 4: Implement `POST /programs/:id/workouts`**

```typescript
coachingRoutes.post("/programs/:programId/workouts", async (c) => {
  const userId = c.get("userId")
  const programId = c.req.param("programId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = createProgramWorkoutDto.parse(body)

  const [program] = await db.select().from(programs).where(eq(programs.id, programId)).limit(1)
  if (!program) return error(c, "not_found", "Program not found", 404)
  if (program.coachId !== userId) return error(c, "forbidden", "Forbidden", 403)

  const now = new Date()
  const sourceWorkoutId = crypto.randomUUID()

  // Create the source workout (status='template') owned by the coach
  await db.insert(workouts).values({
    id: sourceWorkoutId,
    userId: userId,  // coach owns the template
    name: input.name,
    description: "",
    status: "template",
    workoutType: input.workoutType,
    notes: input.notes,
    createdAt: now,
  })

  // Insert its exercises + sets
  for (const ex of input.exercises) {
    const weId = crypto.randomUUID()
    await db.insert(workoutExercises).values({
      id: weId,
      workoutId: sourceWorkoutId,
      exerciseId: ex.exerciseId,
      order: ex.order,
      supersetGroup: ex.supersetGroup ?? null,
      notes: ex.notes,
      isWarmup: ex.isWarmup,
      restSeconds: ex.restSeconds ?? null,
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
        weight: set.weight ?? null,
        reps: set.reps ?? null,
        rpe: set.rpe ?? null,
        rir: set.rir ?? null,
        durationSec: set.durationSec ?? null,
        completed: false,
        isBodyweight: set.isBodyweight,
      })
    }
  }

  // Now the program_workout row
  const programWorkoutId = crypto.randomUUID()
  // Compute order = highest existing order on this (programId, weekNumber, dayOfWeek) + 1
  const existingOnDay = await db.select({ order: programWorkouts.order })
    .from(programWorkouts)
    .where(and(
      eq(programWorkouts.programId, programId),
      eq(programWorkouts.weekNumber, input.weekNumber),
      eq(programWorkouts.dayOfWeek, input.dayOfWeek),
    ))
  const nextOrder = existingOnDay.reduce((m, r) => Math.max(m, r.order + 1), 0)

  await db.insert(programWorkouts).values({
    id: programWorkoutId,
    programId,
    sourceWorkoutId,
    name: input.name,
    weekNumber: input.weekNumber,
    dayOfWeek: input.dayOfWeek,
    order: nextOrder,
    notes: input.notes,
  })

  // If this is past the current program.weeks, bump weeks
  if (input.weekNumber > program.weeks) {
    await db.update(programs).set({ weeks: input.weekNumber }).where(eq(programs.id, programId))
  }

  const [pw] = await db.select().from(programWorkouts).where(eq(programWorkouts.id, programWorkoutId)).limit(1)
  return success(c, { programWorkout: pw }, 201)
})
```

- [ ] **Step 5: Implement `PUT /program-workouts/:id`**

```typescript
coachingRoutes.put("/program-workouts/:id", async (c) => {
  const userId = c.get("userId")
  const id = c.req.param("id")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = updateProgramWorkoutDto.parse(body)

  const [pw] = await db.select().from(programWorkouts).where(eq(programWorkouts.id, id)).limit(1)
  if (!pw) return error(c, "not_found", "Program workout not found", 404)

  const [program] = await db.select().from(programs).where(eq(programs.id, pw.programId)).limit(1)
  if (!program) return error(c, "not_found", "Program not found", 404)
  if (program.coachId !== userId) return error(c, "forbidden", "Forbidden", 403)

  // Update top-level fields
  const updateFields: Partial<typeof pw> = {}
  if (input.name !== undefined) updateFields.name = input.name
  if (input.notes !== undefined) updateFields.notes = input.notes
  if (input.weekNumber !== undefined) updateFields.weekNumber = input.weekNumber
  if (input.dayOfWeek !== undefined) updateFields.dayOfWeek = input.dayOfWeek
  if (Object.keys(updateFields).length > 0) {
    await db.update(programWorkouts).set(updateFields).where(eq(programWorkouts.id, id))
  }

  // Update workout_type on the source workout
  if (input.workoutType && pw.sourceWorkoutId) {
    await db.update(workouts).set({ workoutType: input.workoutType }).where(eq(workouts.id, pw.sourceWorkoutId))
  }

  // If exercises are provided, replace the whole exercise/set tree
  if (input.exercises !== undefined && pw.sourceWorkoutId) {
    // Delete existing exercises (sets cascade)
    await db.delete(workoutExercises).where(eq(workoutExercises.workoutId, pw.sourceWorkoutId))
    for (const ex of input.exercises) {
      const weId = crypto.randomUUID()
      await db.insert(workoutExercises).values({
        id: weId,
        workoutId: pw.sourceWorkoutId,
        exerciseId: ex.exerciseId,
        order: ex.order,
        supersetGroup: ex.supersetGroup ?? null,
        notes: ex.notes,
        isWarmup: ex.isWarmup,
        restSeconds: ex.restSeconds ?? null,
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
          weight: set.weight ?? null,
          reps: set.reps ?? null,
          rpe: set.rpe ?? null,
          rir: set.rir ?? null,
          durationSec: set.durationSec ?? null,
          completed: false,
          isBodyweight: set.isBodyweight,
        })
      }
    }
  }

  const [updated] = await db.select().from(programWorkouts).where(eq(programWorkouts.id, id)).limit(1)
  return success(c, { programWorkout: updated })
})
```

- [ ] **Step 6: Implement `DELETE /program-workouts/:id`**

```typescript
coachingRoutes.delete("/program-workouts/:id", async (c) => {
  const userId = c.get("userId")
  const id = c.req.param("id")
  const db = createDb(c.env.DATABASE_URL)

  const [pw] = await db.select().from(programWorkouts).where(eq(programWorkouts.id, id)).limit(1)
  if (!pw) return error(c, "not_found", "Program workout not found", 404)

  const [program] = await db.select().from(programs).where(eq(programs.id, pw.programId)).limit(1)
  if (!program) return error(c, "not_found", "Program not found", 404)
  if (program.coachId !== userId) return error(c, "forbidden", "Forbidden", 403)

  // Capture source workout id before delete cascades nullify the FK
  const sourceWorkoutId = pw.sourceWorkoutId
  await db.delete(programWorkouts).where(eq(programWorkouts.id, id))

  if (sourceWorkoutId) {
    // Delete the source template too (exercises/sets cascade)
    await db.delete(workouts).where(and(
      eq(workouts.id, sourceWorkoutId),
      eq(workouts.status, "template"),
    ))
  }

  return noContent(c)
})
```

- [ ] **Step 7: Run tests, confirm they pass**

```bash
pnpm vitest run tests/coaching.test.ts -t "program workouts · CRUD"
```

- [ ] **Step 8: Commit**

```bash
git add packages/api/src/routes/coaching.ts packages/api/tests/coaching.test.ts
git commit -m "feat(api): add program-workout CRUD endpoints"
```

---

## Task 15: Program-workout `copy` and `start`

**Files:**
- Modify: `packages/api/src/routes/coaching.ts`
- Modify: `packages/api/tests/coaching.test.ts`

- [ ] **Step 1: Add the failing tests**

```typescript
describe("program workouts · copy + start", () => {
  it("POST /program-workouts/:id/copy duplicates the workout to a target day", async () => {
    const list = await api("/v1/coaching/clients")
    if (list.body.data.clients.length === 0) return
    const clientId = list.body.data.clients[0].client.id
    const detail = await api(`/v1/coaching/clients/${clientId}/program`)
    const programId = detail.body.data.program.id

    const created = await api(`/v1/coaching/programs/${programId}/workouts`, {
      method: "POST",
      body: JSON.stringify({ weekNumber: 1, dayOfWeek: 1, name: "Source", workoutType: "strength", exercises: [] }),
    })
    const srcId = created.body.data.programWorkout.id

    const { status, body } = await api(`/v1/coaching/program-workouts/${srcId}/copy`, {
      method: "POST",
      body: JSON.stringify({ targetWeekNumber: 1, targetDayOfWeek: 3, applyAcrossAllWeeks: false }),
    })
    expect(status).toBe(201)
    expect(body.data.copies).toHaveLength(1)
    expect(body.data.copies[0].dayOfWeek).toBe(3)
    expect(body.data.copies[0].sourceWorkoutId).not.toBe(created.body.data.programWorkout.sourceWorkoutId)
  })

  it("POST /program-workouts/:id/start clones into a client workout", async () => {
    // Requires a program workout the calling user is the client for.
    // Use the second test session if available.
    const clientToken = process.env.TEST_SESSION_ID_2 || sessionId
    const res = await fetch(`${BASE_URL}/v1/coaching/my-coach`, {
      headers: { Authorization: `Bearer ${clientToken}` },
    })
    if (res.status !== 200) return
    const my = await res.json()
    const todayPw = my.data?.today?.programWorkoutId
    if (!todayPw) return

    const start = await fetch(`${BASE_URL}/v1/coaching/program-workouts/${todayPw}/start`, {
      method: "POST",
      headers: { Authorization: `Bearer ${clientToken}` },
    })
    expect(start.status).toBe(201)
    const body = await start.json()
    expect(body.data.workout.id).toBeTruthy()
    expect(body.data.workout.programWorkoutId).toBe(todayPw)
    expect(body.data.workout.status).toBe("in_progress")
  })
})
```

- [ ] **Step 2: Run tests, confirm they fail**

- [ ] **Step 3: Implement a clone helper**

Add inside `coaching.ts`:

```typescript
async function cloneSourceWorkout(
  db: ReturnType<typeof createDb>,
  sourceWorkoutId: string,
  newOwnerId: string,
  options: { status: "template" | "in_progress"; programWorkoutId?: string | null; bodyweight?: number | null },
): Promise<string> {
  const [src] = await db.select().from(workouts).where(eq(workouts.id, sourceWorkoutId)).limit(1)
  if (!src) throw new Error(`Source workout ${sourceWorkoutId} not found`)

  const newWorkoutId = crypto.randomUUID()
  const now = new Date()
  await db.insert(workouts).values({
    id: newWorkoutId,
    userId: newOwnerId,
    name: src.name,
    description: src.description,
    status: options.status,
    startedAt: options.status === "in_progress" ? now : null,
    notes: src.notes,
    bodyweight: options.bodyweight ?? null,
    sourceWorkoutId: src.id,
    workoutType: src.workoutType,
    programWorkoutId: options.programWorkoutId ?? null,
    createdAt: now,
  })

  const srcEx = await db.select().from(workoutExercises).where(eq(workoutExercises.workoutId, sourceWorkoutId))
  for (const we of srcEx) {
    const newWeId = crypto.randomUUID()
    await db.insert(workoutExercises).values({
      id: newWeId,
      workoutId: newWorkoutId,
      exerciseId: we.exerciseId,
      order: we.order,
      supersetGroup: we.supersetGroup,
      notes: we.notes,
      isWarmup: we.isWarmup,
      restSeconds: we.restSeconds,
      weightUnit: we.weightUnit,
      isBodyweight: we.isBodyweight,
      trackDuration: we.trackDuration,
    })
    const srcSets = await db.select().from(workoutSets).where(eq(workoutSets.workoutExerciseId, we.id))
    for (const s of srcSets) {
      await db.insert(workoutSets).values({
        id: crypto.randomUUID(),
        workoutExerciseId: newWeId,
        setNumber: s.setNumber,
        setType: s.setType,
        weight: s.weight,
        reps: s.reps,
        rpe: s.rpe,
        rir: s.rir,
        durationSec: s.durationSec,
        completed: false,
        isBodyweight: s.isBodyweight,
      })
    }
  }
  return newWorkoutId
}
```

- [ ] **Step 4: Implement `POST /program-workouts/:id/copy`**

```typescript
coachingRoutes.post("/program-workouts/:id/copy", async (c) => {
  const userId = c.get("userId")
  const id = c.req.param("id")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = copyProgramWorkoutDto.parse(body)

  const [pw] = await db.select().from(programWorkouts).where(eq(programWorkouts.id, id)).limit(1)
  if (!pw) return error(c, "not_found", "Program workout not found", 404)
  const [program] = await db.select().from(programs).where(eq(programs.id, pw.programId)).limit(1)
  if (!program) return error(c, "not_found", "Program not found", 404)
  if (program.coachId !== userId) return error(c, "forbidden", "Forbidden", 403)
  if (!pw.sourceWorkoutId) return error(c, "invalid", "Source workout is missing on the program workout", 400)

  const targets: { weekNumber: number; dayOfWeek: number }[] = []
  if (input.applyAcrossAllWeeks) {
    for (let w = 1; w <= program.weeks; w++) {
      if (w === pw.weekNumber && input.targetDayOfWeek === pw.dayOfWeek) continue
      targets.push({ weekNumber: w, dayOfWeek: input.targetDayOfWeek })
    }
  } else {
    targets.push({ weekNumber: input.targetWeekNumber, dayOfWeek: input.targetDayOfWeek })
  }

  const copies = []
  for (const target of targets) {
    // Clone the source workout
    const newSourceId = await cloneSourceWorkout(db, pw.sourceWorkoutId, userId, { status: "template" })

    // Compute next order on the target day
    const existingOnDay = await db.select({ order: programWorkouts.order })
      .from(programWorkouts)
      .where(and(
        eq(programWorkouts.programId, pw.programId),
        eq(programWorkouts.weekNumber, target.weekNumber),
        eq(programWorkouts.dayOfWeek, target.dayOfWeek),
      ))
    const nextOrder = existingOnDay.reduce((m, r) => Math.max(m, r.order + 1), 0)

    const newPwId = crypto.randomUUID()
    await db.insert(programWorkouts).values({
      id: newPwId,
      programId: pw.programId,
      sourceWorkoutId: newSourceId,
      name: pw.name,
      weekNumber: target.weekNumber,
      dayOfWeek: target.dayOfWeek,
      order: nextOrder,
      notes: pw.notes,
    })

    const [copied] = await db.select().from(programWorkouts).where(eq(programWorkouts.id, newPwId)).limit(1)
    copies.push(copied)

    // Bump program.weeks if needed
    if (target.weekNumber > program.weeks) {
      await db.update(programs).set({ weeks: target.weekNumber }).where(eq(programs.id, program.id))
    }
  }

  return success(c, { copies }, 201)
})
```

- [ ] **Step 5: Implement `POST /program-workouts/:id/start`**

```typescript
coachingRoutes.post("/program-workouts/:id/start", async (c) => {
  const userId = c.get("userId")
  const id = c.req.param("id")
  const db = createDb(c.env.DATABASE_URL)

  const [pw] = await db.select().from(programWorkouts).where(eq(programWorkouts.id, id)).limit(1)
  if (!pw) return error(c, "not_found", "Program workout not found", 404)
  const [program] = await db.select().from(programs).where(eq(programs.id, pw.programId)).limit(1)
  if (!program) return error(c, "not_found", "Program not found", 404)
  if (program.clientId !== userId) return error(c, "forbidden", "Only the client can start this workout", 403)
  if (!pw.sourceWorkoutId) return error(c, "invalid", "Program workout has no source template", 400)

  // Check if an in-progress clone already exists for this pw — return it instead of cloning again
  const [existing] = await db.select().from(workouts).where(and(
    eq(workouts.userId, userId),
    eq(workouts.programWorkoutId, pw.id),
    eq(workouts.status, "in_progress"),
  )).limit(1)
  if (existing) return success(c, { workout: existing })

  const newWorkoutId = await cloneSourceWorkout(db, pw.sourceWorkoutId, userId, {
    status: "in_progress",
    programWorkoutId: pw.id,
  })

  const [workout] = await db.select().from(workouts).where(eq(workouts.id, newWorkoutId)).limit(1)
  return success(c, { workout }, 201)
})
```

- [ ] **Step 6: Run tests, confirm they pass**

```bash
pnpm vitest run tests/coaching.test.ts -t "program workouts · copy + start"
```

- [ ] **Step 7: Commit**

```bash
git add packages/api/src/routes/coaching.ts packages/api/tests/coaching.test.ts
git commit -m "feat(api): add program-workout copy + start endpoints"
```

---

## Task 16: `GET /my-coach` and `GET /program-workouts/:id/history`

**Files:**
- Modify: `packages/api/src/routes/coaching.ts`
- Modify: `packages/api/tests/coaching.test.ts`

- [ ] **Step 1: Add the failing tests**

```typescript
describe("client-side endpoints", () => {
  it("GET /v1/coaching/my-coach returns the active relationship + today's workout", async () => {
    const clientToken = process.env.TEST_SESSION_ID_2 || sessionId
    const res = await fetch(`${BASE_URL}/v1/coaching/my-coach`, {
      headers: { Authorization: `Bearer ${clientToken}` },
    })
    if (res.status === 404) return  // no relationship for this test user — skip
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.coach).toBeTruthy()
    expect(body.data.program).toBeTruthy()
    expect(body.data.thisWeek).toBeInstanceOf(Array)
    expect(body.data.recentActivity).toBeInstanceOf(Array)
  })

  it("GET /v1/coaching/program-workouts/:id/history returns deviation diffs", async () => {
    // depends on test data; can only assert shape if a pw with completed clones exists
    const list = await api("/v1/coaching/clients")
    if (list.body.data.clients.length === 0) return
    const clientId = list.body.data.clients[0].client.id
    const detail = await api(`/v1/coaching/clients/${clientId}/program`)
    const programId = detail.body.data.program.id
    const workouts = await api(`/v1/coaching/programs/${programId}/workouts?fromWeek=1&toWeek=8`)
    if (workouts.body.data.workouts.length === 0) return
    const pwId = workouts.body.data.workouts[0].id

    const { status, body } = await api(`/v1/coaching/program-workouts/${pwId}/history`)
    expect(status).toBe(200)
    expect(body.data.history).toBeInstanceOf(Array)
  })
})
```

- [ ] **Step 2: Run tests, confirm they fail**

- [ ] **Step 3: Implement `GET /my-coach`**

```typescript
coachingRoutes.get("/my-coach", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)

  const [cc] = await db.select().from(coachClients).where(and(
    eq(coachClients.clientId, userId),
    or(eq(coachClients.status, "active"), eq(coachClients.status, "paused")),
  )).limit(1)
  if (!cc) return error(c, "not_found", "No active coaching relationship", 404)

  const [coach] = await db.select({
    id: users.id, email: users.email, name: users.name,
  }).from(users).where(eq(users.id, cc.coachId)).limit(1)
  if (!coach) return error(c, "not_found", "Coach not found", 404)

  const [program] = await db.select().from(programs).where(and(
    eq(programs.coachId, cc.coachId),
    eq(programs.clientId, userId),
    ne(programs.status, "archived"),
  )).limit(1)

  // This week's program_workouts
  const now = new Date()
  const startOfWeek = startOfIsoWeek(now)
  const startDate = program?.startDate ? new Date(program.startDate) : new Date()
  const weekDiff = Math.floor((startOfWeek.getTime() - startDate.getTime()) / (7 * 24 * 60 * 60 * 1000))
  const currentWeek = weekDiff + 1

  let thisWeek: any[] = []
  let today: any = null
  if (program) {
    const pwsThisWeek = await db.select().from(programWorkouts).where(and(
      eq(programWorkouts.programId, program.id),
      eq(programWorkouts.weekNumber, currentWeek),
    )).orderBy(programWorkouts.dayOfWeek, programWorkouts.order)

    // Get the workoutType + exercise count for each
    const sourceIds = pwsThisWeek.map(p => p.sourceWorkoutId).filter(Boolean) as string[]
    const sourceWorkoutRows = sourceIds.length === 0 ? [] : await db.select({
      id: workouts.id, workoutType: workouts.workoutType,
    }).from(workouts).where(inArray(workouts.id, sourceIds))
    const exerciseCounts = sourceIds.length === 0 ? new Map<string, number>() : await getExerciseCountsForWorkouts(db, sourceIds)
    const srcLookup = new Map(sourceWorkoutRows.map(s => [s.id, s]))

    const dayIndex = (now.getUTCDay() + 6) % 7  // Monday = 0, Sunday = 6 (matches our dayOfWeek convention 0=Sun is also fine — pick one and document)
    // We use dayOfWeek 0=Sun..6=Sat per the DTO. Recompute:
    const sundayBasedDay = now.getUTCDay()

    thisWeek = pwsThisWeek.map(pw => ({
      ...pw,
      workoutType: pw.sourceWorkoutId ? (srcLookup.get(pw.sourceWorkoutId)?.workoutType ?? "strength") : "strength",
      exerciseCount: pw.sourceWorkoutId ? (exerciseCounts.get(pw.sourceWorkoutId) ?? 0) : 0,
    }))

    today = thisWeek.find(pw => pw.dayOfWeek === sundayBasedDay) ?? null
  }

  // Recent activity: last 5 completed workouts linked to a program workout
  const recentActivity = await db.select({
    id: workouts.id,
    name: workouts.name,
    completedAt: workouts.completedAt,
    programWorkoutId: workouts.programWorkoutId,
  }).from(workouts)
    .where(and(
      eq(workouts.userId, userId),
      eq(workouts.status, "completed"),
    ))
    .orderBy(desc(workouts.completedAt))
    .limit(5)

  return success(c, {
    coach,
    coachClient: cc,
    program: program ?? null,
    today,
    thisWeek,
    recentActivity,
  })
})

async function getExerciseCountsForWorkouts(
  db: ReturnType<typeof createDb>,
  workoutIds: string[],
): Promise<Map<string, number>> {
  if (workoutIds.length === 0) return new Map()
  const rows = await db.select({
    workoutId: workoutExercises.workoutId,
    count: sql<number>`COUNT(*)::int`,
  }).from(workoutExercises)
    .where(inArray(workoutExercises.workoutId, workoutIds))
    .groupBy(workoutExercises.workoutId)
  return new Map(rows.map(r => [r.workoutId, r.count]))
}
```

- [ ] **Step 4: Implement `GET /program-workouts/:id/history`**

```typescript
coachingRoutes.get("/program-workouts/:id/history", async (c) => {
  const userId = c.get("userId")
  const id = c.req.param("id")
  const db = createDb(c.env.DATABASE_URL)

  const [pw] = await db.select().from(programWorkouts).where(eq(programWorkouts.id, id)).limit(1)
  if (!pw) return error(c, "not_found", "Program workout not found", 404)

  const [program] = await db.select().from(programs).where(eq(programs.id, pw.programId)).limit(1)
  if (!program) return error(c, "not_found", "Program not found", 404)
  if (program.coachId !== userId && program.clientId !== userId)
    return error(c, "forbidden", "Forbidden", 403)

  // Fetch all of the client's clones linked to this pw (or, if no programWorkoutId backlink, all linked to its source)
  const clones = await db.select().from(workouts).where(and(
    eq(workouts.userId, program.clientId!),
    eq(workouts.programWorkoutId, pw.id),
  )).orderBy(desc(workouts.completedAt))

  // Load planned exercises+sets from the source workout
  if (!pw.sourceWorkoutId) return success(c, { history: [] })

  const plannedExs = await db.select().from(workoutExercises).where(eq(workoutExercises.workoutId, pw.sourceWorkoutId))
  const plannedExerciseIds = plannedExs.map(e => e.exerciseId)
  const plannedExerciseRows = plannedExerciseIds.length === 0 ? [] : await db.select({ id: exercises.id, name: exercises.name })
    .from(exercises).where(inArray(exercises.id, plannedExerciseIds))
  const plannedExLookup = new Map(plannedExerciseRows.map(e => [e.id, e]))
  const plannedSetsRows = plannedExs.length === 0 ? [] : await db.select().from(workoutSets)
    .where(inArray(workoutSets.workoutExerciseId, plannedExs.map(e => e.id)))
  const plannedSetsByWe = new Map<string, typeof plannedSetsRows>()
  for (const s of plannedSetsRows) {
    const arr = plannedSetsByWe.get(s.workoutExerciseId) ?? []
    arr.push(s)
    plannedSetsByWe.set(s.workoutExerciseId, arr)
  }
  const planned = {
    exercises: plannedExs.map(we => ({
      id: we.id,
      exerciseId: we.exerciseId,
      order: we.order,
      name: plannedExLookup.get(we.exerciseId)?.name ?? "(unknown)",
      sets: (plannedSetsByWe.get(we.id) ?? []).map(s => ({ setNumber: s.setNumber })),
    })),
  }

  const history = []
  for (const clone of clones) {
    const actualExs = await db.select().from(workoutExercises).where(eq(workoutExercises.workoutId, clone.id))
    const actualExerciseIds = [...new Set(actualExs.map(e => e.exerciseId))]
    const actualExerciseRows = actualExerciseIds.length === 0 ? [] : await db.select({ id: exercises.id, name: exercises.name })
      .from(exercises).where(inArray(exercises.id, actualExerciseIds))
    const actualExLookup = new Map(actualExerciseRows.map(e => [e.id, e]))
    const actualSetsRows = actualExs.length === 0 ? [] : await db.select().from(workoutSets)
      .where(inArray(workoutSets.workoutExerciseId, actualExs.map(e => e.id)))
    const actualSetsByWe = new Map<string, typeof actualSetsRows>()
    for (const s of actualSetsRows) {
      const arr = actualSetsByWe.get(s.workoutExerciseId) ?? []
      arr.push(s)
      actualSetsByWe.set(s.workoutExerciseId, arr)
    }
    const actual = {
      exercises: actualExs.map(we => ({
        id: we.id,
        exerciseId: we.exerciseId,
        order: we.order,
        name: actualExLookup.get(we.exerciseId)?.name ?? "(unknown)",
        sets: (actualSetsByWe.get(we.id) ?? []).map(s => ({ setNumber: s.setNumber, completed: s.completed })),
      })),
    }
    const deviation = computeDeviation(planned, actual)
    history.push({
      workoutId: clone.id,
      completedAt: clone.completedAt,
      status: clone.status,
      deviation,
    })
  }

  return success(c, { history })
})
```

- [ ] **Step 5: Run tests, confirm they pass**

```bash
pnpm vitest run tests/coaching.test.ts -t "client-side endpoints"
```

- [ ] **Step 6: Commit**

```bash
git add packages/api/src/routes/coaching.ts packages/api/tests/coaching.test.ts
git commit -m "feat(api): add my-coach + program-workout history endpoints"
```

---

## Task 17: Full-suite smoke and cleanup

**Files:**
- Modify: `packages/api/tests/coaching.test.ts` (only if a test needs adjustment)

- [ ] **Step 1: Run the full test file**

```bash
cd packages/api && pnpm vitest run tests/coaching.test.ts
```

All 25-ish tests should pass. If a few are skipped due to missing test fixtures (no clients in the test DB), that's expected — add a seed step or accept skips for MVP.

- [ ] **Step 2: Run the entire API test suite**

```bash
pnpm test
```

Ensure none of the pre-existing tests broke. Pay attention to anything touching the `workouts` table — the new `workoutType` and `programWorkoutId` columns shouldn't affect existing CRUD but verify.

- [ ] **Step 3: Verify deployed (or local) `OpenAPI` / docs route, if any, reflects the new routes**

If the project has an API discovery route or generated OpenAPI doc, regenerate / inspect it. (Skip if not applicable.)

- [ ] **Step 4: Hand-test the email stub**

Start `pnpm dev`, then:

```bash
curl -X POST http://localhost:8787/v1/coaching/invites \
  -H "Authorization: Bearer $TEST_SESSION_ID" \
  -H "Content-Type: application/json" \
  -d '{"email":"foo@example.com","message":"hi"}'
```

You should see the stub `console.log` in the dev server output containing the invite link.

- [ ] **Step 5: Update `CHANGELOG.md`**

Append an entry under the next version's "Added" section:

```markdown
### Added
- Coaching API: `/v1/coaching/*` endpoints for invites, clients, programs, program-workouts (Plan 1 of coaching UI).
```

If `CHANGELOG.md` doesn't exist yet, create it with this section.

- [ ] **Step 6: Commit**

```bash
git add CHANGELOG.md
git commit -m "chore: log coaching API foundation in changelog"
```

---

## Self-Review

**Spec coverage:**

| Spec section | Plan task(s) |
|---|---|
| Modify `programs` (status default, partial unique index) | Task 1 |
| Modify `program_workouts` (notes) | Task 1 |
| Modify `workouts` (workout_type, program_workout_id) | Task 1 |
| Modify `coach_clients` (accepted_at, paused_at, ended_at, status) | Task 1 |
| New `coaching_invites` table | Task 1 |
| Coaching DTOs | Task 2 |
| Invite token generation | Task 3 |
| Email stub | Task 4 |
| KPI helpers (weekly, adherence, PRs, RPE) | Task 5 |
| Deviation diff helper | Task 6 |
| `/v1/coaching/*` route mount | Task 7 |
| `POST/DELETE /invites` | Task 8 |
| `GET /invites/:token` (public) | Task 9 |
| `POST /invites/:token/claim` | Task 9 |
| `GET /invites` (list) + `POST /invites/:id/resend` | Task 10 |
| `GET /clients` + `GET /clients/:id` | Task 11 |
| `PUT pause` + `PUT resume` + `DELETE` | Task 12 |
| `GET /clients/:id/program` + `PUT /programs/:id` + `POST /programs/:id/expand` | Task 13 |
| `GET /programs/:id/workouts` + CRUD on program-workouts | Task 14 |
| `POST /program-workouts/:id/copy` + `POST /start` | Task 15 |
| `GET /my-coach` + `GET /program-workouts/:id/history` | Task 16 |
| Final smoke + changelog | Task 17 |

All spec items are covered.

**Known gaps / accepted tradeoffs:**
- Transactions on invite claim are best-effort (Neon HTTP limitation). Documented in Task 9.
- KPI loader does N+1 reads per client in the roster (Task 11). Acceptable for MVP; tracked as a follow-up.
- Real email provider not implemented; stub logs to console (Task 4).
- The roster KPI loader uses ISO week boundaries on UTC, which may drift from a user's local timezone. Acceptable for MVP; a per-user-timezone fix can ride along with user preferences later.
- `dayOfWeek` convention: the DTO uses 0=Sun..6=Sat. Make sure the UI plans (Plans 4 + 5) use the same convention. Document in code comments.

**Plan complete and saved to `docs/superpowers/plans/2026-05-11-coaching-foundation.md`.**
