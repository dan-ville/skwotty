# Coaching — Client Detail Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Plan 3 from the coaching spec: a coach can click into a client from the roster, see their KPI strip, manage coach notes (private), pause/resume/end the relationship, and review the client's logged workouts with deviation summaries.

**Architecture:** Adds one schema column (`coach_clients.notes`) + two API endpoints (`PUT /clients/:clientId/notes`, `GET /clients/:clientId/history`), then builds the web detail page at `/coaching/clients/$clientId` with five tabs (Program/Progress/History/Notes/Settings). Notes uses debounced autosave; tab routing is URL-search-param-driven so deep-links work. Program and Progress tabs land as placeholders — Plan 4 wires the program builder, Plan 4 polish/phase-4 of the spec covers analytics.

**Tech Stack:** Drizzle/Postgres on Hono+Cloudflare Workers (API); Vite + React 19 + TanStack Router + TanStack Query + Tailwind (web). Existing `Tabs` primitive at `components/ui/tabs.tsx`.

**Branch:** Continue on `feat/coaching-foundation` (Plan 1 + Plan 2 already landed there; PR #1 open).

**Repo facts confirmed by inspection:**
- `coach_clients` schema has no `notes` column today (`packages/api/src/db/schema.ts:193-205`).
- `Tabs/TabsList/TabsTrigger/TabsContent` primitive exists (`packages/web/src/components/ui/tabs.tsx`) — controlled component, value + onValueChange.
- TanStack Router uses flat-dotted child routes within `_app/coaching/` (e.g. `programs.$id.tsx`). Adding a sibling detail route requires renaming `clients.tsx` → `clients.index.tsx` so `clients` becomes a layout with an Outlet (TanStack Router treats a base file as a layout once children exist).
- Deviation diff helper already exists: `packages/api/src/lib/coaching-deviation.ts` (`computeDeviation`).
- `useToast` is `toast(message: string, type?: "success" | "error" | "info")`.

---

## File Structure

**API (`packages/api`):**
- Modify: `src/db/schema.ts` — add `notes` to `coachClients`
- Create: `drizzle/0001_*.sql` (Drizzle-generated migration)
- Modify: `src/routes/coaching.ts` — extend `GET /clients/:clientId`, add `PUT /clients/:clientId/notes`, add `GET /clients/:clientId/history`
- Modify: `packages/core/src/dto/coaching.dto.ts` — add `updateClientNotesDto`
- Modify: `tests/coaching.test.ts` — integration test stubs (auto-skip without `TEST_SESSION_ID`)

**Web (`packages/web`):**
- Modify: `src/lib/api/types.ts` — add `notes` to `CoachClientRow`, add `ClientHistoryItem` + `ClientHistoryResponse` + `DeviationSummary` types
- Modify: `src/lib/services.ts` — add `updateClientNotes`, `getClientHistory`
- Modify: `src/lib/api/hooks/use-coaching-clients.ts` — add notes mutation; add `useClientHistory` hook
- Modify: `src/lib/api/keys.ts` — add `clientHistory(id)` key
- Create: `src/lib/coaching/deviation-summary.ts` + tests (pure helper)
- Create: `src/components/coaching/client-detail-header.tsx`
- Create: `src/components/coaching/client-kpi-strip.tsx`
- Create: `src/components/coaching/tabs/notes-tab.tsx`
- Create: `src/components/coaching/tabs/settings-tab.tsx`
- Create: `src/components/coaching/tabs/history-tab.tsx`
- Create: `src/components/coaching/tabs/program-tab.tsx` (placeholder)
- Create: `src/components/coaching/tabs/progress-tab.tsx` (placeholder)
- Create: `src/components/coaching/client-detail-tabs.tsx`
- Rename: `src/routes/_app/coaching/clients.tsx` → `clients.index.tsx`
- Create: `src/routes/_app/coaching/clients.$clientId.tsx`
- Modify: `src/components/coaching/client-card.tsx` — link target → `/coaching/clients/$clientId`
- Modify: `CHANGELOG.md`

---

## Task 1: Add `notes` column to `coach_clients` schema + generate migration

**Files:**
- Modify: `packages/api/src/db/schema.ts:193-205`
- Generates: `packages/api/drizzle/0001_*.sql`

- [ ] **Step 1: Add the column to the schema**

In `packages/api/src/db/schema.ts`, find the `coachClients` definition and add a `notes` field after `endedAt`:

```typescript
export const coachClients = pgTable("coach_clients", {
  id: text("id").primaryKey(),
  coachId: text("coach_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  clientId: text("client_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("active"),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  pausedAt: timestamp("paused_at", { withTimezone: true }),
  endedAt: timestamp("ended_at", { withTimezone: true }),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_coach_clients_coach").on(t.coachId),
  index("idx_coach_clients_client").on(t.clientId),
])
```

- [ ] **Step 2: Generate the migration**

```bash
cd packages/api && pnpm db:generate
```

Expected output: a new `drizzle/0001_<adjective>_<noun>.sql` file containing `ALTER TABLE "coach_clients" ADD COLUMN "notes" text DEFAULT '' NOT NULL;`. Inspect the file — should be one ALTER, no destructive changes.

- [ ] **Step 3: Commit**

```bash
git add packages/api/src/db/schema.ts packages/api/drizzle/
git commit -m "feat(api): add notes column to coach_clients"
```

---

## Task 2: Apply migration to the live Neon DB

This is a side-effect on shared infrastructure but it's additive-only (`ADD COLUMN ... DEFAULT '' NOT NULL`) and safe to run anytime.

- [ ] **Step 1: Run the migration**

```bash
cd packages/api && pnpm db:push
```

(Or if push prompts interactively, fall back to: `psql $DATABASE_URL -f drizzle/0001_*.sql`.)

Expected: "Changes applied" or no-op if already there. Verify with:

```bash
psql $DATABASE_URL -c "\d coach_clients" | grep notes
```

Expected: a row showing `notes | text` with default `''`.

- [ ] **Step 2: No commit — migration files were committed in Task 1.**

---

## Task 3: Add `updateClientNotesDto` + extend client-detail endpoint + new notes endpoint

**Files:**
- Modify: `packages/core/src/dto/coaching.dto.ts` — append the DTO
- Modify: `packages/api/src/routes/coaching.ts` — `GET /clients/:clientId` returns notes; add `PUT /clients/:clientId/notes`

- [ ] **Step 1: Add the DTO**

At the bottom of `packages/core/src/dto/coaching.dto.ts`:

```typescript
export const updateClientNotesDto = z.object({
  notes: z.string().max(5000, "Notes max 5000 chars"),
})
export type UpdateClientNotesDto = z.infer<typeof updateClientNotesDto>
```

- [ ] **Step 2: Re-export from core index**

Confirm `packages/core/src/index.ts` re-exports everything from `dto/coaching.dto.ts`. If it doesn't already, add `export * from "./dto/coaching.dto"` or equivalent (it almost certainly already does — verify by `grep "updateProgramDto\|expandProgramDto" packages/core/src/index.ts`; if present, `updateClientNotesDto` will tag along).

- [ ] **Step 3: Extend `GET /clients/:clientId` to return notes**

In `packages/api/src/routes/coaching.ts`, find the `coachingRoutes.get("/clients/:clientId", ...)` handler (around line 576). The `coachClient` row already includes `notes` once the column exists, but the response shape needs no change — the Drizzle row carries it through. **Verify** by reading the handler: confirm it returns `cc` (the whole row) inside the `coachClient` key. If it does, no edit needed.

- [ ] **Step 4: Add `PUT /clients/:clientId/notes` handler**

In `packages/api/src/routes/coaching.ts`, add the import (top of file, in the existing block from `@skwotty/core`):

```typescript
import {
  createInviteDto,
  updateProgramDto,
  expandProgramDto,
  createProgramWorkoutDto,
  updateProgramWorkoutDto,
  copyProgramWorkoutDto,
  updateClientNotesDto,
} from "@skwotty/core"
```

Then add this handler near the other `coachingRoutes.put("/clients/:clientId/...", ...)` lifecycle handlers (e.g. after `resume`, before `delete`):

```typescript
coachingRoutes.put("/clients/:clientId/notes", async (c) => {
  const userId = c.get("userId")
  const clientId = c.req.param("clientId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = updateClientNotesDto.parse(body)

  const [cc] = await db.select().from(coachClients).where(and(
    eq(coachClients.coachId, userId),
    eq(coachClients.clientId, clientId),
  )).limit(1)
  if (!cc) return error(c, "not_found", "Client not found", 404)

  await db.update(coachClients).set({ notes: input.notes }).where(eq(coachClients.id, cc.id))
  const [updated] = await db.select().from(coachClients).where(eq(coachClients.id, cc.id)).limit(1)
  return success(c, { coachClient: updated })
})
```

- [ ] **Step 5: Typecheck**

```bash
cd packages/api && pnpm exec tsc --noEmit
```
Expected: clean.

- [ ] **Step 6: Commit**

```bash
git add packages/core/src/dto/coaching.dto.ts packages/api/src/routes/coaching.ts
git commit -m "feat(api): add PUT /coaching/clients/:clientId/notes endpoint"
```

---

## Task 4: Add `GET /clients/:clientId/history` endpoint

**Files:**
- Modify: `packages/api/src/routes/coaching.ts`

- [ ] **Step 1: Add the handler**

Add after the existing `coachingRoutes.get("/clients/:clientId", ...)` handler (before the `// ── Program ──` divider):

```typescript
coachingRoutes.get("/clients/:clientId/history", async (c) => {
  const userId = c.get("userId")
  const clientId = c.req.param("clientId")
  const db = createDb(c.env.DATABASE_URL)

  const [cc] = await db.select().from(coachClients).where(and(
    eq(coachClients.coachId, userId),
    eq(coachClients.clientId, clientId),
  )).limit(1)
  if (!cc) return error(c, "not_found", "Client not found", 404)

  // Fetch the client's completed workouts that link back to a program workout
  const clones = await db.select().from(workouts).where(and(
    eq(workouts.userId, clientId),
    eq(workouts.status, "completed"),
  )).orderBy(desc(workouts.completedAt)).limit(100)

  const linked = clones.filter(w => w.programWorkoutId !== null)
  if (linked.length === 0) return success(c, { history: [] })

  // Batch-load program workouts the clones link to
  const pwIds = [...new Set(linked.map(w => w.programWorkoutId!).filter(Boolean))]
  const pws = await db.select().from(programWorkouts).where(inArray(programWorkouts.id, pwIds))
  const pwLookup = new Map(pws.map(p => [p.id, p]))

  // Batch-load planned (source workout) exercises + sets
  const sourceIds = [...new Set(pws.map(p => p.sourceWorkoutId).filter((id): id is string => id !== null))]
  const sourceExs = sourceIds.length === 0 ? [] : await db.select().from(workoutExercises)
    .where(inArray(workoutExercises.workoutId, sourceIds))
  const sourceExIds = sourceExs.map(e => e.id)
  const sourceSets = sourceExIds.length === 0 ? [] : await db.select().from(workoutSets)
    .where(inArray(workoutSets.workoutExerciseId, sourceExIds))

  // Batch-load actual (clone) exercises + sets
  const cloneIds = linked.map(c => c.id)
  const cloneExs = await db.select().from(workoutExercises).where(inArray(workoutExercises.workoutId, cloneIds))
  const cloneExIds = cloneExs.map(e => e.id)
  const cloneSets = cloneExIds.length === 0 ? [] : await db.select().from(workoutSets)
    .where(inArray(workoutSets.workoutExerciseId, cloneExIds))

  // Batch-load exercise names for both planned and actual (single query, deduped)
  const allExerciseIds = [...new Set([
    ...sourceExs.map(e => e.exerciseId),
    ...cloneExs.map(e => e.exerciseId),
  ])]
  const exerciseRows = allExerciseIds.length === 0 ? [] : await db.select({
    id: exercises.id, name: exercises.name,
  }).from(exercises).where(inArray(exercises.id, allExerciseIds))
  const exerciseLookup = new Map(exerciseRows.map(e => [e.id, e.name]))

  const sourceExsByWorkout = new Map<string, typeof sourceExs>()
  for (const e of sourceExs) {
    const arr = sourceExsByWorkout.get(e.workoutId) ?? []
    arr.push(e)
    sourceExsByWorkout.set(e.workoutId, arr)
  }
  const sourceSetsByWe = new Map<string, typeof sourceSets>()
  for (const s of sourceSets) {
    const arr = sourceSetsByWe.get(s.workoutExerciseId) ?? []
    arr.push(s)
    sourceSetsByWe.set(s.workoutExerciseId, arr)
  }

  const cloneExsByWorkout = new Map<string, typeof cloneExs>()
  for (const e of cloneExs) {
    const arr = cloneExsByWorkout.get(e.workoutId) ?? []
    arr.push(e)
    cloneExsByWorkout.set(e.workoutId, arr)
  }
  const cloneSetsByWe = new Map<string, typeof cloneSets>()
  for (const s of cloneSets) {
    const arr = cloneSetsByWe.get(s.workoutExerciseId) ?? []
    arr.push(s)
    cloneSetsByWe.set(s.workoutExerciseId, arr)
  }

  const history = linked.map(clone => {
    const pw = pwLookup.get(clone.programWorkoutId!)
    const plannedExs = pw?.sourceWorkoutId ? (sourceExsByWorkout.get(pw.sourceWorkoutId) ?? []) : []
    const planned = {
      exercises: plannedExs.map(we => ({
        id: we.id,
        exerciseId: we.exerciseId,
        order: we.order,
        name: exerciseLookup.get(we.exerciseId) ?? "(unknown)",
        sets: (sourceSetsByWe.get(we.id) ?? []).map(s => ({ setNumber: s.setNumber })),
      })),
    }
    const actualExs = cloneExsByWorkout.get(clone.id) ?? []
    const actual = {
      exercises: actualExs.map(we => ({
        id: we.id,
        exerciseId: we.exerciseId,
        order: we.order,
        name: exerciseLookup.get(we.exerciseId) ?? "(unknown)",
        sets: (cloneSetsByWe.get(we.id) ?? []).map(s => ({ setNumber: s.setNumber, completed: s.completed })),
      })),
    }
    const deviation = computeDeviation(planned, actual)
    return {
      workoutId: clone.id,
      name: clone.name,
      completedAt: clone.completedAt,
      programWorkoutId: clone.programWorkoutId,
      programWorkoutName: pw?.name ?? null,
      weekNumber: pw?.weekNumber ?? null,
      deviation,
    }
  })

  return success(c, { history })
})
```

**Note:** the existing imports at the top of `coaching.ts` already include `exercises` from `../db/schema`. Verify and no need to add. The Deviation shape returned by `computeDeviation` is:

```typescript
type Deviation = {
  swappedExercises: { order: number; from: string; to: string }[]
  addedExercises: { exerciseId: string; name: string; order: number }[]
  removedExercises: { exerciseId: string; name: string; order: number }[]
  skippedSets: { exerciseName: string; setNumber: number }[]
  addedSets: { exerciseName: string; setNumber: number }[]
  summary: string
}
```

The client-side `DeviationSummary` type in Task 6 mirrors this exactly.

- [ ] **Step 2: Typecheck**

```bash
cd packages/api && pnpm exec tsc --noEmit
```
Expected: clean.

- [ ] **Step 3: Commit**

```bash
git add packages/api/src/routes/coaching.ts
git commit -m "feat(api): add GET /coaching/clients/:clientId/history endpoint"
```

---

## Task 5: API integration test stubs for the new endpoints

**Files:**
- Modify: `packages/api/tests/coaching.test.ts`

- [ ] **Step 1: Add tests after the existing client-detail block**

Find the existing test that hits `GET /v1/coaching/clients/:clientId`. After its `it(...)` close, add (within the same `describe`):

```typescript
  it("updates client notes via PUT /clients/:clientId/notes", async () => {
    if (!TEST_SESSION_ID || !TEST_CLIENT_ID) return
    const res = await fetch(`${API_BASE}/v1/coaching/clients/${TEST_CLIENT_ID}/notes`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${TEST_SESSION_ID}` },
      body: JSON.stringify({ notes: "Working on squat technique this block" }),
    })
    expect(res.status).toBe(200)
    const json = await res.json() as any
    expect(json.data.coachClient.notes).toBe("Working on squat technique this block")
  })

  it("returns history for a client", async () => {
    if (!TEST_SESSION_ID || !TEST_CLIENT_ID) return
    const res = await fetch(`${API_BASE}/v1/coaching/clients/${TEST_CLIENT_ID}/history`, {
      headers: { Authorization: `Bearer ${TEST_SESSION_ID}` },
    })
    expect(res.status).toBe(200)
    const json = await res.json() as any
    expect(Array.isArray(json.data.history)).toBe(true)
  })
```

**Note:** if `TEST_CLIENT_ID` isn't already defined alongside `TEST_SESSION_ID` at the top of the test file, add `const TEST_CLIENT_ID = process.env.TEST_CLIENT_ID` next to it. These tests gracefully no-op when env vars are missing — matching Plan 1's pattern.

- [ ] **Step 2: Verify tests pass (no-op when env missing)**

```bash
cd packages/api && pnpm test
```

Expected: all tests pass (the new integration tests skip without env vars).

- [ ] **Step 3: Commit**

```bash
git add packages/api/tests/coaching.test.ts
git commit -m "test(api): add coverage stubs for client notes + history endpoints"
```

---

## Task 6: Web types — extend CoachClientRow + add history types

**Files:**
- Modify: `packages/web/src/lib/api/types.ts`

- [ ] **Step 1: Add notes field to CoachClientRow and new types**

In `packages/web/src/lib/api/types.ts`, find `CoachClientRow` and add `notes: string` before `createdAt`:

```typescript
export type CoachClientRow = {
  id: string;
  coachId: string;
  clientId: string;
  // "pending" is reserved by the design spec for legacy/edge invite flows; current API routes only emit "active" | "paused" | "ended".
  status: "pending" | "active" | "paused" | "ended";
  acceptedAt: string | null;
  pausedAt: string | null;
  endedAt: string | null;
  notes: string;
  createdAt: string;
};
```

Then append (after `ClaimInviteResult`):

```typescript
export type DeviationSummary = {
  swappedExercises: { order: number; from: string; to: string }[];
  addedExercises: { exerciseId: string; name: string; order: number }[];
  removedExercises: { exerciseId: string; name: string; order: number }[];
  skippedSets: { exerciseName: string; setNumber: number }[];
  addedSets: { exerciseName: string; setNumber: number }[];
  summary: string;
};

export type ClientHistoryItem = {
  workoutId: string;
  name: string;
  completedAt: string | null;
  programWorkoutId: string | null;
  programWorkoutName: string | null;
  weekNumber: number | null;
  deviation: DeviationSummary;
};

export type ClientHistoryResponse = { history: ClientHistoryItem[] };
```

- [ ] **Step 2: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```
Expected: clean.

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/lib/api/types.ts
git commit -m "feat(web): add notes + history types for client detail"
```

---

## Task 7: Web services — updateClientNotes + getClientHistory + keys

**Files:**
- Modify: `packages/web/src/lib/services.ts`
- Modify: `packages/web/src/lib/api/keys.ts`

- [ ] **Step 1: Extend the keys**

In `packages/web/src/lib/api/keys.ts`, inside `queryKeys.coaching`, add:

```typescript
    clientHistory: (id: string) => ["coaching", "clients", id, "history"] as const,
```

So the full coaching block becomes:

```typescript
  coaching: {
    clients: ["coaching", "clients"] as const,
    clientDetail: (id: string) => ["coaching", "clients", id] as const,
    clientHistory: (id: string) => ["coaching", "clients", id, "history"] as const,
    invites: ["coaching", "invites"] as const,
    publicInvite: (token: string) => ["coaching", "public-invite", token] as const,
    myCoach: ["coaching", "my-coach"] as const,
    roles: ["coaching", "roles"] as const,
  },
```

- [ ] **Step 2: Add the service methods**

In `packages/web/src/lib/services.ts`, find the `coaching` object and add two methods inside it. Add them after `endClient` (before `listInvites`):

```typescript
    async updateClientNotes(clientId: string, notes: string): Promise<{ coachClient: import("./api/types").CoachClientRow }> {
      return apiFetch(`/v1/coaching/clients/${clientId}/notes`, {
        method: "PUT",
        body: JSON.stringify({ notes }),
      })
    },
    async getClientHistory(clientId: string): Promise<import("./api/types").ClientHistoryResponse> {
      return apiFetch<import("./api/types").ClientHistoryResponse>(`/v1/coaching/clients/${clientId}/history`)
    },
```

- [ ] **Step 3: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```
Expected: clean.

- [ ] **Step 4: Commit**

```bash
git add packages/web/src/lib/api/keys.ts packages/web/src/lib/services.ts
git commit -m "feat(web): wire client notes + history services"
```

---

## Task 8: Pure helper — deviation summary formatter (TDD)

**Files:**
- Create: `packages/web/src/lib/coaching/deviation-summary.ts`
- Create: `packages/web/src/lib/coaching/__tests__/deviation-summary.test.ts`

- [ ] **Step 1: Write failing tests**

Create `packages/web/src/lib/coaching/__tests__/deviation-summary.test.ts`:

```typescript
import { describe, it, expect } from "vitest"
import { formatDeviationSummary } from "../deviation-summary"
import type { DeviationSummary } from "@/lib/api/types"

function empty(): DeviationSummary {
  return {
    swappedExercises: [],
    addedExercises: [],
    removedExercises: [],
    skippedSets: [],
    addedSets: [],
    summary: "",
  }
}

const swap = (order: number, from: string, to: string) => ({ order, from, to })
const exRef = (i: number) => ({ exerciseId: `ex-${i}`, name: `Exercise ${i}`, order: i })
const setRef = (name: string, n: number) => ({ exerciseName: name, setNumber: n })

describe("formatDeviationSummary", () => {
  it("returns null when no deviations", () => {
    expect(formatDeviationSummary(empty())).toBeNull()
  })

  it("singular exercise swap", () => {
    expect(formatDeviationSummary({ ...empty(), swappedExercises: [swap(0, "Squat", "Hack Squat")] })).toBe("swapped 1 exercise")
  })

  it("plural swap + added", () => {
    expect(formatDeviationSummary({
      ...empty(),
      swappedExercises: [swap(0, "A", "B"), swap(1, "C", "D")],
      addedExercises: [exRef(3)],
    })).toBe("swapped 2 exercises · added 1 exercise")
  })

  it("removed + skipped + added sets", () => {
    expect(formatDeviationSummary({
      ...empty(),
      removedExercises: [exRef(1)],
      skippedSets: [setRef("Bench", 3)],
      addedSets: [setRef("Bench", 4), setRef("Bench", 5)],
    })).toBe("removed 1 exercise · skipped 1 set · added 2 sets")
  })

  it("preserves order: swapped, added, removed exercises, then skipped, added sets", () => {
    expect(formatDeviationSummary({
      swappedExercises: [swap(0, "A", "B")],
      addedExercises: [exRef(2)],
      removedExercises: [exRef(3)],
      skippedSets: [setRef("Bench", 1)],
      addedSets: [setRef("Bench", 2)],
      summary: "",
    })).toBe("swapped 1 exercise · added 1 exercise · removed 1 exercise · skipped 1 set · added 1 set")
  })
})
```

- [ ] **Step 2: Run + fail**

```bash
cd packages/web && pnpm test -- deviation-summary
```

- [ ] **Step 3: Implement**

Create `packages/web/src/lib/coaching/deviation-summary.ts`:

```typescript
import type { DeviationSummary } from "@/lib/api/types"

function pluralize(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`
}

export function formatDeviationSummary(d: DeviationSummary): string | null {
  const parts: string[] = []
  if (d.swappedExercises.length > 0) parts.push(`swapped ${pluralize(d.swappedExercises.length, "exercise", "exercises")}`)
  if (d.addedExercises.length > 0) parts.push(`added ${pluralize(d.addedExercises.length, "exercise", "exercises")}`)
  if (d.removedExercises.length > 0) parts.push(`removed ${pluralize(d.removedExercises.length, "exercise", "exercises")}`)
  if (d.skippedSets.length > 0) parts.push(`skipped ${pluralize(d.skippedSets.length, "set", "sets")}`)
  if (d.addedSets.length > 0) parts.push(`added ${pluralize(d.addedSets.length, "set", "sets")}`)
  if (parts.length === 0) return null
  return parts.join(" · ")
}
```

- [ ] **Step 4: Run + pass**

```bash
cd packages/web && pnpm test -- deviation-summary
```
Expected: 5 pass.

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/lib/coaching/deviation-summary.ts packages/web/src/lib/coaching/__tests__/deviation-summary.test.ts
git commit -m "feat(web): add formatDeviationSummary helper"
```

---

## Task 9: Extend useCoachingClient + add useClientHistory

**Files:**
- Modify: `packages/web/src/lib/api/hooks/use-coaching-clients.ts`

- [ ] **Step 1: Replace the file**

Overwrite `packages/web/src/lib/api/hooks/use-coaching-clients.ts` with:

```typescript
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { queryKeys } from "../keys"
import { api } from "../client"
import type { ClientRosterRow, ClientDetail, ClientHistoryResponse } from "../types"

export function useCoachingClients() {
  const queryClient = useQueryClient()

  const query = useQuery<ClientRosterRow[]>({
    queryKey: queryKeys.coaching.clients,
    queryFn: () => api.coaching.listClients(),
  })

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ["coaching"] })
  }

  const pause = useMutation({
    mutationFn: (clientId: string) => api.coaching.pauseClient(clientId),
    onSuccess: invalidate,
  })

  const resume = useMutation({
    mutationFn: (clientId: string) => api.coaching.resumeClient(clientId),
    onSuccess: invalidate,
  })

  const end = useMutation({
    mutationFn: (clientId: string) => api.coaching.endClient(clientId),
    onSuccess: invalidate,
  })

  return {
    data: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    pause,
    resume,
    end,
  }
}

export function useCoachingClient(clientId: string | undefined) {
  const queryClient = useQueryClient()

  const query = useQuery<ClientDetail>({
    queryKey: clientId ? queryKeys.coaching.clientDetail(clientId) : ["coaching", "clients", "none"],
    queryFn: () => api.coaching.getClientDetail(clientId!),
    enabled: !!clientId,
  })

  const updateNotes = useMutation({
    mutationFn: (notes: string) => api.coaching.updateClientNotes(clientId!, notes),
    onSuccess: () => {
      if (!clientId) return
      queryClient.invalidateQueries({ queryKey: queryKeys.coaching.clientDetail(clientId) })
    },
  })

  return { ...query, updateNotes }
}

export function useClientHistory(clientId: string | undefined) {
  return useQuery<ClientHistoryResponse>({
    queryKey: clientId ? queryKeys.coaching.clientHistory(clientId) : ["coaching", "clients", "none", "history"],
    queryFn: () => api.coaching.getClientHistory(clientId!),
    enabled: !!clientId,
  })
}
```

- [ ] **Step 2: Export `useClientHistory` from hooks barrel**

In `packages/web/src/lib/api/hooks/index.ts`, find the line that exports `useCoachingClients, useCoachingClient` and extend it:

```typescript
export { useCoachingClients, useCoachingClient, useClientHistory } from "./use-coaching-clients";
```

In `packages/web/src/lib/api/index.ts`, add `useClientHistory` to the import list from `./hooks` (insert after `useCoachingClient`).

- [ ] **Step 3: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add packages/web/src/lib/api/hooks/use-coaching-clients.ts packages/web/src/lib/api/hooks/index.ts packages/web/src/lib/api/index.ts
git commit -m "feat(web): extend useCoachingClient with notes mutation + add useClientHistory"
```

---

## Task 10: ClientDetailHeader component

**Files:**
- Create: `packages/web/src/components/coaching/client-detail-header.tsx`

- [ ] **Step 1: Write the component**

```typescript
import { useState } from "react"
import { Link } from "@tanstack/react-router"
import { ArrowLeft, MoreVertical, Pause, Play, X } from "lucide-react"
import type { ClientDetail } from "@/lib/api/types"
import { useCoachingClients } from "@/lib/api"
import { useToast } from "@/components/ui/toast"
import { StatusPill } from "./shared/status-pill"
import { RelativeTime } from "./shared/relative-time"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"

function initials(name: string | null, email: string): string {
  const src = name?.trim() || email
  return src.split(/\s+|@/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toUpperCase()).join("")
}

export function ClientDetailHeader({ detail }: { detail: ClientDetail }) {
  const { pause, resume, end } = useCoachingClients()
  const { toast } = useToast()
  const [acting, setActing] = useState(false)
  const { client, coachClient } = detail

  function handlePause() {
    setActing(true)
    pause.mutate(client.id, {
      onSuccess: () => toast("Coaching paused", "success"),
      onError: (e) => toast(`Could not pause: ${e.message}`, "error"),
      onSettled: () => setActing(false),
    })
  }

  function handleResume() {
    setActing(true)
    resume.mutate(client.id, {
      onSuccess: () => toast("Coaching resumed", "success"),
      onError: (e) => toast(`Could not resume: ${e.message}`, "error"),
      onSettled: () => setActing(false),
    })
  }

  function handleEnd() {
    if (!confirm(`End coaching relationship with ${client.name ?? client.email}? This archives the program.`)) return
    setActing(true)
    end.mutate(client.id, {
      onSuccess: () => toast("Coaching ended", "success"),
      onError: (e) => toast(`Could not end: ${e.message}`, "error"),
      onSettled: () => setActing(false),
    })
  }

  return (
    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800 pb-4">
      <div className="flex items-center gap-3">
        <Link to="/coaching/clients" className="rounded-md p-1 text-muted-foreground hover:bg-zinc-800 hover:text-foreground">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/20 text-base font-semibold text-primary">
          {initials(client.name, client.email)}
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-zinc-100">{client.name ?? client.email}</h1>
            <StatusPill status={coachClient.status} />
          </div>
          <p className="text-xs text-muted-foreground">
            Coaching since <RelativeTime value={coachClient.acceptedAt ?? coachClient.createdAt} />
          </p>
        </div>
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            disabled={acting}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-300 transition-colors hover:bg-zinc-800 disabled:opacity-50"
            aria-label="More actions"
          >
            <MoreVertical className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {coachClient.status === "active" ? (
            <DropdownMenuItem onClick={handlePause}>
              <Pause className="mr-2 h-4 w-4" /> Pause coaching
            </DropdownMenuItem>
          ) : coachClient.status === "paused" ? (
            <DropdownMenuItem onClick={handleResume}>
              <Play className="mr-2 h-4 w-4" /> Resume coaching
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={handleEnd} className="text-destructive focus:text-destructive">
            <X className="mr-2 h-4 w-4" /> End relationship
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
```

- [ ] **Step 2: Verify DropdownMenu exports match what's imported**

```bash
grep -n "export" packages/web/src/components/ui/dropdown-menu.tsx | head -15
```

Expected: outputs lines exporting `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`, `DropdownMenuSeparator`. If any name differs, adjust the imports in this component.

- [ ] **Step 3: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add packages/web/src/components/coaching/client-detail-header.tsx
git commit -m "feat(web): add ClientDetailHeader with lifecycle actions"
```

---

## Task 11: ClientKpiStrip component

**Files:**
- Create: `packages/web/src/components/coaching/client-kpi-strip.tsx`

- [ ] **Step 1: Write the component**

```typescript
import { TrendingUp, TrendingDown, Minus } from "lucide-react"
import type { CoachKpis } from "@/lib/api/types"

function Trend({ delta }: { delta: number }) {
  if (delta > 0.02) return <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
  if (delta < -0.02) return <TrendingDown className="h-3.5 w-3.5 text-red-400" />
  return <Minus className="h-3.5 w-3.5 text-muted-foreground" />
}

function Card({ label, value, footer }: { label: string; value: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold text-zinc-100">{value}</p>
      {footer ? <p className="mt-1 text-xs text-muted-foreground">{footer}</p> : null}
    </div>
  )
}

export function ClientKpiStrip({ kpis }: { kpis: CoachKpis }) {
  const adherencePct = Math.round((kpis.adherence.current ?? 0) * 100)
  const priorAdherencePct = Math.round((kpis.adherence.prior ?? 0) * 100)
  const rpe = kpis.avgRpe.current
  const priorRpe = kpis.avgRpe.prior

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <Card
        label="This week"
        value={`${kpis.weeklyCompletion.completed}/${kpis.weeklyCompletion.planned}`}
        footer="workouts completed"
      />
      <Card
        label="30-day adherence"
        value={<span className="inline-flex items-center gap-1.5">{adherencePct}%<Trend delta={kpis.adherence.delta} /></span>}
        footer={`Prior 30d: ${priorAdherencePct}%`}
      />
      <Card
        label="PRs this month"
        value={kpis.prs.count}
        footer={kpis.prs.exercises.slice(0, 2).join(" · ") || "—"}
      />
      <Card
        label="Avg RPE (7d)"
        value={<span className="inline-flex items-center gap-1.5">{rpe == null ? "—" : rpe.toFixed(1)}<Trend delta={kpis.avgRpe.delta} /></span>}
        footer={priorRpe == null ? "" : `Prior 7d: ${priorRpe.toFixed(1)}`}
      />
    </div>
  )
}
```

- [ ] **Step 2: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/components/coaching/client-kpi-strip.tsx
git commit -m "feat(web): add ClientKpiStrip"
```

---

## Task 12: NotesTab — autosave coach-private notes

**Files:**
- Create: `packages/web/src/components/coaching/tabs/notes-tab.tsx`

- [ ] **Step 1: Write the component**

```typescript
import { useEffect, useRef, useState } from "react"
import type { ClientDetail } from "@/lib/api/types"
import { useCoachingClient } from "@/lib/api"
import { Check, Loader2 } from "lucide-react"

const AUTOSAVE_DELAY_MS = 800

export function NotesTab({ detail }: { detail: ClientDetail }) {
  const { updateNotes } = useCoachingClient(detail.client.id)
  const [draft, setDraft] = useState(detail.coachClient.notes ?? "")
  const [savedValue, setSavedValue] = useState(detail.coachClient.notes ?? "")
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // If the server-provided notes change (e.g. background refetch), sync local draft only if user hasn't diverged
  useEffect(() => {
    if (draft === savedValue) {
      setDraft(detail.coachClient.notes ?? "")
      setSavedValue(detail.coachClient.notes ?? "")
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail.coachClient.notes])

  useEffect(() => {
    if (draft === savedValue) return
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    timeoutRef.current = setTimeout(() => {
      updateNotes.mutate(draft, {
        onSuccess: () => setSavedValue(draft),
      })
    }, AUTOSAVE_DELAY_MS)
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    }
  }, [draft, savedValue, updateNotes])

  const dirty = draft !== savedValue
  const saving = updateNotes.isPending

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Private notes about this client. Only you can see them.
        </p>
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          {saving ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving…</> :
            dirty ? "Unsaved changes" :
            <><Check className="h-3.5 w-3.5 text-emerald-400" /> Saved</>}
        </span>
      </div>
      <textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        rows={12}
        maxLength={5000}
        placeholder="Training history, injury notes, mobility limitations, goals…"
        className="w-full rounded-lg border border-zinc-700 bg-zinc-900 p-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-primary focus:outline-none"
      />
      <p className="text-[10px] text-muted-foreground">{draft.length}/5000</p>
    </div>
  )
}
```

- [ ] **Step 2: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/components/coaching/tabs/notes-tab.tsx
git commit -m "feat(web): add NotesTab with autosave"
```

---

## Task 13: SettingsTab — lifecycle actions

**Files:**
- Create: `packages/web/src/components/coaching/tabs/settings-tab.tsx`

- [ ] **Step 1: Write the component**

```typescript
import { useState } from "react"
import type { ClientDetail } from "@/lib/api/types"
import { useCoachingClients } from "@/lib/api"
import { useToast } from "@/components/ui/toast"
import { Pause, Play, X, AlertTriangle } from "lucide-react"

export function SettingsTab({ detail }: { detail: ClientDetail }) {
  const { pause, resume, end } = useCoachingClients()
  const { toast } = useToast()
  const [acting, setActing] = useState(false)
  const { client, coachClient } = detail

  function handlePause() {
    setActing(true)
    pause.mutate(client.id, {
      onSuccess: () => toast("Coaching paused", "success"),
      onError: (e) => toast(`Could not pause: ${e.message}`, "error"),
      onSettled: () => setActing(false),
    })
  }

  function handleResume() {
    setActing(true)
    resume.mutate(client.id, {
      onSuccess: () => toast("Coaching resumed", "success"),
      onError: (e) => toast(`Could not resume: ${e.message}`, "error"),
      onSettled: () => setActing(false),
    })
  }

  function handleEnd() {
    if (!confirm(`End coaching with ${client.name ?? client.email}? This archives their program and cannot be undone from this UI.`)) return
    setActing(true)
    end.mutate(client.id, {
      onSuccess: () => toast("Coaching ended", "success"),
      onError: (e) => toast(`Could not end: ${e.message}`, "error"),
      onSettled: () => setActing(false),
    })
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
        <h3 className="text-sm font-semibold text-zinc-100">Coaching status</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Current status: <span className="font-medium text-zinc-200">{coachClient.status}</span>
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {coachClient.status === "active" ? (
            <button
              onClick={handlePause}
              disabled={acting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-50"
            >
              <Pause className="h-4 w-4" /> Pause coaching
            </button>
          ) : null}
          {coachClient.status === "paused" ? (
            <button
              onClick={handleResume}
              disabled={acting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-900/30 px-3 py-2 text-sm font-medium text-emerald-200 transition-colors hover:bg-emerald-900/50 disabled:opacity-50"
            >
              <Play className="h-4 w-4" /> Resume coaching
            </button>
          ) : null}
        </div>
      </section>

      <section className="rounded-2xl border border-red-900/40 bg-red-950/20 p-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-red-300">
          <AlertTriangle className="h-4 w-4" />
          End coaching relationship
        </h3>
        <p className="mt-1 text-xs text-red-300/70">
          Sets the relationship to ended and archives their program. Their historical workouts stay intact.
        </p>
        <button
          onClick={handleEnd}
          disabled={acting || coachClient.status === "ended"}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-red-900/50 bg-red-950/30 px-3 py-2 text-sm font-medium text-red-300 transition-colors hover:bg-red-950/60 disabled:opacity-50"
        >
          <X className="h-4 w-4" /> End coaching
        </button>
      </section>
    </div>
  )
}
```

- [ ] **Step 2: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/components/coaching/tabs/settings-tab.tsx
git commit -m "feat(web): add SettingsTab with pause/resume/end"
```

---

## Task 14: HistoryTab — workouts with deviation summaries

**Files:**
- Create: `packages/web/src/components/coaching/tabs/history-tab.tsx`

- [ ] **Step 1: Write the component**

```typescript
import { Link } from "@tanstack/react-router"
import { Calendar, ChevronRight, History } from "lucide-react"
import type { ClientDetail } from "@/lib/api/types"
import { useClientHistory } from "@/lib/api"
import { RelativeTime } from "../shared/relative-time"
import { formatDeviationSummary } from "@/lib/coaching/deviation-summary"

export function HistoryTab({ detail }: { detail: ClientDetail }) {
  const history = useClientHistory(detail.client.id)

  if (history.isLoading) {
    return (
      <div className="flex justify-center py-12">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  if (history.error) {
    return (
      <div className="rounded-lg border border-red-900/50 bg-red-950/30 p-4 text-sm text-red-300">
        Could not load history: {history.error.message}
      </div>
    )
  }

  const items = history.data?.history ?? []
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-dashed border-zinc-800 py-12 text-center">
        <History className="mb-3 h-10 w-10 text-muted-foreground/30" />
        <p className="text-sm font-medium text-zinc-200">No completed workouts yet</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {detail.client.name ?? detail.client.email} hasn't completed any workouts linked to their program.
        </p>
      </div>
    )
  }

  return (
    <ul className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900/40">
      {items.map((item) => {
        const summary = formatDeviationSummary(item.deviation)
        return (
          <li key={item.workoutId} className="px-4 py-3">
            <Link
              to="/workout/$id"
              params={{ id: item.workoutId }}
              className="group flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate font-semibold text-zinc-100 group-hover:text-primary">{item.name}</p>
                  {item.weekNumber != null ? (
                    <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                      Week {item.weekNumber}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                  <Calendar className="h-3 w-3" />
                  <RelativeTime value={item.completedAt} />
                </p>
                {summary ? (
                  <p className="mt-1 text-xs text-amber-300/80">{summary}</p>
                ) : (
                  <p className="mt-1 text-xs text-emerald-400/80">Followed the plan</p>
                )}
              </div>
              <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
```

- [ ] **Step 2: Verify the `to="/workout/$id"` route exists**

```bash
ls packages/web/src/routes/_app/workout.\$id.tsx
```
Expected: file exists (so the `Link` typing resolves).

- [ ] **Step 3: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add packages/web/src/components/coaching/tabs/history-tab.tsx
git commit -m "feat(web): add HistoryTab with deviation summaries"
```

---

## Task 15: ProgramTab + ProgressTab placeholders

**Files:**
- Create: `packages/web/src/components/coaching/tabs/program-tab.tsx`
- Create: `packages/web/src/components/coaching/tabs/progress-tab.tsx`

- [ ] **Step 1: ProgramTab placeholder**

```typescript
// packages/web/src/components/coaching/tabs/program-tab.tsx
import type { ClientDetail } from "@/lib/api/types"
import { Calendar } from "lucide-react"

export function ProgramTab({ detail }: { detail: ClientDetail }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-zinc-800 py-12 text-center">
      <Calendar className="mb-3 h-10 w-10 text-muted-foreground/30" />
      <p className="text-sm font-medium text-zinc-200">Program builder coming soon</p>
      <p className="mt-1 max-w-sm text-xs text-muted-foreground">
        The calendar + drawer workflow lands in the next slice. For now, manage program workouts via the API directly.
        Current program: <span className="font-mono text-zinc-300">{detail.program?.name ?? "—"}</span>
        {detail.program ? ` (${detail.program.weeks} weeks)` : null}
      </p>
    </div>
  )
}
```

- [ ] **Step 2: ProgressTab placeholder**

```typescript
// packages/web/src/components/coaching/tabs/progress-tab.tsx
import { BarChart3 } from "lucide-react"

export function ProgressTab() {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-zinc-800 py-12 text-center">
      <BarChart3 className="mb-3 h-10 w-10 text-muted-foreground/30" />
      <p className="text-sm font-medium text-zinc-200">Analytics coming soon</p>
      <p className="mt-1 max-w-sm text-xs text-muted-foreground">
        Per-exercise progression charts, PR history, and trend comparisons land in a later phase.
      </p>
    </div>
  )
}
```

- [ ] **Step 3: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add packages/web/src/components/coaching/tabs/program-tab.tsx packages/web/src/components/coaching/tabs/progress-tab.tsx
git commit -m "feat(web): add ProgramTab and ProgressTab placeholders"
```

---

## Task 16: ClientDetailTabs orchestrator (URL-search-param-driven)

**Files:**
- Create: `packages/web/src/components/coaching/client-detail-tabs.tsx`

- [ ] **Step 1: Write the component**

```typescript
import type { ClientDetail } from "@/lib/api/types"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { ProgramTab } from "./tabs/program-tab"
import { ProgressTab } from "./tabs/progress-tab"
import { HistoryTab } from "./tabs/history-tab"
import { NotesTab } from "./tabs/notes-tab"
import { SettingsTab } from "./tabs/settings-tab"

type TabKey = "program" | "progress" | "history" | "notes" | "settings"

const TABS: { key: TabKey; label: string }[] = [
  { key: "program", label: "Program" },
  { key: "progress", label: "Progress" },
  { key: "history", label: "History" },
  { key: "notes", label: "Notes" },
  { key: "settings", label: "Settings" },
]

export function ClientDetailTabs({
  detail,
  tab,
  onTabChange,
}: {
  detail: ClientDetail
  tab: TabKey
  onTabChange: (next: TabKey) => void
}) {
  return (
    <Tabs value={tab} onValueChange={(v) => onTabChange(v as TabKey)} className="mt-6">
      <TabsList className="flex flex-wrap gap-1 border-b border-zinc-800">
        {TABS.map((t) => (
          <TabsTrigger key={t.key} value={t.key}>{t.label}</TabsTrigger>
        ))}
      </TabsList>

      <TabsContent value="program" className="mt-4">
        <ProgramTab detail={detail} />
      </TabsContent>
      <TabsContent value="progress" className="mt-4">
        <ProgressTab />
      </TabsContent>
      <TabsContent value="history" className="mt-4">
        <HistoryTab detail={detail} />
      </TabsContent>
      <TabsContent value="notes" className="mt-4">
        <NotesTab detail={detail} />
      </TabsContent>
      <TabsContent value="settings" className="mt-4">
        <SettingsTab detail={detail} />
      </TabsContent>
    </Tabs>
  )
}

export type { TabKey }
```

- [ ] **Step 2: Verify `TabsList`, `TabsTrigger`, `TabsContent` exports + props**

```bash
grep -n "export\|interface.*Props" packages/web/src/components/ui/tabs.tsx | head -20
```
Confirm signatures match — `value: string` on `TabsTrigger`, `value: string` on `TabsContent`, `className` optional on `TabsList`.

- [ ] **Step 3: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add packages/web/src/components/coaching/client-detail-tabs.tsx
git commit -m "feat(web): add ClientDetailTabs orchestrator"
```

---

## Task 17: Rename clients.tsx → clients.index.tsx + add /coaching/clients/$clientId route

**Files:**
- Rename: `packages/web/src/routes/_app/coaching/clients.tsx` → `clients.index.tsx`
- Create: `packages/web/src/routes/_app/coaching/clients.$clientId.tsx`

- [ ] **Step 1: Rename and update the route id**

```bash
git mv packages/web/src/routes/_app/coaching/clients.tsx packages/web/src/routes/_app/coaching/clients.index.tsx
```

Then open the file. Its current content is:

```typescript
import { createFileRoute } from "@tanstack/react-router"
import { ClientList } from "@/components/coaching/client-list"

export const Route = createFileRoute("/_app/coaching/clients")({
  component: ClientList,
})
```

Change the route id to `"/_app/coaching/clients/"`:

```typescript
import { createFileRoute } from "@tanstack/react-router"
import { ClientList } from "@/components/coaching/client-list"

export const Route = createFileRoute("/_app/coaching/clients/")({
  component: ClientList,
})
```

(Trailing slash distinguishes the index route from the parent layout.)

- [ ] **Step 2: Create the detail route**

```typescript
// packages/web/src/routes/_app/coaching/clients.$clientId.tsx
import { useState } from "react"
import { createFileRoute, useSearch } from "@tanstack/react-router"
import { z } from "zod"
import { useCoachingClient } from "@/lib/api"
import { ClientDetailHeader } from "@/components/coaching/client-detail-header"
import { ClientKpiStrip } from "@/components/coaching/client-kpi-strip"
import { ClientDetailTabs, type TabKey } from "@/components/coaching/client-detail-tabs"

const tabSchema = z.object({
  tab: z.enum(["program", "progress", "history", "notes", "settings"]).optional().catch("program"),
})

export const Route = createFileRoute("/_app/coaching/clients/$clientId")({
  validateSearch: tabSchema,
  component: ClientDetailPage,
})

function ClientDetailPage() {
  const { clientId } = Route.useParams()
  const navigate = Route.useNavigate()
  const search = useSearch({ from: Route.fullPath })
  const detail = useCoachingClient(clientId)
  const tab: TabKey = (search.tab ?? "program") as TabKey

  function setTab(next: TabKey) {
    navigate({ search: { tab: next } })
  }

  if (detail.isLoading) {
    return (
      <div className="flex justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  if (detail.error || !detail.data) {
    return (
      <div className="mx-auto max-w-3xl p-4 md:p-6">
        <div className="rounded-lg border border-red-900/50 bg-red-950/30 p-4 text-sm text-red-300">
          {detail.error?.message ?? "Client not found"}
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-6">
      <ClientDetailHeader detail={detail.data} />
      <div className="mt-6">
        <ClientKpiStrip kpis={detail.data.kpis} />
      </div>
      <ClientDetailTabs detail={detail.data} tab={tab} onTabChange={setTab} />
    </div>
  )
}
```

- [ ] **Step 3: Regenerate route tree**

```bash
cd packages/web && pnpm dev
```
Wait for "ready in Nms", then `Ctrl+C`. Verify `routeTree.gen.ts` references `/_app/coaching/clients/$clientId`:

```bash
grep -c "clients.\$clientId\|CoachingClientsClientIdRoute\|coaching/clients/\$clientId" packages/web/src/routeTree.gen.ts
```
Expected: ≥1.

- [ ] **Step 4: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/routes/_app/coaching/clients.index.tsx packages/web/src/routes/_app/coaching/clients.$clientId.tsx packages/web/src/routeTree.gen.ts
git commit -m "feat(web): add /coaching/clients/[clientId] detail route with tab routing"
```

---

## Task 18: Update ClientCard to link to the detail page

**Files:**
- Modify: `packages/web/src/components/coaching/client-card.tsx`

- [ ] **Step 1: Change the Link target**

In `client-card.tsx`, find the `Link` JSX:

```tsx
    <Link
      to="/coaching/clients"
      className="block rounded-2xl ..."
    >
```

Replace with:

```tsx
    <Link
      to="/coaching/clients/$clientId"
      params={{ clientId: client.id }}
      className="block rounded-2xl ..."
    >
```

- [ ] **Step 2: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```
Expected: clean (the route now exists and accepts a `clientId` param).

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/components/coaching/client-card.tsx
git commit -m "feat(web): point ClientCard at the new detail route"
```

---

## Task 19: Smoke verification + CHANGELOG entry

**Files:**
- Modify: `CHANGELOG.md`

- [ ] **Step 1: Run the full local check**

```bash
cd packages/web && pnpm exec tsc --noEmit && pnpm test && pnpm build
```
All three should succeed. Tests should now include +5 new (deviation-summary), total 89.

- [ ] **Step 2: API tests pass**

```bash
cd packages/api && pnpm exec tsc --noEmit && pnpm test
```
Expected: clean + all green (integration tests gracefully skip).

- [ ] **Step 3: Deploy the API to pick up the new endpoints**

```bash
cd packages/api && npx wrangler deploy
```
Expected: deployment succeeds; `wrangler tail` will show the new endpoints handle requests.

(This is a visible side-effect on shared infrastructure but matches Plan 1's pattern — deploy after each phase to keep prod in sync with the schema.)

- [ ] **Step 4: Update CHANGELOG**

Extend the existing `[Unreleased]` block in `CHANGELOG.md`. Under the existing `### Added` group, append:

```markdown
- Client detail page at `/coaching/clients/[clientId]` with KPI strip, lifecycle actions, and five tabs (Program/Progress/History/Notes/Settings); tab state is URL-search-param-driven so views are deep-linkable.
- `notes` field on the coach-client relationship — autosaved textarea in the Notes tab; private to the coach.
- Client History tab lists the client's completed workouts that were started from a program workout, with a one-line deviation summary (e.g., "swapped 1 exercise · skipped 2 sets").
- `GET /v1/coaching/clients/:clientId/history` + `PUT /v1/coaching/clients/:clientId/notes` endpoints.

Schema: `coach_clients.notes text NOT NULL DEFAULT ''` (migration `drizzle/0001_*.sql` applied).
```

- [ ] **Step 5: Commit + push**

```bash
git add CHANGELOG.md
git commit -m "chore: log client detail page + notes/history endpoints in CHANGELOG"
git push origin feat/coaching-foundation
```

(Pushing updates the open PR #1 with this new work.)

---

## Done

Plan 3 wires the coach's client detail surface. Coach can now: open a client from the roster, see their KPIs at a glance, manage private notes with autosave, pause/resume/end the relationship, and review the client's logged workouts with deviation summaries. Program and Progress tabs are placeholders pointing at Plan 4 (program builder) and a later analytics phase respectively.

**Carry-forward to Plan 4:**
- ProgramTab placeholder needs a real implementation (calendar OR simple list view).
- Program tab is the default tab — once Plan 4 lands, the empty state goes away.
