# Workout Blueprint/Instance Split Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split the overloaded `workouts` table into two: `workout_blueprints` (reusable definitions — user templates and program-source rows) and `workouts` (instances — planned/in-progress/completed sessions). Eliminate `status = "template"` so the `status` column means only what it says: where the workout is in its lifecycle.

**Architecture:** Two parallel sub-trees in the data model — `workout_blueprints → blueprint_exercises → blueprint_sets` for definitions, and the existing `workouts → workout_exercises → workout_sets` for instances. Instances carry `source_blueprint_id` (was `source_workout_id`) pointing back to the blueprint they were cloned from. Program slots (`program_workouts`) point at blueprints via `source_blueprint_id`. A boolean `is_program_source` on `workout_blueprints` distinguishes user-facing templates (`false`) from the rows that back program slots (`true`) so the templates list can filter them out trivially.

**Tech Stack:** Drizzle ORM + Postgres (Neon HTTP driver) on Cloudflare Workers. Vitest for tests. The migration is a single Drizzle migration file containing schema DDL + data move + cleanup, run via `drizzle-kit` against the live Neon database.

**Companion context:** This plan was driven by the discussion in chat on 2026-05-14 (search "Option B" in this codebase's git log around then) and the audit results stored in conversation. The canonical name for this pattern is "prototype" (in OOP) or "master/instance" (in data modeling); fitness apps universally implement it as separate tables.

---

## Pre-flight assumptions

1. **Working tree is clean.** All in-flight UX work (the inline-workout-builder drawer on `feat/coaching-program-calendar`) is already committed. If the working tree is dirty when you start, STOP and ask the user how to proceed.
2. **Branch.** A new branch `feat/workout-blueprint-split` has been created from `master` (or from the head of `feat/coaching-program-calendar` if that hasn't merged yet). Confirm with the user before starting Task 1.
3. **DB access.** The Neon dev branch is reachable via the credentials in `.env`/wrangler secrets. The plan runs the migration against that branch first; production migration is a separate step at the end.
4. **Sync server.** This plan does not touch `packages/sync-server`. The sync server only mirrors *instance* workouts to a local SQLite mirror; templates have always been server-only (verified by reading `packages/sync-server/src/` — if you find evidence to the contrary, STOP and flag).
5. **Mobile app.** Mobile reads `workouts` (instances) but does not currently create or edit templates. Changes are read-only fixes to status filters; no new screens.

---

## File Structure

### Create
- `packages/api/src/routes/blueprints.ts` — new CRUD endpoints for `/v1/blueprints` (eventually replaces `templates.ts`; ship both in parallel during this plan)
- `packages/core/src/dto/blueprint.dto.ts` — Zod schemas + TS types for blueprint, blueprint exercise, blueprint set
- `packages/web/src/lib/api/hooks/use-blueprints.ts` — TanStack hook (parallel to `use-templates.ts`)
- `packages/api/drizzle/0002_blueprint_split.sql` — generated migration (do not hand-edit unless drizzle-kit can't produce the data-move SQL)
- `packages/api/drizzle/0002_blueprint_split_data.sql` — hand-written data-move SQL invoked after the auto-generated schema migration (see Task 5)

### Modify (high-impact)
- `packages/api/src/db/schema.ts` — add three new tables; rename `source_workout_id` → `source_blueprint_id` on `workouts` and `program_workouts`; tighten `workouts.status` semantics
- `packages/api/src/routes/templates.ts` — point at `workout_blueprints WHERE is_program_source = false`
- `packages/api/src/routes/workouts.ts` — drop `"template"` from accepted statuses on create/update
- `packages/api/src/routes/coaching.ts` — create-program-workout writes a blueprint + program_workouts row; start-program-workout clones blueprint → workouts
- `packages/core/src/constants.ts` — `WORKOUT_STATUSES` becomes `["planned", "in_progress", "completed"]`
- `packages/core/src/dto/workout.dto.ts` — remove `"template"` from status enum
- `packages/web/src/components/workout/workout-builder/index.tsx` — `mode="template"` now drives blueprint endpoints, not workouts; remove `status: "template"` writes
- `packages/web/src/components/workout/template-picker-modal.tsx` — fetch via blueprint endpoint
- `packages/web/src/components/coaching/workout-builder-drawer/build-tab.tsx` — read `workout.sourceBlueprintId`
- `packages/web/src/lib/services.ts` — `api.templates.*` → `api.blueprints.*` (keep `api.templates` as a thin alias for one release)
- `packages/web/src/lib/api/types.ts` — new `BlueprintData`/`BlueprintListItem`; rename `sourceWorkoutId` → `sourceBlueprintId` on instance types
- `packages/web/src/lib/data-io/import/*` — imports go to instances (no change in destination, but verify no status="template" is sent)
- `packages/web/src/lib/data-io/export/json.ts` — replace `w.status !== "template"` filter with blueprint-aware logic
- `packages/web/src/lib/migration/importer.ts` — split: templates go to blueprints table, instances to workouts
- `packages/web/src/routes/_app/templates.$id.edit.tsx`, `.new.tsx`, `.tsx` — work against blueprints (still mounted at `/templates/*` URL)
- `packages/mobile/hooks/use-workouts.ts`, `use-templates.ts`, `use-workout.ts` — status writes drop `"template"`
- `packages/mobile/app/(tabs)/index.tsx` + `app/workout/history.tsx` + `app/workout/[id]/live.tsx` — verify status filters still work (no `"template"` references should exist)
- `packages/api/tests/api.test.ts`, `tests/coaching.test.ts` — update fixtures
- `packages/core/src/dto/__tests__/workout.dto.test.ts` — update enum cases
- `packages/web/src/lib/migration/__tests__/importer.test.ts` — update assertions

### Delete (after all references gone — final cleanup task)
- Nothing structurally removed during this plan. `templates.ts` route and `api.templates` client helper stay as aliases until a separate follow-up PR. This lets us deploy and roll back safely.

---

## Conventions to follow

- **TDD where practical:** Pure helpers (DTO validation, conflict-resolution column lists) get tests first. Schema migrations get pre/post assertions. UI changes are smoke-tested in the dev server.
- **Commit per task.** Don't batch.
- **Drizzle migrations are immutable once applied.** If you mess up a migration, write a new one to fix it — do not edit the old SQL.
- **No-op tasks if a path doesn't apply.** If you discover a file already in the right shape, mark the step done and move on — but note it in your commit message.
- **Skip `status = "template"` cleanup of stale tests until Phase 6.** Tests will fail in Phases 2–4 by design; that's expected.

---

## Phase 1 — Schema + DTOs (foundation)

### Task 1: Add new Drizzle tables to schema

**Files:**
- Modify: `packages/api/src/db/schema.ts`

- [ ] **Step 1: Add the three new tables**

Open `packages/api/src/db/schema.ts`. Find the existing `// ── Workouts ──` block (starts around line 76). Immediately AFTER `workoutSets` (the existing table that ends around line 130), insert:

```typescript
// ── Workout Blueprints (definitions — reusable templates + program-source rows) ──

export const workoutBlueprints = pgTable("workout_blueprints", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  notes: text("notes").notNull().default(""),
  workoutType: text("workout_type").notNull().default("strength"),
  isProgramSource: boolean("is_program_source").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_blueprints_user").on(t.userId),
  index("idx_blueprints_user_kind").on(t.userId, t.isProgramSource),
])

export const blueprintExercises = pgTable("blueprint_exercises", {
  id: text("id").primaryKey(),
  blueprintId: text("blueprint_id").notNull().references(() => workoutBlueprints.id, { onDelete: "cascade" }),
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
  index("idx_be_blueprint").on(t.blueprintId),
])

export const blueprintSets = pgTable("blueprint_sets", {
  id: text("id").primaryKey(),
  blueprintExerciseId: text("blueprint_exercise_id").notNull().references(() => blueprintExercises.id, { onDelete: "cascade" }),
  setNumber: integer("set_number").notNull(),
  setType: text("set_type").notNull().default("working"),
  weight: real("weight"),
  reps: integer("reps"),
  rpe: real("rpe"),
  rir: integer("rir"),
  isBodyweight: boolean("is_bodyweight").notNull().default(false),
}, (t) => [
  index("idx_bs_exercise").on(t.blueprintExerciseId),
])
```

Note: blueprint_sets intentionally omits `completed`, `completed_at`, `duration_sec` — those only apply to instances.

- [ ] **Step 2: Rename `sourceWorkoutId` to `sourceBlueprintId` on `workouts`**

In the same file, find the `workouts` table definition (around line 78). Change:
```typescript
  sourceWorkoutId: text("source_workout_id"),
```
to:
```typescript
  sourceBlueprintId: text("source_blueprint_id").references(() => workoutBlueprints.id, { onDelete: "set null" }),
```

- [ ] **Step 3: Rename `sourceWorkoutId` to `sourceBlueprintId` on `program_workouts`**

Find the `programWorkouts` table (around line 180). Change:
```typescript
  sourceWorkoutId: text("source_workout_id").references(() => workouts.id),
```
to:
```typescript
  sourceBlueprintId: text("source_blueprint_id").references(() => workoutBlueprints.id, { onDelete: "set null" }),
```

- [ ] **Step 4: Typecheck the API package**

```bash
cd packages/api && pnpm exec tsc --noEmit
```

Expected: errors in `routes/templates.ts`, `routes/workouts.ts`, `routes/coaching.ts` referencing `sourceWorkoutId`. That's fine — we fix those in Phase 2. Note the error count for comparison later.

- [ ] **Step 5: Commit schema changes only**

```bash
git add packages/api/src/db/schema.ts
git commit -m "feat(api): add workout_blueprints schema + rename source_workout_id

Adds workout_blueprints, blueprint_exercises, blueprint_sets tables.
Renames source_workout_id -> source_blueprint_id on workouts and
program_workouts. Migration + route updates land in follow-up commits."
```

---

### Task 2: Generate Drizzle migration scaffolding

**Files:**
- Generate: `packages/api/drizzle/0002_<name>.sql` (drizzle-kit picks the name)

- [ ] **Step 1: Generate the migration**

```bash
cd packages/api && pnpm exec drizzle-kit generate
```

Expected: a new SQL file in `packages/api/drizzle/` (likely `0002_<random_name>.sql`). Drizzle will produce CREATE TABLE statements for the three new tables, an ALTER TABLE on `workouts` to rename the column, and an ALTER on `program_workouts` to rename its column. It may not get FK changes 100% right — read the output.

- [ ] **Step 2: Inspect the generated SQL**

Open the new file. Verify:
- `CREATE TABLE workout_blueprints (...)` is present
- `CREATE TABLE blueprint_exercises (...)` is present
- `CREATE TABLE blueprint_sets (...)` is present
- Indexes are present
- `ALTER TABLE "workouts" RENAME COLUMN "source_workout_id" TO "source_blueprint_id"` is present
- Same for `program_workouts`
- FK constraints to `workout_blueprints.id` are present on both rename targets

If the rename clause came out as DROP+ADD (which drops data), STOP and convert it to a true RENAME — see Drizzle docs for `--custom`. Hand-edit the SQL to use `RENAME COLUMN` instead.

- [ ] **Step 3: Commit the auto-generated migration**

```bash
git add packages/api/drizzle/
git commit -m "feat(api): generate migration for blueprint split schema"
```

---

### Task 3: Write the data-move migration

**Files:**
- Create: `packages/api/drizzle/0002_blueprint_split_data.sql` (companion SQL run after the schema migration)

This is hand-written because drizzle-kit only emits schema DDL. We need to move existing rows.

- [ ] **Step 1: Write the data-move SQL**

Create `packages/api/drizzle/0002_blueprint_split_data.sql` with:

```sql
-- Copy template-status workouts into the new blueprints tree.
-- Determines is_program_source by whether any program_workouts row points at it
-- (via the freshly-renamed source_blueprint_id column).

INSERT INTO workout_blueprints (
  id, user_id, name, description, notes, workout_type, is_program_source, created_at
)
SELECT
  w.id,
  w.user_id,
  w.name,
  w.description,
  w.notes,
  w.workout_type,
  EXISTS (SELECT 1 FROM program_workouts pw WHERE pw.source_blueprint_id = w.id),
  w.created_at
FROM workouts w
WHERE w.status = 'template';

INSERT INTO blueprint_exercises (
  id, blueprint_id, exercise_id, "order", superset_group,
  notes, is_warmup, rest_seconds, weight_unit, is_bodyweight, track_duration
)
SELECT
  we.id,
  we.workout_id,
  we.exercise_id,
  we."order",
  we.superset_group,
  we.notes,
  we.is_warmup,
  we.rest_seconds,
  we.weight_unit,
  we.is_bodyweight,
  we.track_duration
FROM workout_exercises we
INNER JOIN workouts w ON w.id = we.workout_id
WHERE w.status = 'template';

INSERT INTO blueprint_sets (
  id, blueprint_exercise_id, set_number, set_type, weight, reps, rpe, rir, is_bodyweight
)
SELECT
  ws.id,
  ws.workout_exercise_id,
  ws.set_number,
  ws.set_type,
  ws.weight,
  ws.reps,
  ws.rpe,
  ws.rir,
  ws.is_bodyweight
FROM workout_sets ws
INNER JOIN workout_exercises we ON we.id = ws.workout_exercise_id
INNER JOIN workouts w ON w.id = we.workout_id
WHERE w.status = 'template';

-- Delete template rows from the workouts tree (children cascade).
DELETE FROM workouts WHERE status = 'template';

-- Defensive: clear any remaining 'template' status values (there shouldn't be any).
UPDATE workouts SET status = 'completed' WHERE status = 'template';
```

- [ ] **Step 2: Commit**

```bash
git add packages/api/drizzle/0002_blueprint_split_data.sql
git commit -m "feat(api): add data-move SQL for blueprint split"
```

---

### Task 4: Add a runner step that applies both SQL files in order

**Files:**
- Modify: `packages/api/package.json` (the `migrate:dev` script if one exists; otherwise add)

- [ ] **Step 1: Inspect the current migrate scripts**

```bash
cd packages/api && cat package.json | grep -E 'migrate|drizzle'
```

If a `migrate:dev` or `db:migrate` script exists, note what it does. Drizzle's CLI applies `.sql` files in `drizzle/` in alphabetical order, so `0002_blueprint_split_<auto>.sql` runs before `0002_blueprint_split_data.sql`.

- [ ] **Step 2: Verify migration order on dev DB**

Read the rendered migration list:
```bash
cd packages/api && pnpm exec drizzle-kit up
```

This should show pending migrations. Confirm `0002_blueprint_split_<auto>.sql` then `0002_blueprint_split_data.sql` both appear.

If the data-move SQL is not picked up because Drizzle only tracks generated migrations by checksum: rename the data-move SQL into a Drizzle-tracked migration by re-running `drizzle-kit generate --custom --name blueprint_split_data` and pasting the SQL into the generated empty file. Delete the standalone `0002_blueprint_split_data.sql` and commit the change. This step exists because Drizzle has multiple ways to handle "data-only" migrations; the right one depends on the version installed.

- [ ] **Step 3: Commit any wrapper changes**

```bash
git add packages/api/package.json packages/api/drizzle/
git commit -m "chore(api): wire data-move SQL into drizzle migration sequence"
```

---

### Task 5: Apply migration to Neon dev branch

**Files:** (no edits — operational task)

- [ ] **Step 1: Snapshot dev DB before migration (optional but recommended)**

If you have `pg_dump` and credentials handy, dump the dev DB. Otherwise: Neon has branch-based snapshots — create one through the Neon dashboard before running the migration. Skip if you're confident.

- [ ] **Step 2: Run the migration**

```bash
cd packages/api && pnpm exec drizzle-kit migrate
```

Expected output: two migrations applied (or one merged migration depending on the path chosen in Task 4).

- [ ] **Step 3: Sanity check**

Use the Neon MCP `run_sql` tool (preferred — avoids needing a local psql) to run:

```sql
SELECT COUNT(*) FROM workout_blueprints;
SELECT COUNT(*) FROM workouts WHERE status = 'template';
SELECT COUNT(*) FROM blueprint_exercises;
SELECT COUNT(*) FROM workout_exercises;
```

Expected:
- `workout_blueprints` count > 0 (matches the number of template rows that were in the old `workouts` table)
- `workouts WHERE status = 'template'` count = 0
- `blueprint_exercises` ≈ old `workout_exercises` for templates
- `workout_exercises` no longer includes template rows

- [ ] **Step 4: No commit needed for this step (migration was committed in Tasks 2–3)**

---

### Task 6: Update `WORKOUT_STATUSES` constant

**Files:**
- Modify: `packages/core/src/constants.ts`

- [ ] **Step 1: Find and update the constant**

Open `packages/core/src/constants.ts`. Find:
```typescript
export const WORKOUT_STATUSES = ["in_progress", "completed", "template", "planned"] as const
```
Change to:
```typescript
export const WORKOUT_STATUSES = ["planned", "in_progress", "completed"] as const
```

- [ ] **Step 2: Typecheck core package**

```bash
cd packages/core && pnpm exec tsc --noEmit
```

Expected: type errors in any consumer that still references `"template"` as a valid status. Note the count.

- [ ] **Step 3: Commit**

```bash
git add packages/core/src/constants.ts
git commit -m "feat(core): drop 'template' from WORKOUT_STATUSES enum"
```

---

### Task 7: Create blueprint DTOs

**Files:**
- Create: `packages/core/src/dto/blueprint.dto.ts`

- [ ] **Step 1: Write the DTO file**

```typescript
// packages/core/src/dto/blueprint.dto.ts
import { z } from "zod"

export const BlueprintSetSchema = z.object({
  id: z.string(),
  setNumber: z.number().int(),
  setType: z.string(),
  weight: z.number().nullable(),
  reps: z.number().int().nullable(),
  rpe: z.number().nullable(),
  rir: z.number().int().nullable(),
  isBodyweight: z.boolean(),
})
export type BlueprintSet = z.infer<typeof BlueprintSetSchema>

export const BlueprintExerciseSchema = z.object({
  id: z.string(),
  exerciseId: z.string(),
  order: z.number().int(),
  supersetGroup: z.number().int().nullable(),
  notes: z.string(),
  isWarmup: z.boolean(),
  restSeconds: z.number().int().nullable(),
  weightUnit: z.string(),
  isBodyweight: z.boolean(),
  trackDuration: z.boolean(),
  sets: z.array(BlueprintSetSchema),
  exercise: z.object({
    id: z.string(),
    name: z.string(),
    equipment: z.string(),
    primaryMuscles: z.array(z.string()),
    isBodyweight: z.boolean().nullable(),
  }).optional(),
})
export type BlueprintExercise = z.infer<typeof BlueprintExerciseSchema>

export const BlueprintSchema = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string(),
  description: z.string(),
  notes: z.string(),
  workoutType: z.string(),
  isProgramSource: z.boolean(),
  createdAt: z.string(),
  exercises: z.array(BlueprintExerciseSchema),
})
export type Blueprint = z.infer<typeof BlueprintSchema>

export const CreateBlueprintInputSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  notes: z.string().optional(),
  workoutType: z.string().optional(),
  exercises: z.array(z.object({
    exerciseId: z.string(),
    order: z.number().int(),
    supersetGroup: z.number().int().nullable().optional(),
    notes: z.string().optional(),
    isWarmup: z.boolean().optional(),
    restSeconds: z.number().int().nullable().optional(),
    weightUnit: z.string().optional(),
    isBodyweight: z.boolean().optional(),
    trackDuration: z.boolean().optional(),
    sets: z.array(z.object({
      setNumber: z.number().int(),
      setType: z.string().optional(),
      weight: z.number().nullable().optional(),
      reps: z.number().int().nullable().optional(),
      rpe: z.number().nullable().optional(),
      rir: z.number().int().nullable().optional(),
      isBodyweight: z.boolean().optional(),
    })),
  })),
})
export type CreateBlueprintInput = z.infer<typeof CreateBlueprintInputSchema>

export const UpdateBlueprintInputSchema = CreateBlueprintInputSchema.partial()
export type UpdateBlueprintInput = z.infer<typeof UpdateBlueprintInputSchema>
```

- [ ] **Step 2: Export from the DTO barrel**

Open `packages/core/src/dto/index.ts` (or whatever the barrel is — check `packages/core/src/index.ts` if no DTO barrel). Add:
```typescript
export * from "./blueprint.dto"
```

- [ ] **Step 3: Typecheck**

```bash
cd packages/core && pnpm exec tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add packages/core/src/dto/blueprint.dto.ts packages/core/src/dto/index.ts packages/core/src/index.ts
git commit -m "feat(core): add Blueprint DTOs"
```

---

### Task 8: Update workout DTO

**Files:**
- Modify: `packages/core/src/dto/workout.dto.ts`

- [ ] **Step 1: Remove `template` from accepted status enums**

Open `packages/core/src/dto/workout.dto.ts`. Find any places that hard-code `"template"` as an accepted status value (separate from the `WORKOUT_STATUSES` constant which we already shrunk). Remove them.

Specifically find:
```typescript
status: z.enum(WORKOUT_STATUSES).optional(),
```
This should still typecheck since `WORKOUT_STATUSES` is now `["planned","in_progress","completed"]`. If there's a separate `WorkoutStatus` literal-union that includes `"template"`, remove it.

- [ ] **Step 2: Rename `sourceWorkoutId` to `sourceBlueprintId` in the DTO**

Find `sourceWorkoutId: z.string().nullable().optional()` (or similar). Rename to `sourceBlueprintId`. Same on any `CreateWorkoutInput`/`UpdateWorkoutInput`.

- [ ] **Step 3: Update DTO tests**

Open `packages/core/src/dto/__tests__/workout.dto.test.ts`. Any test that asserts `status = "template"` is valid: either delete it or invert it (assert that "template" is now invalid).

Run the tests:
```bash
cd packages/core && pnpm test --run
```

Expected: a few failures in workout.dto.test.ts. Fix them by updating the test data (use `"planned"` instead of `"template"` where appropriate).

- [ ] **Step 4: Re-run tests, expect pass**

```bash
cd packages/core && pnpm test --run
```

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/dto/workout.dto.ts packages/core/src/dto/__tests__/
git commit -m "feat(core): drop 'template' from workout DTO; rename sourceWorkoutId -> sourceBlueprintId"
```

---

## Phase 2 — API routes

### Task 9: Implement `/v1/blueprints` route

**Files:**
- Create: `packages/api/src/routes/blueprints.ts`
- Modify: wherever the Hono app mounts routes (likely `packages/api/src/index.ts` or `app.ts`)

- [ ] **Step 1: Locate the existing `templates.ts` route and the app mounter**

```bash
cd packages/api && ls src/routes/
cat src/index.ts | grep -E 'route|mount|app\.'
```

Note the pattern used to register routes (e.g., `app.route("/v1/templates", templatesRoute)`).

- [ ] **Step 2: Write the new blueprints route**

Model on `packages/api/src/routes/templates.ts`. Endpoints:
- `GET /v1/blueprints` — list user-facing blueprints (`is_program_source = false`)
- `GET /v1/blueprints/:id` — get one (must belong to user, any `is_program_source`)
- `POST /v1/blueprints` — create (defaults `is_program_source = false`)
- `PUT /v1/blueprints/:id` — update
- `DELETE /v1/blueprints/:id` — delete (cascade to exercises/sets)

Reads/writes go to `workout_blueprints` + `blueprint_exercises` + `blueprint_sets`. Auth, error handling, and response shape mirror `templates.ts`.

Full code is too long to inline here — start by copying `templates.ts` verbatim into `blueprints.ts`, then mechanically substitute:
- `workouts` table reference → `workoutBlueprints`
- `workoutExercises` → `blueprintExercises`
- `workoutSets` → `blueprintSets`
- All `status = "template"` filters → `isProgramSource = false`
- `sourceWorkoutId` references → `sourceBlueprintId`
- Drop `status`, `startedAt`, `completedAt`, `durationSec`, `bodyweight`, `programWorkoutId` from writes (these don't exist on blueprints)
- Drop `completed`, `completedAt`, `durationSec` from set writes

- [ ] **Step 3: Mount the route**

In the file where routes are mounted (see Step 1 output), add:
```typescript
import { blueprintsRoute } from "./routes/blueprints"
// ...
app.route("/v1/blueprints", blueprintsRoute)
```

- [ ] **Step 4: Typecheck**

```bash
cd packages/api && pnpm exec tsc --noEmit
```

- [ ] **Step 5: Write a smoke test**

Open `packages/api/tests/api.test.ts`. Find the existing template-tests block (~lines 270–310, 390–460 per the audit). Add a parallel block for blueprints — `it("creates a blueprint")`, `it("lists blueprints excluding program-source")`, `it("updates a blueprint")`. Reuse the existing test harness pattern.

- [ ] **Step 6: Run the smoke test**

```bash
cd packages/api && pnpm test --run -- api.test.ts
```

Expected: the new blueprint tests pass. Existing template tests may fail — leave them for Task 10.

- [ ] **Step 7: Commit**

```bash
git add packages/api/src/routes/blueprints.ts packages/api/src/index.ts packages/api/tests/api.test.ts
git commit -m "feat(api): add /v1/blueprints CRUD route"
```

---

### Task 10: Repoint `/v1/templates` to blueprints (alias)

**Files:**
- Modify: `packages/api/src/routes/templates.ts`

The `/v1/templates/*` endpoints stay so existing clients (web + mobile) keep working during this PR. Repoint their reads/writes to `workout_blueprints WHERE is_program_source = false`.

- [ ] **Step 1: Update reads in templates.ts**

For each `where(eq(workouts.status, "template"))` clause (lines ~12, 34, 110, 161 per audit): replace with reads from `workoutBlueprints` joined with `blueprintExercises` + `blueprintSets`. Mechanically apply the same substitutions as Task 9 Step 2.

If `templates.ts` returns a shape that includes `status: "template"` in the response, change it to omit `status` (or document that templates endpoints no longer return `status`). Note this break for the web/mobile updates in later phases.

- [ ] **Step 2: Update writes**

`POST /v1/templates`: insert into `workout_blueprints` with `is_program_source = false`. Mirror exercises/sets into the new child tables.

`PUT /v1/templates/:id`: update in `workout_blueprints`.

`DELETE`: delete from `workout_blueprints` (cascade handles children).

- [ ] **Step 3: Typecheck + run existing template tests**

```bash
cd packages/api && pnpm exec tsc --noEmit
cd packages/api && pnpm test --run -- api.test.ts
```

Fix any test fixtures that assume `status = "template"` on the response. Most should adapt by removing the `status` assertion or expecting absence.

- [ ] **Step 4: Commit**

```bash
git add packages/api/src/routes/templates.ts packages/api/tests/
git commit -m "feat(api): repoint /v1/templates to workout_blueprints"
```

---

### Task 11: Update `/v1/workouts` to reject `status: "template"`

**Files:**
- Modify: `packages/api/src/routes/workouts.ts`

- [ ] **Step 1: Drop `"template"` from accepted statuses**

Find the create handler (~line 152) and update handler (~line 268). Where input.status is read or validated against, ensure `"template"` is not accepted. The Zod DTO from Task 8 already enforces this, so the route may just need to remove any defensive fallbacks like:
```typescript
status: input.status || "in_progress"
```
The defaults are fine. The Zod validation will reject `"template"` before it reaches this code.

- [ ] **Step 2: Update `sourceWorkoutId` → `sourceBlueprintId` references**

In the workout create handler, when the route processes a `sourceWorkoutId` parameter to clone from a template, rename and refit to read from `workoutBlueprints` instead of `workouts`. The clone flow becomes:
1. Read the blueprint by `sourceBlueprintId`.
2. Insert a new `workouts` row with `status = "in_progress"` (or whatever was requested).
3. Copy `blueprint_exercises` → `workout_exercises`.
4. Copy `blueprint_sets` → `workout_sets`.

- [ ] **Step 3: Typecheck**

```bash
cd packages/api && pnpm exec tsc --noEmit
```

- [ ] **Step 4: Update workouts tests**

In `packages/api/tests/api.test.ts`, any test that creates a workout with `status: "template"` should be deleted (those are blueprint tests now). Tests that create from a `sourceWorkoutId` should rename to `sourceBlueprintId` and create a blueprint as the source.

- [ ] **Step 5: Run all API tests**

```bash
cd packages/api && pnpm test --run
```

Expected: all pass. If any fail, fix and re-run.

- [ ] **Step 6: Commit**

```bash
git add packages/api/src/routes/workouts.ts packages/api/tests/api.test.ts
git commit -m "feat(api): drop 'template' from workouts; clone from blueprints"
```

---

### Task 12: Update coaching create-program-workout to write blueprints

**Files:**
- Modify: `packages/api/src/routes/coaching.ts` (around line 871 per audit)

- [ ] **Step 1: Update the create-program-workout flow**

Find the handler for `POST /v1/coaching/programs/:id/workouts`. Currently it:
1. Inserts a `workouts` row with `status = "template"` (the source row).
2. Inserts a `program_workouts` row with `source_workout_id` pointing at it.

Change to:
1. Insert a `workout_blueprints` row with `is_program_source = true`.
2. Insert a `program_workouts` row with `source_blueprint_id` pointing at it.

- [ ] **Step 2: Update the start-program-workout flow**

Find the handler for `POST /v1/coaching/program-workouts/:id/start` (around line 1108 per audit). Currently it:
1. Reads the program workout's `source_workout_id`.
2. Clones that workout into a new `workouts` row with `status = "in_progress"`.

Change to:
1. Read the program workout's `source_blueprint_id`.
2. Clone the blueprint (workout_blueprints + blueprint_exercises + blueprint_sets) into the workouts tree with `status = "in_progress"`.

- [ ] **Step 3: Update the delete-program-workout cleanup**

Find the line that deletes the source workout when `status = "template"` (around line 1025 per audit). Change to delete from `workout_blueprints` where `is_program_source = true`.

- [ ] **Step 4: Update coaching tests**

`packages/api/tests/coaching.test.ts` — any assertion that the source row has `status = "template"` should change to assert it lives in `workout_blueprints` with `is_program_source = true`.

- [ ] **Step 5: Run coaching tests**

```bash
cd packages/api && pnpm test --run -- coaching.test.ts
```

Expected: all pass.

- [ ] **Step 6: Commit**

```bash
git add packages/api/src/routes/coaching.ts packages/api/tests/coaching.test.ts
git commit -m "feat(api): coaching writes blueprints instead of template workouts"
```

---

### Task 13: Update coaching KPI/history queries that hit completed workouts

**Files:**
- Modify: `packages/api/src/routes/coaching.ts` (lines ~96, 526, 567, 630 per audit)

These shouldn't actually need changes — they filter on `status = "completed"` which is still valid. But check that none of them join `workouts` against `program_workouts.source_workout_id` (old column name).

- [ ] **Step 1: Grep for `source_workout_id` and `sourceWorkoutId` in coaching.ts**

```bash
cd packages/api && grep -nE "source_workout_id|sourceWorkoutId" src/routes/coaching.ts
```

Expected output: zero hits after Task 12. If any remain, rename them.

- [ ] **Step 2: Run all API tests**

```bash
cd packages/api && pnpm test --run
```

All pass.

- [ ] **Step 3: No commit if no changes were needed; otherwise commit**

```bash
git add packages/api/src/routes/coaching.ts
git commit -m "fix(api): rename trailing sourceWorkoutId refs in coaching"
```

---

## Phase 3 — Web

### Task 14: Update web API types

**Files:**
- Modify: `packages/web/src/lib/api/types.ts`

- [ ] **Step 1: Add Blueprint types**

Add types matching the DTO shape:
```typescript
export type BlueprintSet = {
  id: string
  setNumber: number
  setType: string
  weight: number | null
  reps: number | null
  rpe: number | null
  rir: number | null
  isBodyweight: boolean
}

export type BlueprintExercise = {
  id: string
  exerciseId: string
  order: number
  supersetGroup: number | null
  notes: string
  isWarmup: boolean
  restSeconds: number | null
  weightUnit: string
  isBodyweight: boolean
  trackDuration: boolean
  sets: BlueprintSet[]
  exercise?: {
    id: string
    name: string
    equipment: string
    primaryMuscles: string[]
    isBodyweight: boolean | null
  }
}

export type Blueprint = {
  id: string
  userId: string
  name: string
  description: string
  notes: string
  workoutType: string
  isProgramSource: boolean
  createdAt: string
  exercises: BlueprintExercise[]
}

export type BlueprintListItem = Omit<Blueprint, "exercises">

export type CreateBlueprintInput = {
  name: string
  description?: string
  notes?: string
  workoutType?: string
  exercises: Array<{
    exerciseId: string
    order: number
    supersetGroup?: number | null
    notes?: string
    isWarmup?: boolean
    restSeconds?: number | null
    weightUnit?: string
    isBodyweight?: boolean
    trackDuration?: boolean
    sets: Array<{
      setNumber: number
      setType?: string
      weight?: number | null
      reps?: number | null
      rpe?: number | null
      rir?: number | null
      isBodyweight?: boolean
    }>
  }>
}

export type UpdateBlueprintInput = Partial<CreateBlueprintInput>
```

- [ ] **Step 2: Update existing types**

Find `WorkoutData` and rename `sourceWorkoutId` → `sourceBlueprintId`.
Find `CreateWorkoutInput` / `UpdateWorkoutInput` — same rename.
The `Template = WorkoutData` alias on line 90 (per audit) becomes:
```typescript
export type Template = Blueprint
export type TemplateListItem = BlueprintListItem
```

- [ ] **Step 3: Drop `"template"` from any status string-literal unions**

Search for `"template"` in this file:
```bash
cd packages/web && grep -n '"template"' src/lib/api/types.ts
```
Remove the literal from any union.

- [ ] **Step 4: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

Expect many failures across consumers. Note the count — these get fixed in subsequent tasks.

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/lib/api/types.ts
git commit -m "feat(web): add Blueprint types; rename sourceWorkoutId -> sourceBlueprintId"
```

---

### Task 15: Update web service layer

**Files:**
- Modify: `packages/web/src/lib/services.ts`

- [ ] **Step 1: Repoint `api.templates.*` to blueprint endpoints**

Find the `templates = { ... }` block (~line 342). Change endpoint URLs from `/v1/templates` to `/v1/blueprints` (we kept `/v1/templates` server-side as an alias, but moving to `/v1/blueprints` is cleaner). Return types change to `Blueprint`/`BlueprintListItem`.

Optionally add a parallel `api.blueprints = { ... }` block that's identical to `templates`, then make `templates` a thin re-export for backward compat with existing imports. Mark with a comment for a follow-up cleanup PR.

- [ ] **Step 2: Update workouts service for renamed field**

Find any reference to `sourceWorkoutId` in `services.ts`. Rename to `sourceBlueprintId`.

- [ ] **Step 3: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add packages/web/src/lib/services.ts
git commit -m "feat(web): service layer points at /v1/blueprints"
```

---

### Task 16: Update useTemplates / add useBlueprints hook

**Files:**
- Create: `packages/web/src/lib/api/hooks/use-blueprints.ts`
- Modify: `packages/web/src/lib/api/hooks/use-templates.ts`

- [ ] **Step 1: Create `useBlueprints` hook**

Model on `use-templates.ts`. Return type uses `BlueprintListItem`/`Blueprint`. Mutations call `api.blueprints.*`. Query key is `queryKeys.blueprints.all` (add to `keys.ts` if missing).

- [ ] **Step 2: Update `useTemplates` to delegate**

Either:
- (a) Re-export `useBlueprints` as `useTemplates` for backward compat.
- (b) Leave `useTemplates` as a thin wrapper that internally calls `useBlueprints`.

Pick (a) unless there's a behavioural reason to keep two hook names. Mark in a comment that callers should migrate.

- [ ] **Step 3: Export from the hooks barrel**

Open `packages/web/src/lib/api/hooks/index.ts` and add the new export.

Open `packages/web/src/lib/api/index.ts` and add `useBlueprints` to the named-import list (currently lists hooks individually — see existing pattern from `useProgramWorkoutHistory`).

- [ ] **Step 4: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/lib/api/hooks/ packages/web/src/lib/api/index.ts packages/web/src/lib/api/keys.ts
git commit -m "feat(web): add useBlueprints hook"
```

---

### Task 17: Update WorkoutBuilder to remove `status: "template"` writes

**Files:**
- Modify: `packages/web/src/components/workout/workout-builder/index.tsx`

The `WorkoutBuilder` component currently has `mode="template"` which writes a workout with `status: "template"`. We're keeping `mode="template"` but changing what it does: it now writes a blueprint.

- [ ] **Step 1: Branch the save mutation based on mode**

Find the `saveMutation` (line ~236). The mutationFn currently builds one payload for all batch modes. Split:
- `mode === "template"`: build a `CreateBlueprintInput`/`UpdateBlueprintInput` and call `api.blueprints.create(...)` or `api.blueprints.update(workoutId, ...)`.
- `mode === "planned"` or `mode === "log"`: build a `CreateWorkoutInput`/`UpdateWorkoutInput`, drop the `status: "template"` branch (line ~266), and call `api.workouts.*`.

The `onSuccess` handler already branches on mode for navigation/toast — leave that as-is.

- [ ] **Step 2: Update the existing-data loader**

Find the `useQuery({ queryKey: ["workout", workoutId], ... })` block (line ~184). Currently it always calls `api.workouts.getById(workoutId)`. Split:
- `mode === "template"`: `api.blueprints.getById(workoutId)`.
- Otherwise: `api.workouts.getById(workoutId)`.

The form-init effect that follows (line ~193) maps the response to form fields. Both blueprint and workout responses have the same field names for the form mapper (`name`, `description`, `exercises[].exercise.id`, etc.) — verify and adjust as needed.

- [ ] **Step 3: Update mode-switching guards**

Find the `statusRedirectTo` block (~line 411). It assumes `mode === "template"` means "editing a template workout" and triggers redirects on lifecycle mismatches. Since templates are no longer in the workouts table, this redirect path doesn't apply to template mode at all. Add an early `if (mode === "template") return null` before the status checks, or restructure the redirect logic to skip template mode entirely.

- [ ] **Step 4: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 5: Smoke test in the dev server**

```bash
cd packages/web && pnpm dev
```

In a browser:
1. Visit `/templates` — list loads.
2. Click "+ New Template" — opens builder.
3. Add an exercise + sets, save — redirects to `/templates`, the new template appears.
4. Edit it — exercises persist.
5. Visit `/coaching/clients/[id]` (as coach) — open the program builder drawer, click "Template +", the new template shows.

If anything's broken, fix and re-run.

- [ ] **Step 6: Commit**

```bash
git add packages/web/src/components/workout/workout-builder/index.tsx
git commit -m "feat(web): workout builder reads/writes blueprints in template mode"
```

---

### Task 18: Update template picker modal

**Files:**
- Modify: `packages/web/src/components/workout/template-picker-modal.tsx`

- [ ] **Step 1: Switch to blueprints API**

Find:
```typescript
const { data: templates, isLoading } = useTemplates()
```
Replace with:
```typescript
const { data: templates, isLoading } = useBlueprints()
```

Find:
```typescript
const full = await api.templates.getById(id)
```
Replace with:
```typescript
const full = await api.blueprints.getById(id)
```

Update the `WorkoutData` import/type to `Blueprint`. Update the `onSelect` signature on the props if it was typed as `WorkoutData`.

- [ ] **Step 2: Update the consumer of `onSelect`**

In `workout-builder/index.tsx`, `loadFromTemplate(template: WorkoutData)` — change parameter type to `Blueprint`. The field-mapping inside (`template.exercises.map(...)`) should still work since the shapes are equivalent.

- [ ] **Step 3: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 4: Smoke test**

In the dev server: open the coaching drawer, click "Template +", pick a template, verify the form fills in.

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/components/workout/template-picker-modal.tsx packages/web/src/components/workout/workout-builder/index.tsx
git commit -m "feat(web): template picker reads from blueprints"
```

---

### Task 19: Update the coaching drawer Build tab

**Files:**
- Modify: `packages/web/src/components/coaching/workout-builder-drawer/build-tab.tsx`

- [ ] **Step 1: Rename `sourceWorkoutId` → `sourceBlueprintId`**

The Build tab currently reads `workout.sourceWorkoutId` and passes it as `workoutId` to `<WorkoutBuilder mode="template" />`. Rename to `sourceBlueprintId` consistently.

- [ ] **Step 2: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 3: Verify program-workout types include the rename**

Check `packages/web/src/lib/api/types.ts` `ProgramWorkoutListItem` definition. Update the field name there from `sourceWorkoutId` to `sourceBlueprintId`. Any other consumer of that field must also be updated — `grep -rn sourceWorkoutId packages/web/src` and fix all callers.

- [ ] **Step 4: Smoke test in the dev server**

Open the coaching drawer for a program workout. Build tab should show the inline editor with the workout's exercises loaded. Save → page reflects the change.

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/components/coaching/workout-builder-drawer/build-tab.tsx packages/web/src/lib/api/types.ts
git commit -m "feat(web): program-workout types use sourceBlueprintId"
```

---

### Task 20: Update useProgramWorkouts hook + invalidations

**Files:**
- Modify: `packages/web/src/lib/api/hooks/use-program-workouts.ts`

- [ ] **Step 1: Verify the cache shape**

The hook builds a synthetic optimistic-update entry on `create.onSuccess`:
```typescript
{ ...data.programWorkout, exercises: [] } as ProgramWorkoutListItem
```

If the server's response includes `sourceWorkoutId`, that's the old name. After the API update, it should include `sourceBlueprintId`. Verify the field name matches the new types.

- [ ] **Step 2: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 3: Commit if anything changed**

```bash
git add packages/web/src/lib/api/hooks/use-program-workouts.ts
git commit -m "fix(web): use-program-workouts uses sourceBlueprintId"
```

---

### Task 21: Update data-io export filters

**Files:**
- Modify: `packages/web/src/lib/data-io/export/json.ts`

- [ ] **Step 1: Replace the `status !== "template"` filter**

Find (around line 15 per audit):
```typescript
workouts.filter((w) => w.status !== "template")
```
Since templates are no longer in the workouts list, this filter is now a no-op. Remove it.

If the export should also include templates, add a separate fetch from `api.blueprints.list()` and emit them under a `blueprints` key in the JSON. Decision: ship without blueprint export for now; that's a separate feature.

- [ ] **Step 2: Update tests**

`packages/web/src/lib/data-io/__tests__/` — check that any export test referencing `status: "template"` workouts is removed or updated.

- [ ] **Step 3: Run tests**

```bash
cd packages/web && pnpm test --run -- data-io
```

- [ ] **Step 4: Commit**

```bash
git add packages/web/src/lib/data-io/export/ packages/web/src/lib/data-io/__tests__/
git commit -m "fix(web): remove obsolete 'template' filter from JSON export"
```

---

### Task 22: Update migration importer

**Files:**
- Modify: `packages/web/src/lib/migration/importer.ts`

- [ ] **Step 1: Split the template-import branch**

Find (lines ~281–315 per audit) where the importer iterates over workouts with `status === "template"` and inserts them via `api.workouts.create({ ..., status: "template" })`. Change to:
1. Detect template rows in the source data (whatever marker the importer uses).
2. Call `api.blueprints.create({ ... })` instead.

- [ ] **Step 2: Update importer tests**

`packages/web/src/lib/migration/__tests__/importer.test.ts` — assertions at lines 41, 171, 241 reference `status: "template"`. Update them to assert that template rows go through `api.blueprints.create` (via mock spy) instead of `api.workouts.create`.

- [ ] **Step 3: Run tests**

```bash
cd packages/web && pnpm test --run -- importer
```

- [ ] **Step 4: Commit**

```bash
git add packages/web/src/lib/migration/importer.ts packages/web/src/lib/migration/__tests__/
git commit -m "fix(web): importer routes templates to blueprints API"
```

---

### Task 23: Smoke-test the full web flow

**Files:** (no edits)

- [ ] **Step 1: Start the dev server**

```bash
cd packages/web && pnpm dev
```

- [ ] **Step 2: Walk through the regression checklist**

Sign in. For each step, expect green (no console errors, no broken UI):
- [ ] `/dashboard` loads, shows completed workouts.
- [ ] `/templates` loads. List is populated. Click an entry → opens edit view.
- [ ] Create a new template via `+ New Template`, add exercises + sets, save → returns to `/templates`, new entry visible.
- [ ] Edit the template → exercises preload. Modify a set. Save.
- [ ] Start a workout from the template (start button on the list, if present) → lands on `/workout/$id/live` with the template's exercises.
- [ ] As a coach, visit `/coaching/clients/[any-active-client]`. Program tab → click an empty day → drawer opens.
- [ ] Inside the drawer Build tab, click "Template +" → list of templates appears (not program-source rows). Pick one → form fills.
- [ ] Save → toast "Workout saved" → day card updates with exercises.
- [ ] As the client, visit `/coaching/my-coach` → today's hero loads if scheduled. Click Start → in-progress workout created from the program blueprint.

- [ ] **Step 3: Run the full web test suite**

```bash
cd packages/web && pnpm test --run
```

Expected: all pass.

- [ ] **Step 4: No commit (test-only step)**

---

## Phase 4 — Mobile

### Task 24: Update mobile status filters and writes

**Files:**
- Modify: `packages/mobile/hooks/use-workouts.ts`
- Modify: `packages/mobile/hooks/use-templates.ts`
- Modify: `packages/mobile/hooks/use-workout.ts`
- Modify: `packages/mobile/app/(tabs)/index.tsx`
- Modify: `packages/mobile/app/workout/history.tsx`
- Modify: `packages/mobile/app/workout/[id]/live.tsx`

- [ ] **Step 1: Grep for `"template"` strings**

```bash
cd packages/mobile && grep -rn '"template"' . --include='*.ts' --include='*.tsx' | grep -v node_modules
```

For each hit:
- If it's a status filter or status write — remove the `"template"` value.
- If it's UI text (button label, page title) — leave it.

- [ ] **Step 2: Grep for `sourceWorkoutId`**

```bash
cd packages/mobile && grep -rn 'sourceWorkoutId' . --include='*.ts' --include='*.tsx' | grep -v node_modules
```

Rename all to `sourceBlueprintId`.

- [ ] **Step 3: Run mobile typecheck**

```bash
cd packages/mobile && pnpm exec tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add packages/mobile/
git commit -m "fix(mobile): drop 'template' status filters; rename sourceBlueprintId"
```

---

## Phase 5 — Cleanup, CHANGELOG, and production migration

### Task 25: Final cross-package sanity check

**Files:** (no edits)

- [ ] **Step 1: Repo-wide grep for stale `"template"` status writes**

```bash
grep -rn '"template"' packages/ --include='*.ts' --include='*.tsx' --include='*.js' \
  | grep -vE '\.wrangler|\.agents|node_modules|README|CHANGELOG'
```

Triage each hit. Expected remaining categories:
- UI text ("Templates" button labels)
- Comments referring to historical behaviour
- Test fixtures asserting the OLD status enum was rejected
- DTO tests now expecting `"template"` to be INVALID

Anything that's still a load-bearing status reference is a bug — fix it.

- [ ] **Step 2: Repo-wide grep for stale `sourceWorkoutId`**

```bash
grep -rn 'sourceWorkoutId\|source_workout_id' packages/ \
  | grep -vE '\.wrangler|\.agents|node_modules|drizzle/0001|migration/0002'
```

Expected zero hits in `src/`. Drizzle's old migration files MAY still contain the old name — that's fine (migrations are immutable).

- [ ] **Step 3: Run every package's tests**

```bash
cd packages/api && pnpm test --run
cd packages/core && pnpm test --run
cd packages/web && pnpm test --run
cd packages/mobile && pnpm test --run  # if mobile has tests
```

All green.

- [ ] **Step 4: Run every package's typecheck**

```bash
cd packages/api && pnpm exec tsc --noEmit
cd packages/core && pnpm exec tsc --noEmit
cd packages/web && pnpm exec tsc --noEmit
cd packages/mobile && pnpm exec tsc --noEmit
```

All green.

- [ ] **Step 5: Build the web package**

```bash
cd packages/web && pnpm exec vite build
```

Success, with the usual bundle-size warning.

- [ ] **Step 6: No commit (verification only)**

---

### Task 26: Update CHANGELOG and finalize

**Files:**
- Modify: `CHANGELOG.md`

- [ ] **Step 1: Append a new entry**

Open `CHANGELOG.md`. Find the most recent unreleased section (or create one). Append:

```markdown
- **refactor(schema)**: Split `workouts` into `workout_blueprints` (reusable definitions) and `workouts` (instances). The `status` column no longer carries `"template"` — it means only lifecycle (`planned | in_progress | completed`). Coaching program slots and user templates both live in `workout_blueprints`, distinguished by `is_program_source`. Renames `sourceWorkoutId` → `sourceBlueprintId` on `workouts` and `program_workouts`. One Drizzle migration moves existing template rows into the new tables.
```

- [ ] **Step 2: Commit**

```bash
git add CHANGELOG.md
git commit -m "docs: log workout blueprint/instance split in CHANGELOG"
```

---

### Task 27: Production migration

**Files:** (no edits — operational task)

- [ ] **Step 1: Confirm with user**

STOP. Surface to the user: "Ready to run migration against production Neon DB. Confirm?" Wait for explicit yes.

- [ ] **Step 2: Snapshot prod DB**

Via the Neon dashboard, take a branch snapshot of the production branch. Note the snapshot ID.

- [ ] **Step 3: Run the migration against production**

Set wrangler env to production credentials. Then:
```bash
cd packages/api && pnpm exec drizzle-kit migrate
```

Expected: same output as the dev migration in Task 5.

- [ ] **Step 4: Spot-check production data**

Same sanity-check queries as Task 5, Step 3, but against production.

- [ ] **Step 5: Deploy the API worker**

```bash
cd packages/api && npx wrangler deploy
```

- [ ] **Step 6: Deploy is automatic for web on push to master.**

When the branch merges to master, Vercel auto-deploys. No manual step.

- [ ] **Step 7: No commit (operational)**

---

## Self-review notes

- **Spec coverage:** Schema split (Tasks 1–5), DTOs (6–8), API routes — templates (10), workouts (11), coaching (12–13) + new blueprints route (9), web layer — types (14), services (15), hooks (16), main builder (17), picker (18), drawer (19), program-workout hook (20), data-io (21–22), mobile (24), production (27). Every audit hit point is covered.
- **Migration safety:** The data-move SQL is idempotent only on a clean run — if it half-applies, you'd have duplicate blueprint rows. Drizzle wraps migrations in transactions by default, which protects us. If the data move fails mid-flight, the transaction rolls back; the schema migration is still applied so the new tables exist empty. Re-running drizzle-kit would re-apply the data move from scratch. Verified by reading Drizzle's docs.
- **`api.templates` vs `api.blueprints` shim:** Kept `api.templates` as an alias during this PR so we don't have to update every consumer in one go. Follow-up PR can delete the alias once nothing depends on it.
- **Risk:** The biggest hazard is the form-init effect in `WorkoutBuilder` (line ~193). Blueprint responses and workout responses have similar but not identical shapes — the mapper assumes `e.sets` is always present. Blueprint sets exist but `completed`/`completedAt`/`durationSec` are absent. The mapper's defaults handle absent fields (`?? "..."`), so this should be fine, but watch for runtime errors during the Task 17 smoke test.
- **Out of scope:** the "Save as template" button (promotes a program-source blueprint to a user template) is intentionally deferred. After this plan lands, it's a 1-task follow-up: button + endpoint that copies one blueprint row to another with `is_program_source = false`.

---

**Plan complete and saved to `docs/superpowers/plans/2026-05-14-workout-blueprint-instance-split.md`.**

Two execution options:

**1. Subagent-Driven (recommended)** — Fresh subagent per task, two-stage review between tasks, fast iteration.
**2. Inline Execution** — Execute tasks in this session using executing-plans, batch execution with checkpoints.

Which approach?
