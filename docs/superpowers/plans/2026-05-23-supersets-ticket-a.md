# Supersets — Ticket A Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the broken superset toggle with adjacency-required Selection Mode authoring, fix the data-layer counter bug, lay the visual foundation (bracket overlay), and add a `Skip` action on sets so Ticket B's rotation logic has a clean signal.

**Architecture:** Selection Mode is transient component-local state in `WorkoutBuilder`, passed to `BatchExerciseCard` as a prop. Group operations (assign / commit / edit / ungroup / join-by-position / split-on-drag-out) are pure functions in a new `superset-ops.ts` so they're unit-testable in isolation. The `sets` table gains a `skipped` boolean column; the existing `supersetGroup` field is reused unchanged.

**Tech Stack:** React 19, react-hook-form 7, @dnd-kit/sortable, Drizzle ORM + Postgres (API), SQLocal (web SQLite), Expo SQLite (mobile), Zod 3, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-05-23-supersets-ux-design.md`

**Issue:** #14

---

## File map

| File | Purpose | Status |
|---|---|---|
| `packages/api/drizzle/0006_sets_skipped.sql` | DDL adding `sets.skipped` to Postgres | create |
| `packages/api/src/db/schema.ts` | Drizzle table definition for `workoutSets` + `blueprintSets` | modify (add `skipped` to `workoutSets`) |
| `packages/core/src/dto/workout.dto.ts` | Set DTO schemas | modify (add `skipped` to set input/update DTOs) |
| `packages/web/src/lib/database.ts` | Web SQLite migration runner | modify (add v4 migration `ALTER TABLE workout_sets ADD COLUMN skipped`) |
| `packages/mobile/lib/database.ts` | Mobile SQLite migration runner | modify (matching v4 migration) |
| `packages/web/src/components/workout/workout-builder/superset-ops.ts` | Pure group operations | create |
| `packages/web/src/components/workout/workout-builder/__tests__/superset-ops.test.ts` | Unit tests for ops | create |
| `packages/web/src/components/workout/workout-builder/index.tsx` | `WorkoutBuilder` main component | modify (replace `nextSupersetGroup`/`toggleSuperset`, add `selectionMode` state, wire handlers) |
| `packages/web/src/components/workout/workout-builder/exercise-card.tsx` | `BatchExerciseCard` | modify (add `selectionMode` prop, render checkmark overlay, suppress other actions in mode) |
| `packages/web/src/components/workout/workout-builder/selection-mode-banner.tsx` | Mode header banner with count + close | create |
| `packages/web/src/components/workout/workout-builder/selection-mode-action-bar.tsx` | Mobile sticky / desktop header action bar | create |
| `packages/web/src/components/workout/workout-builder/superset-bracket.tsx` | Bracket overlay joining group members visually | create |
| `packages/web/src/components/workout/workout-builder/capabilities.ts` | Capability flags | modify (add `showSkipAction`) |
| `packages/web/src/components/workout/workout-builder/set-row.tsx` | Per-set row | modify (add Skip button under `showSkipAction`) |
| `packages/web/src/components/workout/workout-builder/set-controller-types.ts` | Callback interface | modify (add `onSkip` callback signature) |
| `packages/web/tests/e2e/supersets-create.spec.ts` | E2E: create + commit | create |
| `packages/web/tests/e2e/supersets-edit-ungroup.spec.ts` | E2E: edit + ungroup | create |
| `packages/web/tests/e2e/supersets-drag.spec.ts` | E2E: drag-out + drag-between-join | create |
| `packages/web/tests/e2e/supersets-picker-auto-join.spec.ts` | E2E: picker auto-join while in mode | create |
| `packages/web/tests/e2e/sets-skip.spec.ts` | E2E: skip persists across reload | create |

> **Verification:** before starting, the assignee should `pnpm -C packages/web typecheck` and `pnpm -C packages/web test` to confirm a green baseline. Every commit in this plan should leave both green.

---

## Task 1: Drizzle migration — `sets.skipped` column

**Files:**
- Create: `packages/api/drizzle/0006_sets_skipped.sql`
- Modify: `packages/api/src/db/schema.ts` (the `workoutSets` table block, lines 140–159)

- [ ] **Step 1: Write the migration file**

Create `packages/api/drizzle/0006_sets_skipped.sql` with this exact content:

```sql
-- Skipped sets: user-acknowledged "I didn't do this set" during a workout.
-- Distinct from completed=false (pending) so the live-rotation logic can
-- exclude skipped sets without coupling to the absence of weight/reps
-- (bodyweight exercises have NULL weight as a normal state).
ALTER TABLE "workout_sets" ADD COLUMN "skipped" boolean NOT NULL DEFAULT false;
```

- [ ] **Step 2: Update the Drizzle schema**

In `packages/api/src/db/schema.ts`, inside the `workoutSets` table block (find the line `completed: boolean("completed").notNull().default(false),` around line 153), add the new column directly below:

```ts
  completed: boolean("completed").notNull().default(false),
  skipped: boolean("skipped").notNull().default(false),
  completedAt: timestamp("completed_at", { withTimezone: true }),
```

- [ ] **Step 3: Generate the Drizzle snapshot**

Run from `packages/api/`:

```
pnpm drizzle-kit generate
```

Expected: a new `0006_sets_skipped` entry in `packages/api/drizzle/meta/_journal.json` and a `0006_snapshot.json` written. If the generator wants to re-write the SQL file we already authored, accept its naming (we want the journal entry — the SQL content we hand-wrote should match what Drizzle emits since the schema diff is one ALTER).

- [ ] **Step 4: Apply migration to local Postgres (if a local dev DB exists)**

If `packages/api/.dev.vars` or similar points at a local Neon branch, run from `packages/api/`:

```
pnpm drizzle-kit migrate
```

If no local DB is configured, skip and let the API operator run it during deploy. Note this in the PR description.

- [ ] **Step 5: Commit**

```
git add packages/api/drizzle/0006_sets_skipped.sql packages/api/drizzle/meta/0006_snapshot.json packages/api/drizzle/meta/_journal.json packages/api/src/db/schema.ts
git commit -m "feat(db): add sets.skipped column (refs #14)"
```

---

## Task 2: Update set DTOs

**Files:**
- Modify: `packages/core/src/dto/workout.dto.ts` (lines 6–17 for `setInputSchema`, lines 108–121 for `updateSetDto`)

- [ ] **Step 1: Add `skipped` to `setInputSchema`**

In `packages/core/src/dto/workout.dto.ts`, modify the `setInputSchema` (currently starts at line 6) to add a `skipped` field:

```ts
const setInputSchema = z.object({
  setNumber: z.number(),
  setType: z.enum(SET_TYPES).default("working"),
  weight: z.number().nullable().optional(),
  reps: z.number().nullable().optional(),
  rpe: z.number().min(1).max(10).nullable().optional(),
  rir: z.number().min(0).max(5).nullable().optional(),
  prescribedPct1rm: z.number().min(0).max(200).nullable().optional(),
  isBodyweight: z.boolean().optional(),
  distance: z.number().nullable().optional(),
  durationSec: z.number().nullable().optional(),
  skipped: z.boolean().optional(),
});
```

- [ ] **Step 2: Add `skipped` to `updateSetDto`**

In the same file, modify `updateSetDto` (currently starts at line 108) to add the field:

```ts
export const updateSetDto = z.object({
  setType: z.enum(SET_TYPES).optional(),
  weight: z.number().nullable().optional(),
  reps: z.number().nullable().optional(),
  rpe: z.number().min(1).max(10).nullable().optional(),
  rir: z.number().min(0).max(5).nullable().optional(),
  prescribedPct1rm: z.number().min(0).max(200).nullable().optional(),
  completed: z.boolean().optional(),
  skipped: z.boolean().optional(),
  isBodyweight: z.boolean().optional(),
  distance: z.number().nullable().optional(),
  durationSec: z.number().nullable().optional(),
});
```

- [ ] **Step 3: Type-check core**

Run from repo root:

```
pnpm -C packages/core typecheck
```

Expected: clean.

- [ ] **Step 4: Type-check web and api (consumers)**

```
pnpm -C packages/api typecheck
pnpm -C packages/web typecheck
```

Expected: clean (no consumers reference `skipped` yet so nothing should break).

- [ ] **Step 5: Commit**

```
git add packages/core/src/dto/workout.dto.ts
git commit -m "feat(core): add skipped to set DTOs (refs #14)"
```

---

## Task 3: Add `skipped` to web SQLite migration runner

**Files:**
- Modify: `packages/web/src/lib/database.ts` (the `initDatabaseManually` function — after the `v3` block, around line 100)

- [ ] **Step 1: Add the v4 migration block**

In `packages/web/src/lib/database.ts`, find the v3 block:

```ts
  if (currentVersion < 3) {
    await sq.exec(`ALTER TABLE workout_exercises ADD COLUMN is_bodyweight INTEGER NOT NULL DEFAULT 0`, [])
    await sq.exec(`ALTER TABLE workout_exercises ADD COLUMN track_duration INTEGER NOT NULL DEFAULT 0`, [])
    await sq.sql`INSERT INTO _schema_version (version) VALUES (3)`
    console.log("Applied migration v3: bodyweight + duration per workout exercise")
  }
```

Insert immediately after it (before the timestamp-normalization block):

```ts
  if (currentVersion < 4) {
    await sq.exec(`ALTER TABLE workout_sets ADD COLUMN skipped INTEGER NOT NULL DEFAULT 0`, [])
    await sq.sql`INSERT INTO _schema_version (version) VALUES (4)`
    console.log("Applied migration v4: skipped column on workout_sets")
  }
```

Note: SQLite uses `INTEGER NOT NULL DEFAULT 0` for booleans (no native bool type); JS-side reads it as `0` / `1` and the existing code already does the same conversion for `completed`.

- [ ] **Step 2: Build the web package**

```
pnpm -C packages/web typecheck
pnpm -C packages/web build
```

Expected: clean build. (No unit tests touch `database.ts` directly; manual verification of the migration is left to E2E.)

- [ ] **Step 3: Commit**

```
git add packages/web/src/lib/database.ts
git commit -m "feat(web): SQLite v4 migration adding workout_sets.skipped (refs #14)"
```

---

## Task 4: Add `skipped` to mobile SQLite migration runner

**Files:**
- Modify: `packages/mobile/lib/database.ts`

- [ ] **Step 1: Inspect the mobile migration pattern**

Open `packages/mobile/lib/database.ts` and locate the existing migration runner (similar pattern to web — `_schema_version` table + conditional `ALTER TABLE` blocks per version).

- [ ] **Step 2: Add the v4 migration block**

Following the same pattern as the existing v3 block, add immediately below it:

```ts
  if (currentVersion < 4) {
    await db.execAsync(`ALTER TABLE workout_sets ADD COLUMN skipped INTEGER NOT NULL DEFAULT 0`)
    await db.execAsync(`INSERT INTO _schema_version (version) VALUES (4)`)
    console.log("Applied migration v4: skipped column on workout_sets")
  }
```

If the mobile DB uses a different API than `execAsync` (e.g., Expo's `SQLiteDatabase`), adapt the call style by reading the v3 block in the same file and matching it.

- [ ] **Step 3: Type-check mobile**

```
pnpm -C packages/mobile typecheck
```

Expected: clean.

- [ ] **Step 4: Commit**

```
git add packages/mobile/lib/database.ts
git commit -m "feat(mobile): SQLite v4 migration adding workout_sets.skipped (refs #14)"
```

---

## Task 5: `assignGroupId` — pure function + tests

**Files:**
- Create: `packages/web/src/components/workout/workout-builder/superset-ops.ts`
- Create: `packages/web/src/components/workout/workout-builder/__tests__/superset-ops.test.ts`

- [ ] **Step 1: Write the failing test**

Create `packages/web/src/components/workout/workout-builder/__tests__/superset-ops.test.ts`:

```ts
import { describe, it, expect } from "vitest"
import { assignGroupId } from "../superset-ops"

type Ex = { uid: string; supersetGroup: number | null }

const ex = (uid: string, g: number | null = null): Ex => ({ uid, supersetGroup: g })

describe("assignGroupId", () => {
  it("returns 1 for an empty workout", () => {
    expect(assignGroupId([])).toBe(1)
  })

  it("returns 1 when no exercises have a group", () => {
    expect(assignGroupId([ex("a"), ex("b")])).toBe(1)
  })

  it("returns the next integer after a contiguous range", () => {
    expect(assignGroupId([ex("a", 1), ex("b", 1), ex("c", 2)])).toBe(3)
  })

  it("reuses gaps in the assigned ids", () => {
    // group 2 was ungrouped and freed; new id should be 2, not 4
    expect(assignGroupId([ex("a", 1), ex("b", 3)])).toBe(2)
  })

  it("ignores nulls", () => {
    expect(assignGroupId([ex("a", null), ex("b", 1), ex("c", null), ex("d", 2)])).toBe(3)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

```
pnpm -C packages/web test superset-ops -- --run
```

Expected: FAIL with "Cannot find module '../superset-ops'" or similar.

- [ ] **Step 3: Implement the minimum to pass**

Create `packages/web/src/components/workout/workout-builder/superset-ops.ts`:

```ts
import type { WorkoutBuilderFormData } from "@/lib/validators"

type Exercise = WorkoutBuilderFormData["exercises"][number]
type Sparse = Pick<Exercise, "supersetGroup">

/**
 * Smallest positive integer not currently used as `supersetGroup` in the workout.
 * Survives ungrouping (reuses freed ids) and is deterministic.
 */
export function assignGroupId(exercises: ReadonlyArray<Sparse>): number {
  const used = new Set<number>()
  for (const e of exercises) {
    if (e.supersetGroup != null) used.add(e.supersetGroup)
  }
  let id = 1
  while (used.has(id)) id++
  return id
}
```

- [ ] **Step 4: Run the test to verify it passes**

```
pnpm -C packages/web test superset-ops -- --run
```

Expected: PASS, 5 tests green.

- [ ] **Step 5: Commit**

```
git add packages/web/src/components/workout/workout-builder/superset-ops.ts packages/web/src/components/workout/workout-builder/__tests__/superset-ops.test.ts
git commit -m "feat(workout): add assignGroupId pure function + tests (refs #14)"
```

---

## Task 6: `commitGroup` — auto-arrange members after seed

**Files:**
- Modify: `packages/web/src/components/workout/workout-builder/superset-ops.ts`
- Modify: `packages/web/src/components/workout/workout-builder/__tests__/superset-ops.test.ts`

- [ ] **Step 1: Add failing tests**

Append to the test file:

```ts
import { commitGroup } from "../superset-ops"

const mk = (uid: string, g: number | null = null) => ({ uid, supersetGroup: g })

describe("commitGroup", () => {
  it("assigns a new group id to seed + all selected members", () => {
    const exs = [mk("a"), mk("b"), mk("c"), mk("d")]
    const result = commitGroup(exs, "a", ["b", "c"])
    expect(result.find((e) => e.uid === "a")?.supersetGroup).toBe(1)
    expect(result.find((e) => e.uid === "b")?.supersetGroup).toBe(1)
    expect(result.find((e) => e.uid === "c")?.supersetGroup).toBe(1)
    expect(result.find((e) => e.uid === "d")?.supersetGroup).toBe(null)
  })

  it("places members immediately after the seed in selection order", () => {
    const exs = [mk("a"), mk("b"), mk("c"), mk("d")]
    const result = commitGroup(exs, "a", ["d", "b"])
    expect(result.map((e) => e.uid)).toEqual(["a", "d", "b", "c"])
  })

  it("keeps the seed's original index when seed is mid-list", () => {
    const exs = [mk("a"), mk("b"), mk("c"), mk("d")]
    const result = commitGroup(exs, "b", ["d"])
    expect(result.map((e) => e.uid)).toEqual(["a", "b", "d", "c"])
  })

  it("does not affect exercises outside the selection", () => {
    const exs = [mk("a"), mk("b", 5), mk("c"), mk("d")]
    const result = commitGroup(exs, "c", ["d"])
    expect(result.find((e) => e.uid === "b")?.supersetGroup).toBe(5)
  })

  it("uses assignGroupId to pick the new id (fills gaps)", () => {
    const exs = [mk("a", 1), mk("b"), mk("c", 3)]
    const result = commitGroup(exs, "b", ["a"])
    // a was group 1, gets reassigned with b to the new group
    // smallest unused after removing a's prior group 1: would be 1 if we recompute, but b's commit shouldn't free a's id first
    // Spec: commitGroup uses assignGroupId on the INPUT array, then assigns that id to seed+members.
    // Input array has groups {1, 3} → assignGroupId returns 2.
    expect(result.find((e) => e.uid === "b")?.supersetGroup).toBe(2)
    expect(result.find((e) => e.uid === "a")?.supersetGroup).toBe(2)
  })
})
```

- [ ] **Step 2: Run to verify the new tests fail**

```
pnpm -C packages/web test superset-ops -- --run
```

Expected: FAIL ("commitGroup is not defined").

- [ ] **Step 3: Implement `commitGroup`**

Append to `superset-ops.ts`:

```ts
/**
 * Commit a new superset:
 *   1. Assigns the smallest unused group id (via assignGroupId on the input array).
 *   2. Seed stays in its current position.
 *   3. Other selected members are spliced in immediately after the seed,
 *      in `memberUids` (selection) order. Cards previously between seed
 *      and the moved members shift down.
 *   4. Returns a new array — input is not mutated.
 *
 * `memberUids` should NOT include the seed.
 */
export function commitGroup<E extends Sparse & { uid: string }>(
  exercises: ReadonlyArray<E>,
  seedUid: string,
  memberUids: ReadonlyArray<string>,
): E[] {
  const newId = assignGroupId(exercises)
  const seedIdx = exercises.findIndex((e) => e.uid === seedUid)
  if (seedIdx < 0) return [...exercises]

  // Pull out the members in selection order (skip dups, skip the seed itself).
  const membersInOrder: E[] = []
  const seen = new Set<string>([seedUid])
  for (const uid of memberUids) {
    if (seen.has(uid)) continue
    const ex = exercises.find((e) => e.uid === uid)
    if (ex) {
      membersInOrder.push(ex)
      seen.add(uid)
    }
  }

  // Build the new list: everything before+including seed, then members, then everyone else.
  const before = exercises.slice(0, seedIdx + 1)
  const after = exercises.slice(seedIdx + 1).filter((e) => !seen.has(e.uid))

  const stamp = (e: E): E => ({ ...e, supersetGroup: newId })
  return [
    ...before.map((e) => (e.uid === seedUid ? stamp(e) : e)),
    ...membersInOrder.map(stamp),
    ...after,
  ]
}
```

- [ ] **Step 4: Run to verify tests pass**

```
pnpm -C packages/web test superset-ops -- --run
```

Expected: PASS — all 10 tests (5 + 5) green.

- [ ] **Step 5: Commit**

```
git add packages/web/src/components/workout/workout-builder/superset-ops.ts packages/web/src/components/workout/workout-builder/__tests__/superset-ops.test.ts
git commit -m "feat(workout): add commitGroup with auto-arrange (refs #14)"
```

---

## Task 7: `editGroup` — diff old vs. new members, collapse if size<2

**Files:**
- Modify: `superset-ops.ts` + test file

- [ ] **Step 1: Add failing tests**

Append to test file:

```ts
import { editGroup } from "../superset-ops"

describe("editGroup", () => {
  it("adds new members and removes departed members", () => {
    // Group 1 = [a, b]. Edit to [a, c].
    const exs = [mk("a", 1), mk("b", 1), mk("c"), mk("d")]
    const result = editGroup(exs, 1, ["a", "c"])
    expect(result.find((e) => e.uid === "a")?.supersetGroup).toBe(1)
    expect(result.find((e) => e.uid === "c")?.supersetGroup).toBe(1)
    expect(result.find((e) => e.uid === "b")?.supersetGroup).toBe(null)
    expect(result.find((e) => e.uid === "d")?.supersetGroup).toBe(null)
  })

  it("collapses the group entirely if newMembers.length < 2", () => {
    const exs = [mk("a", 1), mk("b", 1)]
    const result = editGroup(exs, 1, ["a"])
    expect(result.every((e) => e.supersetGroup === null)).toBe(true)
  })

  it("collapses the group when newMembers is empty", () => {
    const exs = [mk("a", 1), mk("b", 1)]
    const result = editGroup(exs, 1, [])
    expect(result.every((e) => e.supersetGroup === null)).toBe(true)
  })

  it("keeps existing members adjacent and appends new members at the group's tail", () => {
    // Group 1 starts as [a, b] adjacent. Add c.
    const exs = [mk("a", 1), mk("b", 1), mk("c"), mk("d")]
    const result = editGroup(exs, 1, ["a", "b", "c"])
    // a + b stay where they are (indices 0, 1); c moves to index 2 (right after b).
    expect(result.map((e) => e.uid)).toEqual(["a", "b", "c", "d"])
  })
})
```

- [ ] **Step 2: Run to verify failure**

```
pnpm -C packages/web test superset-ops -- --run
```

Expected: FAIL ("editGroup is not defined").

- [ ] **Step 3: Implement `editGroup`**

Append to `superset-ops.ts`:

```ts
/**
 * Apply a new member set to an existing group:
 *   - Members in newMemberUids that aren't currently in the group are added.
 *   - Existing members not in newMemberUids are removed (supersetGroup cleared).
 *   - If newMemberUids.length < 2, the entire group is dissolved.
 *   - Auto-arrange: existing-and-still members keep their relative order; newly
 *     joining members are appended right after the last existing member.
 */
export function editGroup<E extends Sparse & { uid: string }>(
  exercises: ReadonlyArray<E>,
  groupId: number,
  newMemberUids: ReadonlyArray<string>,
): E[] {
  // Collapse case
  if (newMemberUids.length < 2) {
    return exercises.map((e) =>
      e.supersetGroup === groupId ? { ...e, supersetGroup: null } : e,
    )
  }

  const newSet = new Set(newMemberUids)
  const currentMembers = exercises.filter((e) => e.supersetGroup === groupId)
  const currentSet = new Set(currentMembers.map((e) => e.uid))

  // Phase 1: stamp/clear group ids
  const stamped: E[] = exercises.map((e) => {
    if (newSet.has(e.uid)) return { ...e, supersetGroup: groupId }
    if (e.supersetGroup === groupId) return { ...e, supersetGroup: null }
    return e
  })

  // Phase 2: arrange — keep existing-still-members where they are, move new-joiners
  // to right after the last existing-still-member.
  const stillExisting = currentMembers.filter((e) => newSet.has(e.uid))
  if (stillExisting.length === 0) {
    // All members departed and were replaced; treat first remaining new member as the seed.
    return stamped
  }
  const lastExistingUid = stillExisting[stillExisting.length - 1].uid
  const newJoiners = newMemberUids.filter((uid) => !currentSet.has(uid))
  if (newJoiners.length === 0) return stamped

  // Pluck joiners out and re-insert after lastExistingUid
  const pluckSet = new Set(newJoiners)
  const withoutJoiners = stamped.filter((e) => !pluckSet.has(e.uid))
  const joinerExs = newJoiners
    .map((uid) => stamped.find((e) => e.uid === uid))
    .filter((e): e is E => !!e)
  const anchorIdx = withoutJoiners.findIndex((e) => e.uid === lastExistingUid)
  return [
    ...withoutJoiners.slice(0, anchorIdx + 1),
    ...joinerExs,
    ...withoutJoiners.slice(anchorIdx + 1),
  ]
}
```

- [ ] **Step 4: Run tests**

```
pnpm -C packages/web test superset-ops -- --run
```

Expected: PASS, 14 tests green.

- [ ] **Step 5: Commit**

```
git add packages/web/src/components/workout/workout-builder/superset-ops.ts packages/web/src/components/workout/workout-builder/__tests__/superset-ops.test.ts
git commit -m "feat(workout): add editGroup with diff + collapse (refs #14)"
```

---

## Task 8: `ungroupExercise` — single-card removal with lone-member cleanup

**Files:**
- Modify: `superset-ops.ts` + test file

- [ ] **Step 1: Add failing tests**

```ts
import { ungroupExercise } from "../superset-ops"

describe("ungroupExercise", () => {
  it("clears supersetGroup on the target card", () => {
    const exs = [mk("a", 1), mk("b", 1), mk("c", 1)]
    const result = ungroupExercise(exs, "b")
    expect(result.find((e) => e.uid === "b")?.supersetGroup).toBe(null)
    expect(result.find((e) => e.uid === "a")?.supersetGroup).toBe(1)
    expect(result.find((e) => e.uid === "c")?.supersetGroup).toBe(1)
  })

  it("dissolves the group if removal leaves only one member", () => {
    const exs = [mk("a", 1), mk("b", 1)]
    const result = ungroupExercise(exs, "a")
    expect(result.every((e) => e.supersetGroup === null)).toBe(true)
  })

  it("is a no-op if target wasn't in a group", () => {
    const exs = [mk("a"), mk("b", 1), mk("c", 1)]
    const result = ungroupExercise(exs, "a")
    expect(result.find((e) => e.uid === "b")?.supersetGroup).toBe(1)
    expect(result.find((e) => e.uid === "c")?.supersetGroup).toBe(1)
  })
})
```

- [ ] **Step 2: Run, verify failure**

```
pnpm -C packages/web test superset-ops -- --run
```

Expected: FAIL ("ungroupExercise is not defined").

- [ ] **Step 3: Implement**

```ts
/**
 * Remove one card from its group. If the group then has fewer than 2 members,
 * dissolve the whole group (clear supersetGroup on the remaining lone member).
 */
export function ungroupExercise<E extends Sparse & { uid: string }>(
  exercises: ReadonlyArray<E>,
  uid: string,
): E[] {
  const target = exercises.find((e) => e.uid === uid)
  if (!target || target.supersetGroup == null) return [...exercises]
  const groupId = target.supersetGroup

  const cleared = exercises.map((e) =>
    e.uid === uid ? { ...e, supersetGroup: null } : e,
  )

  const remaining = cleared.filter((e) => e.supersetGroup === groupId)
  if (remaining.length >= 2) return cleared

  return cleared.map((e) =>
    e.supersetGroup === groupId ? { ...e, supersetGroup: null } : e,
  )
}
```

- [ ] **Step 4: Run, verify pass**

```
pnpm -C packages/web test superset-ops -- --run
```

Expected: PASS, 17 tests green.

- [ ] **Step 5: Commit**

```
git add packages/web/src/components/workout/workout-builder/superset-ops.ts packages/web/src/components/workout/workout-builder/__tests__/superset-ops.test.ts
git commit -m "feat(workout): add ungroupExercise (refs #14)"
```

---

## Task 9: `splitOnDragOut` + `joinGroupByPosition` — drag adjacency rules

**Files:**
- Modify: `superset-ops.ts` + test file

- [ ] **Step 1: Add failing tests**

Append to test file:

```ts
import { splitOnDragOut, joinGroupByPosition } from "../superset-ops"

describe("splitOnDragOut", () => {
  it("clears the group when the card lands outside its group's contiguous range", () => {
    // Group 1 was [a, b]; user dragged b to the end.
    // Pre-drag: [a(1), b(1), c, d] → drag-result list: [a(1), c, d, b(1)]
    const exs = [mk("a", 1), mk("c"), mk("d"), mk("b", 1)]
    const result = splitOnDragOut(exs, "b")
    expect(result.find((e) => e.uid === "b")?.supersetGroup).toBe(null)
    // a was the lone remaining member of group 1 → also ungrouped
    expect(result.find((e) => e.uid === "a")?.supersetGroup).toBe(null)
  })

  it("keeps the group when the card is still adjacent to other members", () => {
    // Group 1 = [a, b, c]; user reordered b within the group: [a, c, b]
    const exs = [mk("a", 1), mk("c", 1), mk("b", 1)]
    const result = splitOnDragOut(exs, "b")
    expect(result.every((e) => e.supersetGroup === 1)).toBe(true)
  })

  it("is a no-op for a non-grouped card", () => {
    const exs = [mk("a"), mk("b"), mk("c")]
    const result = splitOnDragOut(exs, "b")
    expect(result.every((e) => e.supersetGroup === null)).toBe(true)
  })
})

describe("joinGroupByPosition", () => {
  it("joins the group when dropped between two members of the same group", () => {
    // Group 2 = [a, b]; user dragged x between them: [a, x, b]
    const exs = [mk("a", 2), mk("x"), mk("b", 2)]
    const result = joinGroupByPosition(exs, "x")
    expect(result.find((e) => e.uid === "x")?.supersetGroup).toBe(2)
  })

  it("does nothing when the card is between two non-group cards", () => {
    const exs = [mk("a"), mk("x"), mk("b")]
    const result = joinGroupByPosition(exs, "x")
    expect(result.find((e) => e.uid === "x")?.supersetGroup).toBe(null)
  })

  it("does nothing when the neighbors belong to different groups", () => {
    const exs = [mk("a", 1), mk("x"), mk("b", 2)]
    const result = joinGroupByPosition(exs, "x")
    expect(result.find((e) => e.uid === "x")?.supersetGroup).toBe(null)
  })

  it("when card is between members of group B and was in group A, transfers", () => {
    // Group 1 = [a, b]; group 2 = [c, d]. Drag b between c and d: [a, c, b, d]
    const exs = [mk("a", 1), mk("c", 2), mk("b", 1), mk("d", 2)]
    const result = joinGroupByPosition(exs, "b")
    expect(result.find((e) => e.uid === "b")?.supersetGroup).toBe(2)
  })
})
```

- [ ] **Step 2: Run, verify failure**

```
pnpm -C packages/web test superset-ops -- --run
```

Expected: FAIL ("splitOnDragOut is not defined").

- [ ] **Step 3: Implement both functions**

Append to `superset-ops.ts`:

```ts
/**
 * Called after a drag-end when the dragged card was previously in a group.
 * If the card's new position is no longer between members of its old group,
 * remove it from the group (and dissolve if only 1 member remains).
 */
export function splitOnDragOut<E extends Sparse & { uid: string }>(
  exercises: ReadonlyArray<E>,
  draggedUid: string,
): E[] {
  const draggedIdx = exercises.findIndex((e) => e.uid === draggedUid)
  if (draggedIdx < 0) return [...exercises]
  const dragged = exercises[draggedIdx]
  if (dragged.supersetGroup == null) return [...exercises]
  const groupId = dragged.supersetGroup

  // The card is "in its group" iff there is at least one other member of the
  // same group both at lower-or-equal index AND at higher-or-equal index — i.e.
  // it is within the contiguous span of group members.
  let hasAbove = false
  let hasBelow = false
  for (let i = 0; i < exercises.length; i++) {
    const ex = exercises[i]
    if (ex.uid === draggedUid) continue
    if (ex.supersetGroup !== groupId) continue
    if (i < draggedIdx) hasAbove = true
    if (i > draggedIdx) hasBelow = true
  }

  // Inside the contiguous span = at least one member on each side, OR card is
  // at one edge of the span (adjacent to a member with nothing else in between).
  // Simpler rule: card stays if its immediate neighbor (above OR below) is a member.
  const above = draggedIdx > 0 ? exercises[draggedIdx - 1] : null
  const below = draggedIdx < exercises.length - 1 ? exercises[draggedIdx + 1] : null
  const adjacentMember =
    (above && above.supersetGroup === groupId) ||
    (below && below.supersetGroup === groupId)

  if (adjacentMember) return [...exercises]

  // Otherwise, leave the group.
  return ungroupExercise(exercises, draggedUid)
}

/**
 * Called after a drag-end when the dragged card is between two cards belonging
 * to the same group (other than the dragged card itself). If so, the dragged
 * card joins that group.
 */
export function joinGroupByPosition<E extends Sparse & { uid: string }>(
  exercises: ReadonlyArray<E>,
  draggedUid: string,
): E[] {
  const idx = exercises.findIndex((e) => e.uid === draggedUid)
  if (idx <= 0 || idx >= exercises.length - 1) return [...exercises]
  const above = exercises[idx - 1]
  const below = exercises[idx + 1]
  if (
    above.supersetGroup != null &&
    above.supersetGroup === below.supersetGroup &&
    exercises[idx].supersetGroup !== above.supersetGroup
  ) {
    const targetGroup = above.supersetGroup
    const sourceGroup = exercises[idx].supersetGroup
    let result = exercises.map((e) =>
      e.uid === draggedUid ? { ...e, supersetGroup: targetGroup } : e,
    )
    // If the dragged card was previously in a group, that source group may now
    // have only one member left — dissolve if so.
    if (sourceGroup != null) {
      const remaining = result.filter((e) => e.supersetGroup === sourceGroup)
      if (remaining.length < 2) {
        result = result.map((e) =>
          e.supersetGroup === sourceGroup ? { ...e, supersetGroup: null } : e,
        )
      }
    }
    return result
  }
  return [...exercises]
}
```

- [ ] **Step 4: Run, verify pass**

```
pnpm -C packages/web test superset-ops -- --run
```

Expected: PASS — all 24 tests green.

- [ ] **Step 5: Commit**

```
git add packages/web/src/components/workout/workout-builder/superset-ops.ts packages/web/src/components/workout/workout-builder/__tests__/superset-ops.test.ts
git commit -m "feat(workout): add drag-adjacency rules (splitOnDragOut, joinGroupByPosition) (refs #14)"
```

---

## Task 10: Refactor `WorkoutBuilder` — replace counter with `assignGroupId`

**Files:**
- Modify: `packages/web/src/components/workout/workout-builder/index.tsx`

- [ ] **Step 1: Remove the broken counter state**

In `packages/web/src/components/workout/workout-builder/index.tsx`, find and delete these two lines:

```ts
  // ── Batch mode state ──
  const [nextSupersetGroup, setNextSupersetGroup] = useState(1)
```

(Lines ~132–133)

- [ ] **Step 2: Import the new ops**

Near the existing local-folder imports (around line 65–67), add:

```ts
import { assignGroupId, commitGroup, editGroup, ungroupExercise, splitOnDragOut, joinGroupByPosition } from "./superset-ops"
```

- [ ] **Step 3: Add selection-mode state and helpers**

Add right where `nextSupersetGroup` used to be:

```ts
  // ── Selection mode (creating/editing a superset) ──
  type SelectionMode =
    | { kind: "create"; seedUid: string; selectedUids: string[] }
    | { kind: "edit"; groupId: number; selectedUids: string[] }
    | null
  const [selectionMode, setSelectionMode] = useState<SelectionMode>(null)

  function enterCreateMode(seedUid: string) {
    setSelectionMode({ kind: "create", seedUid, selectedUids: [seedUid] })
  }

  function enterEditMode(groupId: number) {
    const members = methods
      .getValues("exercises")
      .filter((e) => e.supersetGroup === groupId)
      .map((e) => e.uid)
    setSelectionMode({ kind: "edit", groupId, selectedUids: members })
  }

  function toggleSelection(uid: string) {
    setSelectionMode((m) => {
      if (!m) return m
      if (m.kind === "create" && uid === m.seedUid) return m // can't deselect seed
      const has = m.selectedUids.includes(uid)
      const next = has
        ? m.selectedUids.filter((u) => u !== uid)
        : [...m.selectedUids, uid]
      return { ...m, selectedUids: next }
    })
  }

  function exitSelectionMode() {
    setSelectionMode(null)
  }

  function commitSelectionMode() {
    if (!selectionMode) return
    const exs = methods.getValues("exercises")
    let next
    if (selectionMode.kind === "create") {
      const memberUids = selectionMode.selectedUids.filter((u) => u !== selectionMode.seedUid)
      next = commitGroup(exs, selectionMode.seedUid, memberUids)
      toast(`Grouped ${selectionMode.selectedUids.length} exercises into superset`, "success")
    } else {
      next = editGroup(exs, selectionMode.groupId, selectionMode.selectedUids)
      toast("Superset updated", "success")
    }
    setValue("exercises", next, { shouldDirty: true })
    setSelectionMode(null)
  }
```

- [ ] **Step 4: Replace the old `toggleSuperset` function**

Find this block (lines ~404–414):

```ts
  function toggleSuperset(index: number) {
    const current = watch(`exercises.${index}`)
    if (current.supersetGroup !== null) {
      setValue(`exercises.${index}.supersetGroup`, null, { shouldDirty: true })
    } else {
      setValue(`exercises.${index}.supersetGroup`, nextSupersetGroup, {
        shouldDirty: true,
      })
      setNextSupersetGroup((g) => g + 1)
    }
  }
```

Replace with:

```ts
  function toggleSuperset(index: number) {
    const current = watch(`exercises.${index}`)
    if (current.supersetGroup !== null) {
      enterEditMode(current.supersetGroup)
    } else {
      enterCreateMode(current.uid)
    }
  }
```

- [ ] **Step 5: Type-check**

```
pnpm -C packages/web typecheck
```

Expected: clean.

- [ ] **Step 6: Run existing tests**

```
pnpm -C packages/web test -- --run
```

Expected: all previously-passing tests still pass (no UI test exists for the toggle today, so no regressions to worry about here).

- [ ] **Step 7: Commit**

```
git add packages/web/src/components/workout/workout-builder/index.tsx
git commit -m "refactor(workout-builder): replace broken counter with assignGroupId + selectionMode state (refs #14)"
```

---

## Task 11: Pass `selectionMode` to `BatchExerciseCard` + add the prop

**Files:**
- Modify: `packages/web/src/components/workout/workout-builder/index.tsx`
- Modify: `packages/web/src/components/workout/workout-builder/exercise-card.tsx`

- [ ] **Step 1: Extend `BatchExerciseCard` props and add visual treatment**

In `exercise-card.tsx`, add to the `BatchExerciseCard` prop type (lines ~44–58):

```ts
export function BatchExerciseCard({
  index,
  item,
  onRemove,
  onDuplicate,
  onToggleSuperset,
  defaultToPercent = false,
  selectionMode,
  onToggleSelection,
}: {
  index: number
  item: WorkoutBuilderFormData["exercises"][number]
  onRemove: () => void
  onDuplicate: () => void
  onToggleSuperset: () => void
  defaultToPercent?: boolean
  selectionMode?: {
    kind: "create" | "edit"
    activeGroupId: number | null  // group being edited; null in create mode
    isSelected: boolean
    isSeed: boolean
    isDisabledOtherGroup: boolean
  } | null
  onToggleSelection?: () => void
}) {
```

Inside the component, modify the root div to react to selection state. Find:

```tsx
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "rounded-xl border border-border bg-card transition-shadow",
        isDragging && "shadow-xl opacity-80 z-50",
        item.supersetGroup !== null &&
          `border-l-4 ${supersetColors[((item.supersetGroup ?? 1) - 1) % supersetColors.length]}`,
      )}
    >
```

Replace with:

```tsx
    <div
      ref={setNodeRef}
      style={style}
      onClick={
        selectionMode && !selectionMode.isDisabledOtherGroup && onToggleSelection
          ? (e) => {
              // Don't fire on buttons inside the card
              if ((e.target as HTMLElement).closest("button,input,textarea")) return
              onToggleSelection()
            }
          : undefined
      }
      className={cn(
        "relative rounded-xl border border-border bg-card transition-shadow",
        isDragging && "shadow-xl opacity-80 z-50",
        item.supersetGroup !== null &&
          `border-l-4 ${supersetColors[((item.supersetGroup ?? 1) - 1) % supersetColors.length]}`,
        selectionMode && selectionMode.isSelected && "ring-2 ring-primary bg-primary/5",
        selectionMode && selectionMode.isDisabledOtherGroup && "opacity-40 pointer-events-none",
        selectionMode && "cursor-pointer",
      )}
    >
      {selectionMode && (
        <div className="absolute right-3 top-3 z-10">
          {selectionMode.isSelected ? (
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Check className="h-4 w-4" />
            </div>
          ) : (
            <div className="h-6 w-6 rounded-full border-2 border-muted-foreground/40" />
          )}
        </div>
      )}
```

Then wrap the existing card content. To make the selection overlay position correctly, also ensure the root has `relative` in its classes (add `"relative"` to the cn() class list).

Also import `Check`:

```ts
import { Check } from "lucide-react"
```

(or extend the existing lucide import block; verify `Check` isn't already imported).

- [ ] **Step 1.5: Add a letter badge to `BatchExerciseCard` for grouped cards (new visual element)**

`BatchExerciseCard` currently shows the colored left border for grouped cards but no letter badge — only `LiveExerciseCard` renders the `A/B/C` badge. Add the badge to `BatchExerciseCard` so it matches and provides a tap target for entering edit mode.

Find the card's header block that renders the exercise name (search for `<h4 className="font-semibold">{item.exerciseName}</h4>` around line 105). Replace that whole `<div className="flex-1">` block with:

```tsx
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h4 className="font-semibold">{item.exerciseName}</h4>
            {item.supersetGroup != null && !selectionMode && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onToggleSuperset()
                }}
                className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary transition-colors hover:bg-primary/20"
                title="Edit superset"
                aria-label="Edit superset"
              >
                {String.fromCharCode(64 + ((((item.supersetGroup - 1) % 26) + 26) % 26 + 1))}
              </button>
            )}
          </div>
          <span className="text-xs text-muted-foreground capitalize">
            {item.equipment}
            {item.sets && (
              <span className="ml-1.5 text-muted-foreground/70">
                · {item.sets.length} {item.sets.length === 1 ? "set" : "sets"}
              </span>
            )}
          </span>
        </div>
```

> The `((((item.supersetGroup - 1) % 26) + 26) % 26 + 1)` normalization handles groupIds > 26 by cycling A–Z. Future enhancement (out of scope): proper `AA/AB` two-letter rendering past 26.

The badge's `onClick` calls `onToggleSuperset()`, which (per Task 10's refactor) routes to `enterEditMode` when `supersetGroup != null` — the badge is now a second tap target for entering edit mode alongside the existing Link2 icon.

- [ ] **Step 2: Suppress card actions while in selection mode**

In the same component, find the batch toolbar block (the one wrapped in `caps.showBatchToolbar &&`). Wrap the entire `<div className="flex gap-1">` in a `!selectionMode &&` guard:

```tsx
        {caps.showBatchToolbar && !selectionMode && (
          <div className="flex gap-1">
            ...
          </div>
        )}
```

Also suppress the drag handle while in mode by adding `&& !selectionMode` to its guard:

```tsx
        {caps.showCardDragHandle && !selectionMode && (
          <button ...>
            <GripVertical className="h-5 w-5" />
          </button>
        )}
```

- [ ] **Step 3: Wire `selectionMode` from `WorkoutBuilder` to each `BatchExerciseCard`**

In `index.tsx`, find the `<BatchExerciseCard>` render block (around line 622–632) and modify the props:

```tsx
                  {fields.map((field, index) => {
                    const watched = watchedExercises[index] ?? field
                    const cardSelectionMode = selectionMode
                      ? {
                          kind: selectionMode.kind,
                          activeGroupId:
                            selectionMode.kind === "edit" ? selectionMode.groupId : null,
                          isSelected: selectionMode.selectedUids.includes(watched.uid),
                          isSeed:
                            selectionMode.kind === "create" &&
                            selectionMode.seedUid === watched.uid,
                          isDisabledOtherGroup:
                            watched.supersetGroup != null &&
                            (selectionMode.kind === "create" ||
                              (selectionMode.kind === "edit" &&
                                watched.supersetGroup !== selectionMode.groupId)),
                        }
                      : null
                    return (
                      <BatchExerciseCard
                        key={field.id}
                        index={index}
                        item={watched}
                        onRemove={() => remove(index)}
                        onDuplicate={() => duplicateExercise(index)}
                        onToggleSuperset={() => toggleSuperset(index)}
                        defaultToPercent={defaultToPercent}
                        selectionMode={cardSelectionMode}
                        onToggleSelection={
                          cardSelectionMode && !cardSelectionMode.isDisabledOtherGroup
                            ? () => {
                                if (cardSelectionMode.isDisabledOtherGroup) {
                                  toast("Already in another superset — ungroup first", "error")
                                  return
                                }
                                toggleSelection(watched.uid)
                              }
                            : undefined
                        }
                      />
                    )
                  })}
```

- [ ] **Step 4: Type-check**

```
pnpm -C packages/web typecheck
```

Expected: clean.

- [ ] **Step 5: Smoke-build**

```
pnpm -C packages/web build
```

Expected: build succeeds. (UI changes don't have automated tests at this layer — E2E covers them in later tasks.)

- [ ] **Step 6: Commit**

```
git add packages/web/src/components/workout/workout-builder/exercise-card.tsx packages/web/src/components/workout/workout-builder/index.tsx
git commit -m "feat(workout-builder): wire selectionMode prop to BatchExerciseCard (refs #14)"
```

---

## Task 12: Build the SelectionMode banner

**Files:**
- Create: `packages/web/src/components/workout/workout-builder/selection-mode-banner.tsx`
- Modify: `packages/web/src/components/workout/workout-builder/index.tsx`

- [ ] **Step 1: Create the banner component**

Create `packages/web/src/components/workout/workout-builder/selection-mode-banner.tsx`:

```tsx
import { X } from "lucide-react"

export function SelectionModeBanner({
  count,
  mode,
  onCancel,
}: {
  count: number
  mode: "create" | "edit"
  onCancel: () => void
}) {
  return (
    <div className="sticky top-0 z-20 -mx-4 mb-3 flex items-center justify-between gap-3 border-b border-primary/30 bg-primary/10 px-4 py-2 backdrop-blur-sm md:-mx-6 md:px-6">
      <div className="text-sm font-medium text-primary">
        {mode === "create" ? "Building superset" : "Editing superset"}
        <span className="ml-2 text-primary/70">· {count} selected</span>
      </div>
      <button
        type="button"
        onClick={onCancel}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-primary transition-colors hover:bg-primary/10"
        aria-label="Cancel selection"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
```

- [ ] **Step 2: Render it in `WorkoutBuilder` batch render**

In `index.tsx`, in the batch-mode return block (the big `<FormProvider>` ... `</FormProvider>` block, around line 537), insert right after the opening `<FormProvider>` `<div>`:

```tsx
            {selectionMode && (
              <SelectionModeBanner
                count={selectionMode.selectedUids.length}
                mode={selectionMode.kind}
                onCancel={exitSelectionMode}
              />
            )}
```

Then add the import at the top of the file:

```ts
import { SelectionModeBanner } from "./selection-mode-banner"
```

- [ ] **Step 3: Type-check + build**

```
pnpm -C packages/web typecheck
pnpm -C packages/web build
```

Expected: clean.

- [ ] **Step 4: Commit**

```
git add packages/web/src/components/workout/workout-builder/selection-mode-banner.tsx packages/web/src/components/workout/workout-builder/index.tsx
git commit -m "feat(workout-builder): add SelectionModeBanner (refs #14)"
```

---

## Task 13: Build the SelectionMode action bar (mobile sticky / desktop header)

**Files:**
- Create: `packages/web/src/components/workout/workout-builder/selection-mode-action-bar.tsx`
- Modify: `packages/web/src/components/workout/workout-builder/index.tsx`

- [ ] **Step 1: Create the action bar component**

Create `packages/web/src/components/workout/workout-builder/selection-mode-action-bar.tsx`:

```tsx
import { cn } from "@/lib/utils"

type Props = {
  count: number
  mode: "create" | "edit"
  isMobile: boolean
  onCancel: () => void
  onCommit: () => void
}

export function SelectionModeActionBar({ count, mode, isMobile, onCancel, onCommit }: Props) {
  const canCommit = count >= 2
  const showUngroup = mode === "edit" && count <= 1
  const cta = showUngroup
    ? "Ungroup"
    : mode === "edit"
      ? "Save changes"
      : "Group as superset"

  return (
    <div
      className={cn(
        "z-30 flex gap-3 border-border bg-card/95 backdrop-blur",
        isMobile
          ? "fixed inset-x-0 bottom-0 border-t px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          : "sticky top-0 mt-3 rounded-xl border px-3 py-2",
      )}
    >
      <button
        type="button"
        onClick={onCancel}
        className="flex h-11 flex-1 items-center justify-center rounded-xl border border-border bg-secondary font-medium text-foreground transition-colors hover:bg-secondary/80"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={onCommit}
        disabled={!canCommit && !showUngroup}
        className={cn(
          "flex h-11 flex-1 items-center justify-center rounded-xl font-semibold transition-colors",
          showUngroup
            ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
            : "bg-primary text-primary-foreground hover:bg-primary/90",
          !canCommit && !showUngroup && "opacity-50",
        )}
      >
        {cta}
      </button>
    </div>
  )
}
```

- [ ] **Step 2: Wire commit to handle the `Ungroup` case**

In `index.tsx`, modify `commitSelectionMode` to handle ungrouping when an edit-mode commit fires with selectedUids ≤ 1:

```ts
  function commitSelectionMode() {
    if (!selectionMode) return
    const exs = methods.getValues("exercises")
    let next
    if (selectionMode.kind === "create") {
      const memberUids = selectionMode.selectedUids.filter((u) => u !== selectionMode.seedUid)
      next = commitGroup(exs, selectionMode.seedUid, memberUids)
      toast(`Grouped ${selectionMode.selectedUids.length} exercises into superset`, "success")
    } else {
      next = editGroup(exs, selectionMode.groupId, selectionMode.selectedUids)
      if (selectionMode.selectedUids.length < 2) {
        toast("Superset dissolved", "success")
      } else {
        toast("Superset updated", "success")
      }
    }
    setValue("exercises", next, { shouldDirty: true })
    setSelectionMode(null)
  }
```

- [ ] **Step 3: Render the action bar**

In `index.tsx`'s batch render block, immediately before the closing `</form>` (just before line ~695 where the `</form>` lives — find it after the Discard Draft button), add:

```tsx
            {selectionMode && (
              <SelectionModeActionBar
                count={selectionMode.selectedUids.length}
                mode={selectionMode.kind}
                isMobile={isMobile}
                onCancel={exitSelectionMode}
                onCommit={commitSelectionMode}
              />
            )}
```

Add the import:

```ts
import { SelectionModeActionBar } from "./selection-mode-action-bar"
```

- [ ] **Step 4: Pad the form bottom on mobile while in selection mode**

To prevent the sticky bottom bar from covering the bottom of the list on mobile, modify the container div in the batch render. Find:

```tsx
        <div className={isEmbedded ? "p-4 space-y-4" : "mx-auto max-w-3xl p-4 md:p-6"}>
```

Change to:

```tsx
        <div className={cn(
          isEmbedded ? "p-4 space-y-4" : "mx-auto max-w-3xl p-4 md:p-6",
          selectionMode && isMobile && "pb-24",
        )}>
```

- [ ] **Step 5: Type-check + build**

```
pnpm -C packages/web typecheck
pnpm -C packages/web build
```

Expected: clean.

- [ ] **Step 6: Commit**

```
git add packages/web/src/components/workout/workout-builder/selection-mode-action-bar.tsx packages/web/src/components/workout/workout-builder/index.tsx
git commit -m "feat(workout-builder): add SelectionModeActionBar (refs #14)"
```

---

## Task 14: Wire batch drag-end with split/join rules

**Files:**
- Modify: `packages/web/src/components/workout/workout-builder/index.tsx`

- [ ] **Step 1: Update `handleBatchDragEnd`**

Find `handleBatchDragEnd` (around line 349–356):

```ts
  function handleBatchDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (over && active.id !== over.id) {
      const oldIndex = fields.findIndex((f) => f.uid === active.id)
      const newIndex = fields.findIndex((f) => f.uid === over.id)
      move(oldIndex, newIndex)
    }
  }
```

Replace with:

```ts
  function handleBatchDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = fields.findIndex((f) => f.uid === active.id)
    const newIndex = fields.findIndex((f) => f.uid === over.id)
    if (oldIndex < 0 || newIndex < 0) return

    // 1. Reorder the array.
    move(oldIndex, newIndex)

    // 2. Apply group-adjacency rules on the new order.
    const exs = methods.getValues("exercises")
    const draggedUid = String(active.id)
    let next = splitOnDragOut(exs, draggedUid)
    next = joinGroupByPosition(next, draggedUid)

    // 3. Only write back if a group field actually changed (avoid spurious dirty flag).
    const changed = next.some((e, i) => e.supersetGroup !== exs[i]?.supersetGroup)
    if (changed) {
      setValue("exercises", next, { shouldDirty: true })
    }
  }
```

- [ ] **Step 2: Type-check + build**

```
pnpm -C packages/web typecheck
pnpm -C packages/web build
```

Expected: clean.

- [ ] **Step 3: Commit**

```
git add packages/web/src/components/workout/workout-builder/index.tsx
git commit -m "feat(workout-builder): apply split/join group rules on drag-end (refs #14)"
```

---

## Task 15: Wire picker auto-join while in selection mode

**Files:**
- Modify: `packages/web/src/components/workout/workout-builder/index.tsx`

- [ ] **Step 1: Modify `addExercise` to auto-select while in mode**

Find `addExercise` (around line 332–347):

```ts
  function addExercise(exercise: Exercise) {
    append({
      uid: uuid(),
      exerciseId: exercise.id,
      ...
    })
    setShowExercisePicker(false)
    setSearchQuery("")
  }
```

Replace with:

```ts
  function addExercise(exercise: Exercise) {
    const newUid = uuid()
    append({
      uid: newUid,
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      equipment: exercise.equipment,
      isBodyweight: exercise.isBodyweight ?? false,
      order: fields.length,
      restSeconds: 90,
      supersetGroup: null,
      notes: "",
      sets: makeDefaultSets(3, defaultToPercent),
    })
    // If in selection mode, auto-add the new card to the selection.
    if (selectionMode) {
      setSelectionMode((m) => (m ? { ...m, selectedUids: [...m.selectedUids, newUid] } : m))
      // Don't close the picker — let the user add more if they want.
    } else {
      setShowExercisePicker(false)
      setSearchQuery("")
    }
  }
```

- [ ] **Step 2: Type-check + build**

```
pnpm -C packages/web typecheck
pnpm -C packages/web build
```

Expected: clean.

- [ ] **Step 3: Commit**

```
git add packages/web/src/components/workout/workout-builder/index.tsx
git commit -m "feat(workout-builder): picker auto-joins new exercises into active selection (refs #14)"
```

---

## Task 16: Build the SupersetBracket overlay

**Files:**
- Create: `packages/web/src/components/workout/workout-builder/superset-bracket.tsx`
- Modify: `packages/web/src/components/workout/workout-builder/index.tsx`

The bracket is a thin colored vertical bar drawn behind the left edge of all contiguous group members, with rounded top/bottom corners on the first/last member. It complements the existing per-card left border by making the *unit* visually explicit.

- [ ] **Step 1: Create the bracket component**

Create `packages/web/src/components/workout/workout-builder/superset-bracket.tsx`:

```tsx
import { useEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"
import { supersetColors } from "../constants"

// Translate the tailwind `border-l-blue-500` class names from supersetColors
// into a `bg-blue-500` equivalent for the bracket fill.
function bracketColor(groupId: number): string {
  const cls = supersetColors[(groupId - 1) % supersetColors.length]
  return cls.replace("border-l-", "bg-")
}

/**
 * Renders a single bracket overlay for one contiguous group.
 * Positions itself absolutely inside a containing `relative` parent that wraps
 * the entire exercise list. Reads layout off DOM nodes by their data attribute.
 */
export function SupersetBracket({
  groupId,
  memberUids,
  containerRef,
}: {
  groupId: number
  memberUids: string[]
  containerRef: React.RefObject<HTMLDivElement | null>
}) {
  const [box, setBox] = useState<{ top: number; height: number } | null>(null)
  const observer = useRef<ResizeObserver | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container || memberUids.length === 0) return

    function measure() {
      const container = containerRef.current
      if (!container) return
      const firstEl = container.querySelector<HTMLElement>(
        `[data-card-uid="${memberUids[0]}"]`,
      )
      const lastEl = container.querySelector<HTMLElement>(
        `[data-card-uid="${memberUids[memberUids.length - 1]}"]`,
      )
      if (!firstEl || !lastEl) {
        setBox(null)
        return
      }
      const cRect = container.getBoundingClientRect()
      const fRect = firstEl.getBoundingClientRect()
      const lRect = lastEl.getBoundingClientRect()
      setBox({
        top: fRect.top - cRect.top,
        height: lRect.bottom - fRect.top,
      })
    }

    measure()
    observer.current = new ResizeObserver(measure)
    observer.current.observe(container)
    for (const uid of memberUids) {
      const el = container.querySelector(`[data-card-uid="${uid}"]`)
      if (el) observer.current.observe(el)
    }
    return () => {
      observer.current?.disconnect()
      observer.current = null
    }
  }, [containerRef, memberUids])

  if (!box) return null

  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute left-0 w-1 rounded-full",
        bracketColor(groupId),
      )}
      style={{ top: box.top, height: box.height }}
    />
  )
}
```

- [ ] **Step 2: Add `data-card-uid` to `BatchExerciseCard`**

In `exercise-card.tsx`, on the root `<div ref={setNodeRef}>` of `BatchExerciseCard`, add `data-card-uid={item.uid}`:

```tsx
    <div
      ref={setNodeRef}
      style={style}
      data-card-uid={item.uid}
      onClick={...}
      className={...}
    >
```

- [ ] **Step 3: Render the brackets in `WorkoutBuilder`**

In `index.tsx`, in the batch render block, change the `<DndContext>` block to wrap its children in a `relative` container with a ref, and compute the groups from `watchedExercises`:

Find:

```tsx
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleBatchDragEnd}
              >
                <SortableContext
                  items={fields.map((f) => f.uid)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="space-y-3">
                    {fields.map((field, index) => {
                      ...
                    })}
                  </div>
                </SortableContext>
              </DndContext>
```

Replace with:

```tsx
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleBatchDragEnd}
              >
                <SortableContext
                  items={fields.map((f) => f.uid)}
                  strategy={verticalListSortingStrategy}
                >
                  <div ref={exerciseListRef} className="relative space-y-3">
                    {(() => {
                      // Compute contiguous groups from current order.
                      const groups: Record<number, string[]> = {}
                      for (const ex of watchedExercises ?? []) {
                        if (ex.supersetGroup != null) {
                          ;(groups[ex.supersetGroup] ||= []).push(ex.uid)
                        }
                      }
                      return Object.entries(groups).map(([id, uids]) => (
                        <SupersetBracket
                          key={id}
                          groupId={Number(id)}
                          memberUids={uids}
                          containerRef={exerciseListRef}
                        />
                      ))
                    })()}
                    {fields.map((field, index) => {
                      ...
                    })}
                  </div>
                </SortableContext>
              </DndContext>
```

Then add the ref near the other useState calls (right after `selectionMode`):

```ts
  const exerciseListRef = useRef<HTMLDivElement | null>(null)
```

Note: `useRef` may already be imported via `useState, useEffect, useRef` at the top — verify and extend the existing import as needed.

Add the import:

```ts
import { SupersetBracket } from "./superset-bracket"
```

- [ ] **Step 4: Type-check + build**

```
pnpm -C packages/web typecheck
pnpm -C packages/web build
```

Expected: clean.

- [ ] **Step 5: Commit**

```
git add packages/web/src/components/workout/workout-builder/superset-bracket.tsx packages/web/src/components/workout/workout-builder/exercise-card.tsx packages/web/src/components/workout/workout-builder/index.tsx
git commit -m "feat(workout-builder): add SupersetBracket overlay for group visualization (refs #14)"
```

---

## Task 17: Add `showSkipAction` capability flag

**Files:**
- Modify: `packages/web/src/components/workout/workout-builder/capabilities.ts`

- [ ] **Step 1: Add the new flag to `SetRowCapabilities`**

In `capabilities.ts`, modify the `SetRowCapabilities` type:

```ts
export type SetRowCapabilities = {
  /** Show a numeric weight input (false for bodyweight exercises). */
  showWeight: boolean
  /** Show the `%` toggle button that flips weight ↔ prescribedPct1rm. Coach/template-side authoring only. */
  showPrescribedToggle: boolean
  /** Show the small read-only `75%` badge above the weight input. Live/completed display only. */
  showPrescribedBadge: boolean
  /** Use previous-set values as the input placeholder (desktop live) or as a ghost-button "fill" target (mobile live). */
  showPreviousHint: "placeholder" | "ghost-button" | "none"
  /** Show the green complete-set checkmark. */
  showCompleteCheck: boolean
  /** Show RPE picker. */
  showRpe: boolean
  /** Show a duration (seconds) input instead of reps when the exercise tracks duration. */
  showDuration: boolean
  /** Show per-set duplicate and remove buttons. */
  showRowActions: boolean
  /** Allow per-set drag-to-reorder. In live mode this is gated externally by `reorderMode`. */
  draggable: boolean
  /** Mobile layout (slimmer grid, ghost-button previous). */
  mobile: boolean
  /** Show a "Skip" button next to the row actions. Runtime/retrospective modes only. */
  showSkipAction: boolean
}
```

Then in `getSetRowCapabilities`:

```ts
export function getSetRowCapabilities(
  mode: BuilderMode,
  opts: { isBodyweight: boolean; trackDuration?: boolean; mobile?: boolean; reorderMode?: boolean },
): SetRowCapabilities {
  const isBatch = mode === "template" || mode === "planned" || mode === "log"
  const isLive = mode === "live"
  const isCompletedEdit = mode === "completed"
  const isLog = mode === "log"
  const mobile = !!opts.mobile

  return {
    showWeight: !opts.isBodyweight,
    showPrescribedToggle: isBatch,
    showPrescribedBadge: isLive || isCompletedEdit,
    showPreviousHint: isLive ? (mobile ? "ghost-button" : "placeholder") : "none",
    showCompleteCheck: isLive || isCompletedEdit,
    showRpe: true,
    showDuration: (isLive || isCompletedEdit) && !!opts.trackDuration,
    showRowActions: true,
    draggable: isBatch ? true : !!opts.reorderMode,
    mobile,
    showSkipAction: isLog || isLive || isCompletedEdit,
  }
}
```

- [ ] **Step 2: Type-check**

```
pnpm -C packages/web typecheck
```

Expected: clean.

- [ ] **Step 3: Commit**

```
git add packages/web/src/components/workout/workout-builder/capabilities.ts
git commit -m "feat(workout-builder): add showSkipAction capability flag (refs #14)"
```

---

## Task 18: Add Skip action to `SetRow`

**Files:**
- Modify: `packages/web/src/components/workout/workout-builder/set-row.tsx`
- Modify: `packages/web/src/components/workout/workout-builder/set-controller-types.ts`

- [ ] **Step 1: Add `onSkip` to the callback interface**

Open `packages/web/src/components/workout/workout-builder/set-controller-types.ts` (you'll need to read it first to match the existing type structure — the `SetCallbacks` type is what `SetRow` uses).

Add an `onSkip?: () => void` member to `SetCallbacks`. Example shape:

```ts
export type SetCallbacks = {
  onDraftChange(patch: Partial<SetValue>): void
  onCommit(): void
  // ...existing callbacks...
  onSkip?: () => void
}
```

Also add a `skipped: boolean` to `SetValue` if it isn't already there.

- [ ] **Step 2: Read the current `SetRow` actions cluster**

Open `packages/web/src/components/workout/workout-builder/set-row.tsx`. Find the duplicate + remove buttons at the end of the row (they live in the row actions area). The exact lines vary; locate the block by searching for `<Copy ` and `<X ` (or `<Trash` / `<X />`).

- [ ] **Step 3: Render the Skip button when the capability is on**

Right before the Duplicate button, add a Skip button gated by `capabilities.showSkipAction && !!callbacks.onSkip`:

```tsx
        {capabilities.showSkipAction && callbacks.onSkip && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => callbacks.onSkip!()}
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
              value.skipped
                ? "bg-muted-foreground/20 text-muted-foreground"
                : "text-muted-foreground hover:bg-secondary",
            )}
            title={value.skipped ? "Unskip set" : "Skip set"}
            aria-label={value.skipped ? "Unskip set" : "Skip set"}
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>
        )}
```

Import `SkipForward`:

```ts
import { SkipForward } from "lucide-react"
```

- [ ] **Step 4: Apply skipped visual to the row container**

Find the root `<div>` of the `SetRow` (the `grid items-center gap-1.5 ...` div near line 77). Extend its `cn(...)` class set to include a strikethrough/grey effect when skipped:

```tsx
      className={cn(
        "grid items-center gap-1.5 px-1 py-1 rounded-lg transition-colors",
        capabilities.draggable && "touch-none",
        gridCols,
        value.completed && (capabilities.mobile ? "bg-muted/50" : "bg-success/5"),
        value.skipped && "opacity-60 line-through",
        capabilities.draggable && sortable.isDragging && "z-50 opacity-50 bg-secondary",
      )}
```

- [ ] **Step 5: Type-check + build**

```
pnpm -C packages/web typecheck
pnpm -C packages/web build
```

Expected: clean.

- [ ] **Step 6: Commit**

```
git add packages/web/src/components/workout/workout-builder/set-row.tsx packages/web/src/components/workout/workout-builder/set-controller-types.ts
git commit -m "feat(workout-builder): add Skip action to SetRow under showSkipAction capability (refs #14)"
```

---

## Task 19: Wire `onSkip` from row controllers (live + log)

**Files:**
- Modify: the file(s) that construct `callbacks: SetCallbacks` for `SetRow`. Likely `packages/web/src/components/workout/workout-builder/set-rows-list.tsx` and any per-mode controller files (read the imports of `SetRow` to find them).

- [ ] **Step 1: Find the existing callbacks construction**

```
pnpm -C packages/web exec grep -rn "onCommit:" src/components/workout/workout-builder | head
```

(or use the `Grep` tool to find files that build `SetCallbacks` objects).

- [ ] **Step 2: For each call site, add an `onSkip` callback**

In the live-mode controller (the file that wires `SetCallbacks` for `LiveSetRowsList`), add:

```ts
const onSkip = async () => {
  await workout.updateSet.mutateAsync({
    setId: set.id,
    data: { skipped: !set.skipped, completed: !set.skipped ? true : set.completed },
  })
}
```

In the log-mode controller (where `BatchSetRowsList` builds its callbacks for the `log` builder mode), add the equivalent that updates the form value:

```ts
const onSkip = () => {
  setValue(
    `exercises.${exerciseIndex}.sets.${setIndex}.skipped`,
    !currentSet.skipped,
    { shouldDirty: true },
  )
}
```

Then pass `onSkip` into the `SetCallbacks` object passed to each `<SetRow>`.

- [ ] **Step 3: Add `skipped: z.boolean().default(false)` to `builderSetSchema`**

In `packages/web/src/lib/validators.ts`, modify `builderSetSchema` (lines ~80–88):

```ts
export const builderSetSchema = z.object({
  uid: z.string(),
  setNumber: z.number().min(1),
  setType: z.enum(SET_TYPES),
  weight: z.number().nullable(),
  reps: z.number().min(1).nullable(),
  rpe: z.number().min(1).max(10).nullable(),
  prescribedPct1rm: z.number().min(0).max(200).nullable(),
  skipped: z.boolean().default(false),
})
```

And update `makeDefaultSets` in `types.ts` to include the new field:

```ts
export function makeDefaultSets(count = 3, defaultToPercent = false) {
  return Array.from({ length: count }, (_, i) => ({
    uid: uuid(),
    setNumber: i + 1,
    setType: "working" as const,
    weight: null as number | null,
    reps: null as number | null,
    rpe: null as number | null,
    prescribedPct1rm: (defaultToPercent ? 75 : null) as number | null,
    skipped: false,
  }))
}
```

- [ ] **Step 4: Update the form-hydration paths to copy `skipped`**

In `WorkoutBuilder`, in the `useEffect` that hydrates the form from `existingData` (around line 226–243), add `skipped: (s as { skipped?: boolean }).skipped ?? false,` to each set object.

Similarly update `loadFromTemplate` (around line 382–397).

Also update the `saveMutation.mutationFn` exercise mapping (around line 262–268) to include `skipped: s.skipped` in the per-set payload.

- [ ] **Step 5: Type-check + build**

```
pnpm -C packages/web typecheck
pnpm -C packages/web build
```

Expected: clean.

- [ ] **Step 6: Commit**

```
git add packages/web/src/components/workout/workout-builder packages/web/src/lib/validators.ts
git commit -m "feat(workout-builder): wire onSkip into row controllers + persist skipped on sets (refs #14)"
```

---

## Task 20: E2E — create + commit a superset

**Files:**
- Create: `packages/web/tests/e2e/supersets-create.spec.ts`

> Verify the existing E2E setup before writing: `ls packages/web/tests/e2e/`. If E2E is set up under a different path (e.g., `playwright/`), use the existing location and patterns. Read one existing spec to match conventions for auth/setup.

- [ ] **Step 1: Write the failing E2E test**

Create `packages/web/tests/e2e/supersets-create.spec.ts`:

```ts
import { test, expect } from "@playwright/test"
import { signInAsTestUser, openTemplateBuilder } from "./helpers" // use whatever helpers your project has; adapt if names differ

test("create a 3-exercise superset via Selection Mode", async ({ page }) => {
  await signInAsTestUser(page)
  await openTemplateBuilder(page)

  // Add three exercises
  for (const name of ["Bench Press", "Bent Over Row", "Bicep Curl"]) {
    await page.getByRole("button", { name: /add exercise/i }).click()
    await page.getByRole("textbox", { name: /search/i }).fill(name)
    await page.getByRole("button", { name: name }).first().click()
  }

  // Tap link icon on first card → enter create mode
  const firstCard = page.locator('[data-card-uid]').first()
  await firstCard.getByTitle("Superset").click()

  // Mode banner visible
  await expect(page.getByText(/Building superset/)).toBeVisible()

  // Tap second + third card to add to selection
  const cards = page.locator('[data-card-uid]')
  await cards.nth(1).click()
  await cards.nth(2).click()

  // Mode banner now reads "3 selected"
  await expect(page.getByText(/3 selected/)).toBeVisible()

  // Commit
  await page.getByRole("button", { name: /Group as superset/ }).click()

  // Mode exits; all three cards have a colored left border
  await expect(page.getByText(/Building superset/)).toHaveCount(0)
  // Each card has the superset letter badge "A"
  await expect(page.getByText("A", { exact: true })).toHaveCount(3)
})
```

> If the project's E2E doesn't have `signInAsTestUser` / `openTemplateBuilder`, adapt by reading an existing spec file (e.g., one that creates a workout) and matching its setup style.

- [ ] **Step 2: Run, verify it fails initially or after the previous tasks**

```
pnpm -C packages/web exec playwright test supersets-create
```

If the project's prior baseline didn't have superset E2E, this is the first one and should PASS now (since Tasks 1–19 implemented the feature). If it fails, debug the assertion expectations to match actual rendered DOM (e.g., the badge text may be a span — adjust selector).

- [ ] **Step 3: Commit**

```
git add packages/web/tests/e2e/supersets-create.spec.ts
git commit -m "test(workout-builder): E2E for superset Selection Mode create flow (refs #14)"
```

---

## Task 21: E2E — edit + ungroup

**Files:**
- Create: `packages/web/tests/e2e/supersets-edit-ungroup.spec.ts`

- [ ] **Step 1: Write the test**

```ts
import { test, expect } from "@playwright/test"
import { signInAsTestUser, openTemplateBuilder } from "./helpers"

test("edit a superset: remove a member; ungroup when ≤1 remains", async ({ page }) => {
  await signInAsTestUser(page)
  await openTemplateBuilder(page)

  // Add three exercises (omitted for brevity — see supersets-create.spec.ts)
  // ... add Bench Press, Bent Over Row, Bicep Curl ...
  // ... create a superset of all three ...

  // Tap the badge / colored border on the second card to enter edit mode
  const cards = page.locator('[data-card-uid]')
  await cards.nth(1).getByText("A", { exact: true }).click()
  await expect(page.getByText(/Editing superset/)).toBeVisible()

  // Deselect the third card
  await cards.nth(2).click()
  await expect(page.getByText(/2 selected/)).toBeVisible()

  // Save changes
  await page.getByRole("button", { name: /Save changes/ }).click()
  // Now only 2 badges remain
  await expect(page.getByText("A", { exact: true })).toHaveCount(2)
  // Third card has no badge
  await expect(cards.nth(2).getByText("A", { exact: true })).toHaveCount(0)

  // Re-enter edit mode on first card's badge
  await cards.nth(0).getByText("A", { exact: true }).click()
  // Deselect the second card
  await cards.nth(1).click()
  // CTA reads "Ungroup"
  await expect(page.getByRole("button", { name: /Ungroup/ })).toBeVisible()
  await page.getByRole("button", { name: /Ungroup/ }).click()
  // No badges remain
  await expect(page.getByText("A", { exact: true })).toHaveCount(0)
})
```

- [ ] **Step 2: Run + commit**

```
pnpm -C packages/web exec playwright test supersets-edit-ungroup
git add packages/web/tests/e2e/supersets-edit-ungroup.spec.ts
git commit -m "test(workout-builder): E2E for edit + ungroup (refs #14)"
```

---

## Task 22: E2E — drag-out + drag-between joins

**Files:**
- Create: `packages/web/tests/e2e/supersets-drag.spec.ts`

- [ ] **Step 1: Write the test**

```ts
import { test, expect } from "@playwright/test"
import { signInAsTestUser, openTemplateBuilder } from "./helpers"

test("dragging a member out of the group ungroups it; dragging between members joins", async ({ page }) => {
  await signInAsTestUser(page)
  await openTemplateBuilder(page)

  // Setup: 4 exercises; group first two into a superset
  // ... (add Bench, Row, Curl, Press; create superset of Bench + Row) ...

  // Drag Row to position 4 (out of the group)
  const cards = page.locator('[data-card-uid]')
  const rowCard = cards.nth(1)
  const pressCard = cards.nth(3)
  await rowCard.dragTo(pressCard)

  // Row no longer has the badge; Bench (lone remaining) also lost it
  await expect(page.getByText("A", { exact: true })).toHaveCount(0)

  // Now create a new superset of Bench + Curl
  // ... create superset of cards 0 and 2 ...

  // After commit: list is [Bench(A), Curl(A), Row, Press]
  // Drag Row to between Bench and Curl (position 1)
  const benchCard = cards.nth(0)
  const curlCard = cards.nth(1)
  await rowCard.dragTo(curlCard) // dnd-kit dropping above the target
  // Row now in the group
  await expect(page.getByText("A", { exact: true })).toHaveCount(3)
})
```

> Drag interactions in Playwright sometimes require `dragTo` plus explicit mouse events for @dnd-kit. If the test is flaky, switch to manual mouse events (`mouse.down`, `mouse.move`, `mouse.up`) per @dnd-kit's Playwright examples.

- [ ] **Step 2: Run + commit**

```
pnpm -C packages/web exec playwright test supersets-drag
git add packages/web/tests/e2e/supersets-drag.spec.ts
git commit -m "test(workout-builder): E2E for drag adjacency rules (refs #14)"
```

---

## Task 23: E2E — picker auto-join while in selection mode

**Files:**
- Create: `packages/web/tests/e2e/supersets-picker-auto-join.spec.ts`

- [ ] **Step 1: Write the test**

```ts
import { test, expect } from "@playwright/test"
import { signInAsTestUser, openTemplateBuilder } from "./helpers"

test("picker auto-joins new exercises into the active selection", async ({ page }) => {
  await signInAsTestUser(page)
  await openTemplateBuilder(page)

  // Add Bench Press
  await page.getByRole("button", { name: /add exercise/i }).click()
  await page.getByRole("textbox", { name: /search/i }).fill("Bench Press")
  await page.getByRole("button", { name: "Bench Press" }).first().click()

  // Enter create mode on Bench
  await page.locator('[data-card-uid]').first().getByTitle("Superset").click()
  await expect(page.getByText(/Building superset/)).toBeVisible()

  // Add Bent Over Row from the picker (while still in selection mode)
  await page.getByRole("button", { name: /add exercise/i }).click()
  await page.getByRole("textbox", { name: /search/i }).fill("Bent Over Row")
  await page.getByRole("button", { name: "Bent Over Row" }).first().click()

  // Banner now reads "2 selected"
  await expect(page.getByText(/2 selected/)).toBeVisible()

  // Commit
  await page.getByRole("button", { name: /Group as superset/ }).click()
  await expect(page.getByText("A", { exact: true })).toHaveCount(2)
})
```

- [ ] **Step 2: Run + commit**

```
pnpm -C packages/web exec playwright test supersets-picker-auto-join
git add packages/web/tests/e2e/supersets-picker-auto-join.spec.ts
git commit -m "test(workout-builder): E2E for picker auto-join in selection mode (refs #14)"
```

---

## Task 24: E2E — skip a set persists across reload

**Files:**
- Create: `packages/web/tests/e2e/sets-skip.spec.ts`

- [ ] **Step 1: Write the test**

```ts
import { test, expect } from "@playwright/test"
import { signInAsTestUser, openLogBuilder } from "./helpers"

test("skip a set; skipped state persists across save+reload", async ({ page }) => {
  await signInAsTestUser(page)
  await openLogBuilder(page)

  // Add exercise + use the auto-generated 3 default sets
  await page.getByRole("button", { name: /add exercise/i }).click()
  await page.getByRole("textbox", { name: /search/i }).fill("Bench Press")
  await page.getByRole("button", { name: "Bench Press" }).first().click()

  // Skip set 2
  const setRows = page.locator('[data-set-row]')
  await setRows.nth(1).getByLabel(/Skip set/).click()

  // The row is now visually skipped (line-through)
  await expect(setRows.nth(1)).toHaveCSS("text-decoration-line", /line-through/)

  // Fill in name + log
  await page.getByLabel(/Workout Name/).fill("Test skip workout")
  await page.getByRole("button", { name: /Log Workout/ }).click()

  // Wait for redirect to workout detail; reload
  await page.waitForURL(/\/workout\//)
  await page.reload()

  // Skipped set is still rendered as skipped
  await expect(page.locator(":text('skipped')").or(page.locator('[data-skipped="true"]'))).toBeVisible()
})
```

Note: the assertion may need adjustment depending on how the completed-mode read-only card surfaces skipped state. If the spec doesn't render a "skipped" badge in completed mode, adjust to assert that the row remains skipped-styled.

- [ ] **Step 2: Run + commit**

```
pnpm -C packages/web exec playwright test sets-skip
git add packages/web/tests/e2e/sets-skip.spec.ts
git commit -m "test(workout-builder): E2E for skip-set persistence (refs #14)"
```

---

## Task 25: Final type-check, build, all tests

- [ ] **Step 1: Run all checks**

```
pnpm -C packages/api typecheck
pnpm -C packages/core typecheck
pnpm -C packages/web typecheck
pnpm -C packages/web build
pnpm -C packages/core test -- --run
pnpm -C packages/web test -- --run
pnpm -C packages/web exec playwright test
```

Expected: every step green.

- [ ] **Step 2: Update CHANGELOG.md**

Per project convention (memory: `feedback_changelog`), add an entry under the next version bump heading. Since this Ticket A is one feature, the entry can be:

```markdown
- Supersets: rebuilt authoring with Selection Mode (tap link/badge → select cards → commit). Adjacency-enforced grouping; drag-out ungroups, drag-between joins. Added per-set Skip action.
```

- [ ] **Step 3: Commit CHANGELOG + final cleanup**

```
git add CHANGELOG.md
git commit -m "chore(changelog): supersets authoring rebuild (refs #14)"
```

- [ ] **Step 4: Push and open the PR**

```
git push -u origin <branch-name>
"/c/Program Files/GitHub CLI/gh.exe" pr create --draft \
  --title "feat(workout-builder): supersets rebuild — Selection Mode authoring + skip action (#14)" \
  --body-file <(cat <<EOF
Closes #14.

## Summary
Rebuilds the supersets authoring experience and fixes the data-layer counter bug. Live runtime behavior (smart scrolling, auto-advance, edit-during-live) is in Ticket B (#52).

See spec: \`docs/superpowers/specs/2026-05-23-supersets-ux-design.md\` §1–§7.

## Highlights
- Selection Mode: tap link icon (seed) → tap other cards to add → \`Group as superset\`. Tap badge to edit; deselect to ≤1 to ungroup.
- Adjacency: members auto-arrange next to seed on commit; drag-out ungroups; drag-between joins.
- Picker auto-join: adding exercises while in selection mode auto-selects them.
- Visual: existing colored left border + letter badge, plus new SupersetBracket overlay.
- Skip action on sets (\`sets.skipped\` boolean), gated on log/live/completed modes.

## Test plan
- [x] Unit: \`assignGroupId\`, \`commitGroup\`, \`editGroup\`, \`ungroupExercise\`, \`splitOnDragOut\`, \`joinGroupByPosition\`
- [x] E2E: create/edit/ungroup, drag rules, picker auto-join, skip persistence
- [ ] Manual: walk through on mobile + desktop; verify bracket overlay renders cleanly across breakpoints

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
)
```

(Pause for user approval before this push step per the project's no-commit/push-without-approval rule.)

---

## Notes for the implementer

- **Pre-existing bugs**: issues #18 (save loop), #20 (unit display), #21 (Start button) live on the live-workout side. They are explicitly **out of scope** here; do not patch them in this PR.
- **Mobile schema path may differ** from the web pattern. Read `packages/mobile/lib/database.ts` first and adapt Task 4 to its actual API.
- **Sync layer is stubbed** in `packages/core/src/compat.ts` — `recordSyncChange` is currently a no-op. No sync whitelist update needed.
- **Bracket overlay z-index** may need tweaking against drag handle visuals. If you see flicker during drag, try a `z-0` on the bracket and `z-10` on the card.
- **The card content is wrapped in a `relative` container** for the checkmark overlay to absolute-position correctly. If you change that, the bracket and checkmark positioning may break.
- **The drag-end handler in Task 14 calls `move()` first then re-applies group rules.** Order matters — split/join logic must read the *post-move* array.
- **`watch()` returns stale values inside event handlers without re-rendering.** Where you need the current form state inside a handler (e.g., `commitSelectionMode`), use `methods.getValues("exercises")` instead.
- **F5 (double-tap commit) is NOT explicitly debounced in v1.** The action bar unmounts immediately after `setSelectionMode(null)`, and React batches the state update so a second click within the same event tick is a no-op. If you observe duplicate commits in the wild, promote this to a proper `useRef<boolean>` in-flight guard — see spec §7 F5.
