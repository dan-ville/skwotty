# Changelog

All notable changes to this project will be documented in this file.

## [0.7.0] - 2026-07-01

### Changed
- **Mobile navigation: bottom tab bar → full-screen drawer** (closes #66). The `fixed` bottom nav floated mid-content during a live workout (iOS Safari mis-positions `fixed` + `backdrop-filter` elements on scroll) and duplicated the hamburger→sidebar sheet already present on mobile. Removed the bottom tab bar and consolidated mobile navigation into a single full-screen drawer that slides up from the bottom; tapping a nav item navigates and closes it. Desktop keeps its persistent sidebar. Reuses `AppSidebar` (mobile `Sheet` now `side="bottom"`, full-screen), removes the `BottomNav` component and the `<main>` bottom padding, and re-pins the live-workout rest timer from `bottom-14` to `bottom-0`.
- **Thumb-friendly menu trigger.** The drawer opener moved from the top-left `TopBar` hamburger to a floating menu button pinned to the bottom-right (thumb zone). It uses `position: sticky` (not `fixed`) so it reserves space at the end of the scroll flow — the last content on a page is never hidden behind it — while still floating at the viewport bottom during scroll.

### Fixed
- **Sentry feedback button no longer overlaps mobile navigation.** Hidden `#sentry-feedback` below 768px in `globals.css`; still visible/functional on desktop.

## [0.6.0] - 2026-05-24

### Added
- **feat(workout-builder): supersets rebuild — Selection Mode authoring + skip action** — full rebuild of the supersets feature (Ticket A, refs #14). Fixes the data-layer bug (a global counter was assigning a unique group id per press, so two presses never shared a group) and replaces it with industry-standard tap-to-select grouping. Live runtime behavior (smart scrolling, auto-advance, edit-during-live) tracked separately in #52 (Ticket B).
  - **Schema (`0005_*.sql`)**: `sets.skipped boolean NOT NULL DEFAULT false` for tracking skipped sets retroactively (log/live/completed). Mirrored in the web + mobile SQLite migration runners (v3 → v4).
  - **Authoring (Selection Mode)**: tap the link icon or letter badge on a card to enter create/edit mode → tap other cards to add to the selection → `Group as superset` (create) or `Save changes` / `Ungroup` (edit). Adjacency is auto-enforced: members are moved next to the seed on commit; dragging a member out ungroups it; dragging a non-member between members joins the group.
  - **UI**: new `SelectionModeBanner` (sticky header), `SelectionModeActionBar` (fixed to the viewport bottom — full-width above the mobile nav, a floating bar offset to the content column on desktop), and `SupersetGroupFrame` — a neutral subtle-bg bordered frame (ResizeObserver-driven) that the contiguous group members nest inside, on top of the existing per-card colored left border + letter badge. Picker auto-joins newly-added exercises into the in-progress selection.
  - **Skip action**: new `SkipForward` button per set, gated by a new `showSkipAction` capability (log + live + completed-edit modes). Skipping marks the set complete + skipped; unskipping leaves `completed` untouched. Skipped rows render at 60% opacity with line-through. Field round-trips through `builderSetSchema`, form hydration, save mutation, and the `SetData` API type.
  - **Internals**: 6 new pure functions in `superset-ops.ts` — `assignGroupId`, `commitGroup`, `editGroup`, `ungroupExercise`, `splitOnDragOut`, `joinGroupByPosition` — backed by 26 Vitest cases. The broken `nextSupersetGroup` counter is gone.
  - **E2E coverage deferred** to #53 (no Playwright setup exists in the monorepo yet); pure-fn + capability tests are the safety net for this release.

### Fixed
- **Supersets now persist on save.** The builder wrote group changes with `setValue("exercises", …)`, which updates the watched form values (so the UI showed the group) but **not** the `useFieldArray` internal state — so `handleSubmit` re-serialized the hydrated `supersetGroup` (`null`) and the grouping was silently dropped before it ever left the client. Switched the commit + drag-end handlers to the field array's `replace()`. (Confirmed end-to-end against the live API.)
- **`editGroup` ejects a removed middle member** out of the group block instead of leaving it sandwiched between two members (was breaking contiguity). Surviving members re-collapse into one contiguous block.

## [0.5.1] - 2026-05-21

### Internal
- Unified `WorkoutBuilder` rendering layer: a single `SetRow` + `ExerciseCard` now back the live workout, template editor, coach drawer Build tab, and completed-edit view. Variants are expressed as capability flags rather than parallel component trees. The `embedded` prop is derived from `onSave + onClose` rather than passed explicitly. No user-visible behavior change.

## [0.5.0]

### Added
- **feat(coaching): By-Block calendar view** — adds a 4th view-mode alongside Week / 2-Week / Month, plus the data model that backs it. Coaches group program workouts into named phases (e.g. "Hypertrophy", "Peak", "Deload") and the calendar renders them as grouped sections. Workouts not in any block fall into an "Unassigned" group. Clients see blocks read-only on `/program`.
  - **Schema (`0004_condemned_the_enforcers.sql`)**: `programs.blocks jsonb NOT NULL DEFAULT '[]'`. Shape `{ id, name, programWorkoutIds }[]` — JSONB rather than a normalized `program_blocks` table since the structure is small, mutates as a unit, and is never queried on inner fields.
  - **API**: `PUT /v1/coaching/programs/:id` whitelists `blocks` on the update path; new `api.programs.updateProgramBlocks(programId, next)` on the web service layer. `programBlockSchema` added to `@skwotty/core` and wired into `updateProgramDto`.
  - **UI**: new `BlockView` component with a "Manage blocks" modal that handles block CRUD (add / rename / delete / reorder) and per-workout assignment (select dropdown). Stale IDs (deleted workouts) are filtered from the UI so the assignment counters stay honest. Coach-side mounts the writable view in `program-calendar/index.tsx`; client-side `program-view.tsx` mounts the same `BlockView` in read-only mode.
- **feat(coaching): manual 1RM settings UI** — new "One-Rep Maxes" section on `/settings`. Users can add, edit, or delete a manual 1RM per exercise; the existing live-workout pct→weight resolver picks up the manual value over any auto-derived estimate. Built on the existing `/v1/me/one-rep-maxes` endpoints with a new `useManualOneRepMaxes` hook (TanStack Query mutations invalidate the whole `["user","one-rep-maxes"]` namespace so the live workout placeholder updates immediately). The list endpoint now joins `exercises` so the UI can render the exercise name without a second round-trip.

## [0.4.1]

### Added
- **feat(coaching): %1RM prescription per set** — coaches can now prescribe a set as a percentage of the client's 1RM instead of an absolute weight. End-to-end across schema + API + UI:
  - **Schema (`0003_true_night_nurse.sql`)**: `prescribed_pct_1rm real NULL` added to `blueprint_sets` and `workout_sets`; new `user_one_rep_maxes(user_id, exercise_id, weight, updated_at)` table with composite PK for manual overrides per exercise.
  - **API**: blueprint / workout / coaching routes round-trip the new column; the clone-from-blueprint flow copies the prescribed % into the live workout set. New `/v1/me/one-rep-maxes` endpoints (GET list, GET filtered by `exerciseIds`, PUT upsert, DELETE) plus a batched `resolveOneRepMaxesBatch` resolver that prefers the manual override and falls back to the best `estimated_1rm` (Epley) PR, then `max_weight` PR.
  - **Coach builder**: per-set `%` toggle in `batch-set-rows.tsx`. Tapping the small Percent icon flips the weight cell between absolute and `% of 1RM` modes; mode flip clears the other field. Active mode signaled by a primary-tinted border.
  - **Calendar / client view**: `formatSetsForDisplay` now renders `75% × 8` when every working set is %-prescribed (or `75-85% × 8` / `75% × 8-12` when pcts or reps vary). Client workout-detail-drawer summary uses the same helper instead of just the set count.
  - **Live workout**: `LiveSetRow` + `MobileSetRow` show a small `75%` badge overlaid on the weight input when prescribed, and when a 1RM is on file (manual override or auto-derived), the input placeholder is pre-filled with a 2.5-lb-rounded suggested weight. No 1RM yet → badge still shown, client enters weight manually. Hooked via `useOneRepMaxes` (TanStack Query, 5min staleTime). 133 web tests + 165 core tests passing.
- **feat(web): responsive toolbar + bottom Drawer below lg** — Below `lg` (1024px) the calendar toolbar collapses the View-mode + Density toggles into a single `CalendarOptionsMenu` (shadcn DropdownMenu, icon-only trigger); at `md–lg` the segmented toggles render icon-only; at `lg+` they show labels. The workout sidebar is now `lg+` only — below lg the workout opens as a shadcn `Drawer` (`vaul`) that slides up from the bottom with a drag handle. Tablet (768–1024px) goes from "two cramped panels" to "full-width calendar + bottom-sheet workout panel on demand". Month view also gained a single-column stack below md (drops the 7-col calendar grid and out-of-month/out-of-program padding); md+ auto-flows cards by density-specific min widths (matching Week / 2-Week), so cards never get squished — they wrap naturally based on container width.
- **feat(web): calendar view modes (Week / 2-Week / Month)** — coaching program calendar adds a view-mode selector beside the density toggle. Week (default) renders one program week in the existing responsive grid. 2-Week stacks two consecutive program weeks with per-week subheaders; nav steps by one week so the view rolls forward smoothly. Month renders a 7-column calendar grid (35 or 42 cells) for a real calendar month — each cell looks up its program (week, dayOfWeek) via `programWeekDayForDate` and renders a `DayCard` for in-program days or a dimmed day-number for days outside the program range. Adding workouts from Month view writes to the correct program (week, day) inferred from the cell's date. Preference persists in `localStorage` (`skwotty.coaching.view-mode`). New helpers: `monthGridDates`, `programWeekDayForDate` (13 Vitest cases). By Block view deferred until the `program.blocks` schema lands. 128 total web tests passing.
- **feat(web): day-card density toggle (Minimal / Compact / Expanded)** — coaching program calendar gains a segmented control next to the week selector. Minimal shows the workout title + type bar only; Compact adds the exercise names; Expanded (default) adds set count × reps per exercise (e.g., "Squat — 4 × 6"; varies as "5 × 3-5"). Preference persists per-browser in `localStorage` under `skwotty.coaching.density`. Applies to both coach (`/coaching/clients/$id`) and client (`/program`) calendars. Surfaced more set fields (`weight`, `reps`, `rpe`, `setType`, `isBodyweight`) on `ProgramWorkoutListItem.exercises[].sets` — these were already on the wire from `/v1/coaching/programs/:programId/workouts` but were artificially narrowed to `{ setNumber }` in the TS type. New pure helper `formatSetsForDisplay` with 8 Vitest cases (115 total web tests passing).
- **feat(web): two-panel layout for coaching program pages** — both `/coaching/clients/$id` (coach) and `/program` (client) are now a two-panel layout: main content (calendar) on the left + a persistent right-hand sidebar pinned to the viewport edge, full height. The sidebar mirrors the global left nav sidebar: visible by default, collapsible to a 48px strip, never as a modal overlay. Selected workout state lives at the page level (lifted out of `ProgramCalendar`); the sidebar only mounts on the Program tab for coaches and unmounts when switching to other tabs. Closing a workout deselects but does not hide the sidebar — it returns to a "Select a workout" empty state. Mobile slides the sidebar in over the calendar (between TopBar and BottomNav, no scrim).
- **feat(web): read-only program view for clients at `/program`** — replaces the long-standing placeholder. Clients see their full active program as a week view with prev/next/jump-to-week navigation. Empty days render as muted "Rest day" instead of the coach-only "+ Add workout" CTA. Clicking a workout opens the right-hand sidebar with the coach's notes, the planned exercise list (with set counts), and a "Start workout" button that uses `useMyCoach().startWorkout` and routes to `/workout/$id/live`. `DayCard` and `WeekView` gained a `readOnly` prop. New components: `client-side/program-view.tsx`, `client-side/workout-detail-drawer.tsx`, `program-calendar/program-builder-sidebar.tsx`. The existing `GET /v1/coaching/programs/:programId/workouts` already authorizes both coach and client so no API change was needed.

### Fixed
- **fix(api): KPI `dayOfWeek` drift on coaching `loadKpisForClient` + `/my-coach`** — date math no longer treats `program_workouts.dayOfWeek` as an offset from `program.startDate`. Week 1 is now anchored to the Sunday on or before `startDate`, so `dayOfWeek` (0=Sun…6=Sat) is a literal weekday. Previously, when `startDate` wasn't a Sunday, planned-workout dates drifted by up to 6 days and the `/my-coach` current-week calc could land in week 0. Extracted to two pure helpers — `programWorkoutDate` and `programCurrentWeek` in `packages/api/src/lib/coaching-kpis.ts` — covered by 13 new Vitest cases (97 total api tests passing).

### Changed
- **refactor(schema)**: Split `workouts` into `workout_blueprints` (reusable definitions) and `workouts` (instances). The `status` column no longer carries `"template"` — it means only lifecycle (`planned | in_progress | completed`). Coaching program slots and user templates both live in `workout_blueprints`, distinguished by `is_program_source`. Renames `sourceWorkoutId` → `sourceBlueprintId` on `workouts` and `program_workouts`. A single Drizzle migration (`0002_blueprint_split.sql`) creates the new tables, moves existing template rows, drops the old FK, and adds new constraints in the right order so existing data validates against the new schema. API: new `/v1/blueprints` CRUD route; `/v1/templates` kept as an alias for backward compat (now reads/writes blueprints under the hood). Coaching create-/start-/copy-program-workout flows go through `workoutBlueprints` + helper functions (`cloneBlueprint`, `startWorkoutFromBlueprint`). Web: new `useBlueprints` hook (and `api.blueprints.*`); `useTemplates` and `api.templates.*` re-export them for compat. WorkoutBuilder `mode="template"` writes blueprints; `WorkoutData.status` no longer takes `"template"`. Mobile renames mirror the same fields. The legacy raw-SQL `packages/web/src/lib/migration/importer.ts` template branch is marked deprecated — it still writes to the old workouts table locally and needs a follow-up to route through `api.blueprints.create`. The `templates` list page loses the `lastUsedAt` sort and exercise pills because `BlueprintListItem` does not carry them; restore via a server-side list shape change in a follow-up if desired.

### Added
- **Program builder calendar (web)** — replaces the week-grouped list view inside the client detail Program tab with a real Week-view calendar (horizontal row of 7 day cards, color-coded left bar by `workoutType`, top-2 exercises preview) and a slide-in workout-builder drawer with three tabs:
  - **Build** — read-only exercise list with set counts, "Edit exercises →" link to `/templates/$id/edit`, "Delete workout" action.
  - **Notes** — autosave textarea bound to `program_workouts.notes` (1s debounce + onBlur save, save-state indicator).
  - **History** — client's prior completions for this program workout with deviation summaries via the existing `formatDeviationSummary` helper; rows link to `/workout/$id`.
  - Week navigation (prev/next + jump-to selector); "+ week" expands the program and jumps to the new week; clicking an empty day creates a placeholder program workout and opens the drawer on it.
  - New pure helpers + Vitest coverage: `workoutTypeColor`, `weekDateRange`, `currentWeekNumber` (18 new tests, 107 total web tests passing).
  - Block view, Month view, drag-to-copy, Alt-drag-across-weeks, and inline exercise editing inside the drawer are deferred to follow-up plans.
- **Coach roster + invite UI (web)** — first user-facing slice of the coaching feature:
  - Coach roster page at `/coaching/clients` with filter chips (All / Active / Pending / Paused / Archived), name+email search, and per-client KPI cards (this-week completion, 30-day adherence, avg RPE).
  - Invite modal for sending new client invites; supports "Send invite" (fires email stub) and "Copy link instead" (clipboard).
  - Pending invite cards with copy-link, resend, and cancel actions; dashed amber border.
  - Public invite landing at `/coaching/invite/[token]` with accept/decline; auto-claims on return from sign-in via `sessionStorage` handoff in `routes/index.tsx`.
  - Role-based redirect on `/coaching`: coaches land on `/coaching/clients`, active clients on `/dashboard` (placeholder until Plan 5), others see an explanatory empty state.
  - Sidebar "Coaching" entry now visible based on real `useCoachingRoles()` (isCoach OR isClient) instead of the previous stub.
  - Pure helpers + Vitest coverage: `formatRelativeTime`, `lastLoggedDotColor`, `filterAndSearchClients` (18 new tests).
- **Coaching API foundation (`/v1/coaching/*`)** — full server-side surface for the coaching feature:
  - `coaching_invites` table + lifecycle endpoints (`POST/GET/DELETE/resend/claim` + public `GET /v1/coaching-public/invites/:token` for the unauth invite landing page).
  - Coach-client roster + detail (`GET /clients`, `GET /clients/:id`) with KPI strip per client: weekly completion, 30-day adherence with trend, PRs this month, avg RPE 7d trend.
  - Coach-client lifecycle: `PUT pause`/`resume`, `DELETE end` (archives the program so the unique partial index frees up).
  - Programs: `GET /clients/:id/program`, `PUT /programs/:id` (whitelisted fields), `POST /programs/:id/expand`.
  - Program-workout CRUD: list with range filter, create (with source template), update (replaces nested exercise/set tree when provided), delete, copy (single or applyAcrossAllWeeks), and **start** (clones the template into a client-owned `in_progress` workout, idempotent).
  - Client-side: `GET /my-coach` (today's planned workout, this-week strip with workoutType color hints, recent activity, optional pending invites) and `GET /program-workouts/:id/history` (deviation diffs of every clone against the plan).
- **Schema additions** (all additive, no renames):
  - `workouts.workout_type` (`strength` / `cardio` / `mobility` / `conditioning` / `other`, default `strength`) for color-coded calendar.
  - `workouts.program_workout_id` (nullable FK) backlinks a client log to its plan.
  - `program_workouts.notes` for coach-facing per-workout notes shown to the client.
  - `coach_clients.accepted_at` / `paused_at` / `ended_at`; status default changed from `pending` to `active`.
  - New `coaching_invites` table with token-based magic links.
  - Unique partial index on `programs(coach_id, client_id) WHERE status != 'archived'` to enforce one evergreen program per pair.
- **Helpers**: `generateInviteToken` (URL-safe 32-byte token), `sendInviteEmail` (console.log stub — real provider TBD), pure KPI helpers (`computeWeeklyCompletion`, `computeAdherence`, `computePRsThisMonth`, `computeAvgRpe`), pure deviation helper (`computeDeviation`) used by the History tab.
- **Coaching DTOs** in `@skwotty/core`: `createInviteDto`, `expandProgramDto`, `createProgramWorkoutDto`, `updateProgramWorkoutDto`, `copyProgramWorkoutDto`, plus `WORKOUT_TYPES` / `COACH_CLIENT_STATUSES` constants.
- Client detail page at `/coaching/clients/[clientId]` with KPI strip, lifecycle actions in the header, and five tabs (Program/Progress/History/Notes/Settings); tab state is URL-search-param-driven so views are deep-linkable.
- `notes` field on the coach-client relationship — autosaved textarea in the Notes tab; private to the coach.
- Client History tab lists the client's completed workouts that were started from a program workout, with a one-line deviation summary (e.g., "swapped 1 exercise · skipped 2 sets").
- `GET /v1/coaching/clients/:clientId/history` + `PUT /v1/coaching/clients/:clientId/notes` endpoints.
- Program builder (MVP) inside the client detail Program tab: list of program workouts grouped by week, "+ Add workout" form (week / day-of-week / name / workout-type), "+ week" to expand the program, delete workout, and "Edit exercises →" link to `/templates/$id/edit` for the underlying source workout.
- `/coaching/my-coach` — client landing page with three states: empty (no coach), pending invites (accept/decline), or active relationship (coach header + today's hero with Start button + this-week strip + recent activity). Start launches the existing live-workout flow on a fresh clone of the program's source template.
- Updated `/coaching` redirect: active clients now land on `/coaching/my-coach` (Plan 2 sent them to `/dashboard` as a placeholder).

Schema: `coach_clients.notes text NOT NULL DEFAULT ''` (migration `drizzle/0001_absurd_starbolt.sql` applied to live DB).

### Changed
- **`services.ts` coaching namespace** now hits the real `/v1/coaching/*` endpoints built in the API foundation — replaces the previous stubs that returned empty data.
- **Legacy `useCoaching` hook** split into three focused hooks: `useCoachingClients`, `useCoachingInvites`, `useCoachingRoles` (with helpers `useCoachingClient`, `usePublicInvite`, `useClaimInvite`).
- **`PROGRAM_STATUSES` enum**: `draft` / `active` / `completed` → `active` / `paused` / `archived` to match the evergreen-program coaching model. Update follows the brainstormed design (single program per coach-client pair, no fixed end date).
- **`packages/api/src/lib/response.ts`** widened `error()` status type to include 409 and 410 for invite conflict / expired states.

### Removed
- `packages/web/src/lib/api/hooks/use-coaching.ts` (superseded by the three new focused hooks).

### Known follow-ups
- KPI loader's `dayOfWeek` math currently treats it as an offset from `program.startDate` rather than a literal weekday (0=Sun..6=Sat). Bucketing is approximately correct but can drift by up to 6 days when `startDate` isn't a Sunday. Revisit when wiring up the program calendar UI.
- `/program-workouts/:id/history` does N+1 queries per clone for exercises/sets. Acceptable for MVP; flatten with `inArray` batches if subrequest budget becomes a concern.
- Invite emails are stubbed with `console.log`; pick a transactional email provider (Postmark / Resend / etc.) when ready.
- Invite claim sequence is non-transactional (Neon HTTP driver limitation); partial-write window is documented in the route.

## [0.4.1] - 2026-05-10

### Fixed
- **Planned workout edit form rendered empty on first visit after save** — The save mutation invalidated the workouts list cache but not the detail cache, so the next mount of `/workout/{id}/edit` briefly served the pre-save snapshot (`exercises: []`). The form's `useEffect` ran `reset()` once against that stale data and locked itself via `formInitialized`, ignoring the fresh exercises that arrived from the background refetch. Now we `setQueryData(queryKeys.workouts.detail(id), result)` after save so the first mount sees the real data.

### Changed
- **Saving a planned workout now lands on its detail page** instead of bouncing back to `/workout/new`. For planned status the detail route still redirects to `/edit`, so visually the user stays on the form with the saved toast.
- **Removed `?edit=false` from workout URLs** — `/workout/$id` had a `validateSearch` schema defaulting `edit` to `false`, surfacing the param in URLs alongside the `/edit` route segment. Dropped the dead shim; URLs are now `/workout/{id}/edit` cleanly.
- **Dashboard list now has a Completed / Planned status filter** with counts on each pill. Planned cards drop duration and show `N sets planned`. Calendar view stays completed-only since planned workouts have no scheduled date.

### Chore
- Cleaned up TypeScript errors across the web app: typed-route `to` props on `Link`/`router.navigate`, restructured `usePluginManager` destructuring in `PluginSettings`, aligned `localSyncStorage` with the core `SyncStorage` interface, extended the stub `SyncClientOptions` with `account`/`onError`, installed `@capacitor/filesystem`, and guarded the Recharts formatter against `undefined`.

## [0.4.0] - 2026-05-08

### Added
- **API: Sentry error tracking** — `packages/api` now uses `@sentry/hono/cloudflare` middleware, sending unhandled errors and traces to a dedicated `skwotty-cloudflare-workers` Sentry project. Explicit `Sentry.captureException` in `app.onError` ensures Hono-handled errors are still reported. DSN configured via Cloudflare Worker secret; `SENTRY_ENVIRONMENT` exposed as plain var.

### Fixed
- **API: workout completion 500 ("Too many subrequests")** — `checkPersonalRecords` was running ~6 SELECT/INSERT subrequests per completed set inside a nested loop, blowing past Cloudflare Workers' 50-subrequest cap on Free tier for any non-trivial workout. Refactored to two queries total: one batched SELECT of current PRs across all relevant exercises, one multi-row INSERT of new PRs. PUT handler now `loadWorkout`s once and passes the result into the PR check, eliminating the duplicate read. Subrequest budget for completion: ~100 → ~9. Behavior change: at most one PR row is now inserted per (exercise, type) per workout (the best one), instead of one per intra-workout milestone.

## [0.3.0] - 2026-05-01

### Added
- **Sentry error tracking** — Captures mutation failures, unhandled errors, and session replays on error. Auto-tags `brave` and `mobile` for filtering browser-specific issues. Configured via `VITE_SENTRY_DSN`.
- **OAuth preview proxy** — Google login works on Vercel preview deployments without adding URLs to Google Console. Production handles the redirect bounce-back via the OAuth `state` parameter.
- **DnD toggle mode** — Drag-and-drop for reordering exercises/sets is off by default. Toggle button in the workout header enables it, preventing touch sensor interference with paste and other gestures on mobile.
- **Remove exercise button in header** — Trash icon in the exercise card header for easier access. Old bottom-of-sets trash removed.
- **Auto-expanding notes textarea** — Notes input grows to fit content on input/paste, with `touch-action` CSS for mobile paste support.
- **Background-safe rest timer** — Timestamp-based calculation instead of setInterval decrement. Stays accurate when tab is backgrounded or phone screen is off.
- **Toolchain docs** — `docs/TOOLCHAIN.md` covering Vercel, Cloudflare Workers, Neon DB, Google OAuth, EAS, and the monorepo.

### Fixed
- **API: batch workout queries** — List endpoint uses 4 queries total instead of N+1 per workout, fixing Cloudflare Workers "too many subrequests" 500 errors.
- **Notes shown once on desktop** — Textarea inside collapsible section only; removed from settings panel.
- **Shared notes state** — Inline and drawer notes share the same controlled value (mobile).
- **OAuth race condition** — Proxy detection is synchronous so dashboard redirect can't fire before bounce-back completes.

## [0.2.4] - 2026-04-03

### Fixed
- **Timer: timezone bug causing stuck-at-zero** — `toIso()` stored UTC timestamps without the `Z` suffix, so `new Date()` in the browser parsed them as local time. On UTC-5, `startedAt` appeared 5 hours in the future, making elapsed time negative (clamped to 0). Added `utc()` adapter to normalize all DB timestamps to proper ISO 8601 with `Z` suffix.
- **Timer: didn't persist across page refresh** — Rewrote `useTimer` hook to compute elapsed from the DB-stored `startedAt` timestamp on each tick via a ref, instead of initializing with `useState(initialSeconds)` which ignored updates after mount.
- **Negative workout durations** — Added `Math.max(0, ...)` guard in the workout completion service to prevent negative `duration_sec` values.
- **Set delete in batch form (template/planned)** — The `useWorkout` hook's `refetchInterval` shared the same query key as the batch form's data query, causing `reset()` to fire every 30 seconds and wipe unsaved changes. Added a `formInitialized` ref to only populate the form once on initial data load.

### Improved
- **Mobile responsiveness** — Fixed horizontal overflow on workout and exercise pages at mobile sizes: switched grid columns from `1fr` to `minmax(0,1fr)`, made stat cards responsive (`grid-cols-2 sm:grid-cols-3`), added `overflow-hidden` to card containers, converted read-only set rows to a proper grid layout, and added `overflow-x-hidden` to the app layout.

## [0.2.3] - 2026-03-29

### Performance
- **Workout list: eliminated N+1 queries** — Dashboard workout list was doing ~1100 sequential queries through the SQLocal web worker (1 per workout + 2 per exercise) taking ~7 seconds for 92 workouts. New `listFast()` method uses 3 JOINed queries and in-memory grouping. Expected improvement: 7s -> sub-second.

## [0.2.2] - 2026-03-28

### Performance
- **Sync: transaction batching** — Pull now wraps all changeset inserts in a single SQLite transaction. Previously each INSERT auto-committed with an OPFS flush. Single commit at end of batch is 10-100x faster for bulk syncs.
- **Sync server: D1 batch writes** — Push endpoint now uses Cloudflare D1's `batch()` API instead of individual `prepare().run()` calls in a loop. Single round-trip to D1 for all changesets.

### Fixed
- **Sync: pagination stalling** — Replaced `created_at >` cursor with compound cursor `(created_at, id)`. The old query skipped changesets sharing the same timestamp, causing sync to permanently stall (e.g., 88 of 91 workouts synced). Server pull endpoint now accepts `afterId` parameter for precise pagination.
- **Sync: error resilience** — Individual changeset apply errors are now caught and logged instead of aborting the entire batch. Previously a single bad changeset would stop all remaining changesets from being applied.

## [0.2.1] - 2026-03-28

### Fixed
- **Sync: batch draining** — Push and pull now loop until all changesets are sent/received in a single sync cycle, instead of processing only 100 per 60-second interval. Batch size increased from 100 to 1000.
- **Sync: progress reporting** — Added `SyncProgress` callback to `SyncClient` with phase, batch count, and total items. `SyncStatus` UI now shows "Downloading (N items)" or "Uploading (N items)" during sync.
- **Sync: import recording** — Data imports (Hevy CSV, Strong CSV, Skwotty JSON) now record sync changes via `maybeRecordSyncChange()`, so imported workouts are pushed to the sync server and available on other devices.
- **Sync: FK constraint errors** — Foreign key checks are disabled during sync pull (`PRAGMA foreign_keys = OFF/ON`) to handle changesets arriving with parent rows missing from the current batch.
- **Sync: changeset ordering** — Changesets are sorted by table dependency order (exercises > workouts > workout_exercises > workout_sets) before applying, preventing FK violations within a batch.
- **Sync server: batch size** — Pull endpoint LIMIT increased from 100 to 1000 per request.

## [0.2.0] - 2026-03-28

### Fixed
- **COEP headers** — Changed `Cross-Origin-Embedder-Policy` from `credentialless` to `require-corp` in `vercel.json` and `public/_headers`. SQLocal requires `require-corp` for OPFS/SharedArrayBuffer access. Safe because the app has no cross-origin resources.

### Reverted
- **@subframe7536/sqlite-wasm migration** — Attempted migration from SQLocal to `@subframe7536/sqlite-wasm` with IndexedDB storage was fully reverted due to critical stability issues: concurrent access crashes (RuntimeError: unreachable), IDB version conflicts between VFS types, and memory corruption on page refresh. SQLocal remains the browser SQLite engine.

## [0.1.0] - 2026-03-05

### Added
- Initial release with local-first workout tracking
- SQLocal (wa-sqlite + OPFS) for browser persistence
- Optional cloud sync via Cloudflare Workers + D1
- Google OAuth redirect flow for sync authentication
- Data import from Hevy CSV, Strong CSV, and Skwotty JSON
- Dashboard, exercises, templates, workout builder, analytics
- PWA support with offline capability
