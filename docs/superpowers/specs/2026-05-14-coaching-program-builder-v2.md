# Coaching Program Builder v2 — Spec

> Captured 2026-05-14 after the original feedback was lost between sessions. This consolidates the user's full requirements for the next iteration of the coaching program builder. The current implementation (calendar + modal drawer at `/coaching/clients/$id` and the new `/program` for clients) is the baseline.

## Goals

Make the coaching program a **single, dense view** where the coach can see the whole program at a glance and edit any workout without losing context. Today the drawer is a modal that covers the calendar with a blurred backdrop — that's the wrong pattern.

## Requirements

### 1. Two-panel layout with persistent right-hand sidebar

The page is a **two-panel layout** (in addition to the global left nav):

- **Center panel:** program calendar (main content).
- **Right-hand sidebar:** persistent — visible by default, **always rendered** (not gated on selection). Houses the workout builder for the coach and the workout detail view for the client. Collapsible (shrinks to a narrow strip with an expand button), but never disappears.

The sidebar is page chrome — it behaves like the left nav sidebar, attached to the page edge. NOT a modal, NOT a transient drawer that pops in/out when a workout is selected.

- No `bg-black/60 backdrop-blur` scrim. No `fixed inset-0` positioning. No rounded corners that make it look like a floating card.
- Visual: left border + slightly distinct bg color so it reads as part of the chrome attached to the calendar.
- **Empty state:** when no workout is selected, the sidebar shows an empty state ("Select a workout from the calendar to edit"). It still occupies its slot.
- **Closing a workout (X)** = deselect, returns sidebar to empty state. It does NOT hide the sidebar.
- **Collapse toggle** (chevron) = shrinks the sidebar to ~48px strip. Sidebar stays in DOM either way.
- Desktop (md+): flex layout, sidebar always visible at one of its two widths.
- Mobile (<md): sidebar hidden when nothing selected; slides in to cover the calendar when a workout is selected, no scrim. Two panels don't fit at narrow widths.
- Affects both the coach view (`components/coaching/program-calendar/index.tsx` + `workout-builder-drawer/`) and the client read-only view (`components/coaching/client-side/program-view.tsx` + `workout-detail-drawer.tsx`). File names with "drawer" can stay — mental model is sidebar.

### 2. Calendar view modes

A view-mode selector on the program calendar with **four** options:

| Mode | Shape | Notes |
|------|-------|-------|
| **Week** | 7 day cards in a row | Current implementation. Default. |
| **2-Week** | 14 day cards (two stacked rows of 7, or 2×7 grid) | For seeing block progression. |
| **Month** | Calendar grid (~5 weeks) | Lower density per card; covers more time at once. |
| **By Block** | Program blocks shown as columns or sections | A "block" is a coach-designated grouping of workouts (e.g., "Hypertrophy block", "Strength block"). User preference (2026-05-14): keep the data model simple — possibly a `program.blocks` JSONB array of `{ name, programWorkoutIds }` rather than a normalized `program_blocks` table. Design defer until implementing this view. |

Mode picker is sticky to the page (localStorage). Per-program preference is optional but not required for v2.

### 3. Day-card density toggle

A page-level density selector with **three** options:

| Mode | Card body shows |
|------|-----------------|
| **Minimal** | Workout title + workout-type color bar only |
| **Compact** | Workout title + exercise names list (no sets) |
| **Expanded** | Workout title + each exercise's name, sets, and reps (e.g., "Squat — 4×6", "Bench — 4×8") |

- **Expanded is the default.**
- Applies to both coach and client views — same primitives.
- Persists via localStorage.
- Cards become variable height in Compact/Expanded modes (today they're fixed at `h-32`).

### 4. Percentage-of-1RM prescription per set

Coaches rarely prescribe absolute weight. They prescribe **percentages of the client's 1RM**, and the client fills in actual weight at workout time.

Per **set** within a blueprint, the coach should be able to choose:

- **Absolute weight** — current behavior. Renders "135 lb × 8".
- **% of 1RM** — renders "75% × 8". The live workout converts this to an actual weight using the client's stored 1RM for that exercise (existing `personal_records` table; need to verify it stores 1RM specifically). If no 1RM is stored yet, the client enters weight manually and the % is shown as a hint.

Schema changes likely needed on `blueprint_sets` (and possibly the live-workout `workout_sets` if we want to record the prescribed % alongside the actual weight for deviation analysis):

- New column `prescribed_pct_1rm` (real, nullable) — when set, `weight` column is treated as null/derived.
- Or a `prescription_type` enum: `absolute` | `percent_1rm`, with separate columns.

**1RM source — hybrid (decided 2026-05-14):**
- Client can set 1RM manually per exercise (via a Settings page or similar).
- If no manual value is set, fall back to auto-calculation from `personal_records` (heaviest single, or Epley estimate from the heaviest set).
- New table likely needed: `user_one_rep_maxes(user_id, exercise_id, weight, updated_at)` storing the manual override; render path prefers manual then falls back to auto.

### 5. Unify the workout builder component

The workout builder is currently inconsistent across surfaces:

- `/workout/$id/live` — live workout flow.
- `/templates/$id/edit` — standalone template editor.
- Coach drawer Build tab — embedded variant via `WorkoutBuilder mode="template" embedded`. Diverges from the live builder.

**Requirement:** the workout builder is the **same component everywhere it appears**. Differences should be flags/props on a single component, not separate component trees.

The user designated this as a **separate feature branch** — not blocking the v2 calendar work.

## Out of scope (for v2)

- `@dnd-kit` drag-to-copy across days/weeks.
- Real-time messaging between coach + client.
- Analytics dashboards for coaches (covered by ROADMAP §12 / §13).
- Email provider work (Resend already wired).

## Dependencies in current code

- `packages/web/src/components/coaching/program-calendar/` — calendar primitives. `day-card.tsx`, `week-view.tsx`, `index.tsx` orchestrator.
- `packages/web/src/components/coaching/workout-builder-drawer/` — coach drawer with Build / Notes / History tabs.
- `packages/web/src/components/coaching/client-side/program-view.tsx` + `workout-detail-drawer.tsx` — new client read-only view (committed but not yet refactored to this spec).
- `packages/web/src/lib/api/types.ts` — `ProgramWorkoutListItem.exercises[].sets` is currently `{ setNumber }` only; needs to carry weight/reps/% to support Expanded density and %1RM display. API already returns full set rows; just need to widen the TS type.
- `packages/api/src/db/schema.ts` — `blueprint_sets` lives here; %1RM column lands here. `program_workouts` may need a `block_id` (or `program_blocks` table) for §6.

## Progress (as of 2026-05-14)

Done:

1. ✅ **Two-panel layout with persistent right-hand sidebar** — commit `e660e23`. Sidebar pinned to viewport edge on lg+, no scrim, collapsible. Empty state when nothing selected.
2. ✅ **Day-card density toggle (Minimal / Compact / Expanded)** — commit `6512d47`. Persists via localStorage. Widened `ProgramWorkoutListItem.exercises[].sets` to include `weight`, `reps`, `rpe`, `setType`, `isBodyweight`. Helper `formatSetsForDisplay` with 8 Vitest cases.
3. ✅ **Card sizing pass** — commit `58633f2`. Expanded gets p-5, min-h-22rem, text-lg name. Auto-fill grid (minmax 10/13/15.5rem). Equal-height rows via h-full + grid stretch.
4. ✅ **Calendar view modes (Week / 2-Week / Month)** — commit `751c84e`. Helpers `monthGridDates`, `programWeekDayForDate` (13 Vitest cases). By Block deferred.
5. ✅ **Responsive toolbar + bottom Drawer below lg** — commit `a68e7e8`. Toolbar collapses into a `CalendarOptionsMenu` dropdown below md. Workout sidebar is lg+ only; below lg it opens as a shadcn `Drawer` (vaul) from the bottom. Month view also dropped fixed 7-col grid for auto-fill matching Week.

Bonus (not in original v2 spec but completed in same session):

- ✅ **KPI `dayOfWeek` drift fix** — commit `8330bde`. `loadKpisForClient` and `/my-coach` no longer treat `dayOfWeek` as an offset from `startDate`. New API-side pure helpers `programWorkoutDate` and `programCurrentWeek` in `coaching-kpis.ts` (13 Vitest cases).
- ✅ **Read-only `/program` route for clients** — bundled into commit `e660e23`. Replaces the long-standing placeholder.

Remaining:

6. ✅ **%1RM prescription per set.** Landed end-to-end in one slice:
   - Schema: `prescribed_pct_1rm` (real, nullable) added to `blueprint_sets` and `workout_sets`; new `user_one_rep_maxes(user_id, exercise_id, weight, updated_at)` table with composite PK. Migration `0003_true_night_nurse.sql`.
   - Core DTOs widened (`BlueprintSetSchema`, `programWorkoutSetDto`, `setInputSchema`, `addSetDto`, `updateSetDto`).
   - API routes: blueprints/workouts/coaching round-trip the new column. Clone-from-blueprint flow copies the prescribed % into the live `workout_sets`. New endpoints under `/v1/me/one-rep-maxes` (GET list / GET by exerciseIds / PUT upsert / DELETE) with batched resolver in `packages/api/src/lib/one-rep-max.ts` (prefers manual override, falls back to `estimated_1rm` then `max_weight` PRs).
   - Coach builder UI: per-set `%` toggle in `batch-set-rows.tsx`. Mode flip clears the other field; visual cue via primary-tinted border.
   - Day-card / client drawer: `formatSetsForDisplay` now renders "75% × 8" (or "75-85% × 8" / "75% × 8-12" when ranges vary) when every working set is %-prescribed. Client workout-detail-drawer summary uses the same helper.
   - Live workout: `LiveSetRow` + `MobileSetRow` show a small `75%` badge over the weight input when prescribed, and pre-fill the placeholder with a 2.5-lb-rounded suggested weight derived from `useOneRepMaxes`. No 1RM on file → badge still shown, hint missing (client enters manually).
7. ✅ **By Block view mode** (shipped 2026-05-15). Migration `0004_condemned_the_enforcers.sql` adds a JSONB `programs.blocks` column with shape `{ id, name, programWorkoutIds }[]` — chosen over a normalized table because the structure mutates as a unit and is never queried on inner fields. `PUT /v1/coaching/programs/:id` whitelists the `blocks` field on the update path. New `BlockView` component renders blocks as grouped sections with workouts and an "Unassigned" tail; the Manage panel exposes inline block CRUD + per-workout assignment via a dropdown. Coach side is writable, client `/program` mounts the same component in read-only mode. Stale IDs (deleted workouts) are filtered defensively so assignment counters stay honest without a transactional cleanup.
8. ⏳ **(Separate branch) Unified WorkoutBuilder.** Live workout, template editor, and coach drawer Build tab currently diverge. User flagged this as its own branch. See [[feedback-coaching-unified-builder]].

Open follow-ups under §6 (closed 2026-05-15):
- ✅ **Manual 1RM settings UI** — new `OneRepMaxesSection` on `/settings`: list / inline-edit / delete manual 1RMs via `useManualOneRepMaxes`. The list endpoint now joins `exercises` so the UI gets the exercise name without a second round-trip. Mutations invalidate the whole `["user","one-rep-maxes"]` namespace so the live-workout placeholder picks up changes immediately.

## Acceptance signal

A coach can:
- Open `/coaching/clients/$id`, see the full 7-day program calendar in Expanded mode with every exercise's name + sets × reps visible directly on the cards.
- Click any workout → drawer opens **alongside** the calendar (no overlay, no scrim). Calendar reduces in width but stays fully visible.
- Toggle the drawer collapsed → calendar returns to full width.
- Switch the view to 2-Week or Month and see the same density-toggle behavior apply at the new scale.
- Add a set prescribed as `80% × 5`, save, then have the client see "80% × 5" in their `/program` and `/workout/$id/live` views with weight to be entered live.
