# Coaching UI — Design Spec

## Overview

Build the coaching surface in the web app: a coach can invite clients, view their client roster, and design+manage an evergreen program for each client through a calendar interface with a side-drawer workout builder. The client receives a read-only view of their assigned program with a "today's workout" CTA that drops them into the existing live workout flow against a cloned instance.

This spec covers **phases 1–3 of a five-phase coaching vision**. Phases 4 (deep client progression analytics) and 5 (periodization intelligence) are deferred to the roadmap and will be designed in a follow-up brainstorm.

### What's in scope (this spec)

- Coach-side surfaces: client list, invite flow, client detail page, program calendar, workout-builder drawer, history tab with deviation tracking
- Client-side surfaces: "My Coach" landing page with today's workout, week strip, recent activity, read-only program calendar, invite accept/decline
- Data model additions: `coaching_invites` table, `workout_type` field on workouts, single-evergreen-program constraint
- API endpoints under `/v1/coaching/*`
- TanStack Router routes under `/coaching/*`

### What's out of scope (deferred)

- Deep client progression analytics (per-exercise charts, weight/reps/RPE/PR trends over time) → roadmap item 12
- Periodization intelligence / science-driven program recommendations → roadmap item 13
- Messaging between coach and client (UI shows placeholder "Message" buttons only)
- Marketplace / program subscriptions — separate concept, lives at `/program`, untouched here
- Self-coached programs at `/program` — untouched; existing placeholder routes stay placeholder

### Constraints established during brainstorm

- **One evergreen program per coach–client pair.** No fixed end date. Coach can update at any time. No multiple parallel programs — hypertrophy, cardio, and mobility all live as workouts inside the single program, differentiated by `workoutType`.
- **Plan is canonical, log is a clone.** `ProgramWorkout` references a `workouts` row with `status="template"`. When the client taps Start, we clone that template into a fresh `Workout` (status `in_progress`, owned by client, linked back to the program workout). Past instances are immutable history. The coach can keep editing the plan; that doesn't touch past clones.
- **Client can never edit the plan.** They can adjust their own log clone (swap an exercise, add a set, drop one) — those deviations are surfaced to the coach in the History tab.
- **Both coach and client roles in scope.** A user may be either, both, or neither at any time.

## Information Architecture

### Routes (TanStack Router, file-based)

```
packages/web/src/routes/_app/coaching/
├── index.tsx                       → redirects to /coaching/clients (if coach) or /coaching/my-coach (otherwise)
├── clients/
│   ├── index.tsx                   → coach's client roster + invite modal
│   └── $clientId.tsx               → client detail page (tabs: Program / Progress / History / Notes / Settings)
├── my-coach.tsx                    → client-side landing (today's workout + week strip + recent activity)
└── invite/
    └── $token.tsx                  → invite accept/decline landing (works signed-out, prompts auth if needed)
```

Directory-with-`index.tsx` style matches the existing `coaching/programs/new` placeholder pattern already in the repo.

### Sidebar

A single "Coaching" entry in the existing sidebar. Visibility logic:

- If `user.isCoach === true` OR the user has any non-archived `coachClients` rows where they're the client → show "Coaching" in the sidebar
- Otherwise hidden (no coach relationship, no clients)

When the user has both roles (they coach others AND are coached), the index route's redirect lands them on `/coaching/clients` by default. A subtle "Viewing my coach? →" link on that page jumps to `/coaching/my-coach`.

## Data Model Changes

### Modify `programs`

| Column | Change | Notes |
|--------|--------|-------|
| `weeks` | Becomes max(`program_workouts.week_number`); stored as cache, auto-grows | Coach can extend the calendar indefinitely. UI shows whatever weeks exist; "+ next week" creates blank slots. |
| `status` | Values: `active`, `paused`, `archived` (no more `draft`); default changes from `draft` to `active` | A program is created at status `active` the moment a coach-client relationship is accepted, even before any workouts are added. |
| `(coach_id, client_id)` | Add **unique partial index** where `status != 'archived'` | Enforces "one evergreen program per coach-client pair." |
| `start_date` | Stay as text (ISO date); set when first program workout is added or on relationship accept | Anchors week_number/day_of_week to real dates. |

### Modify `program_workouts`

| Column | Change |
|--------|--------|
| `notes` | **New** — `text NOT NULL DEFAULT ''`. Coach-facing per-workout notes shown to the client in their hero card and the drawer's Notes tab. |
| `source_workout_id` | Already exists. Required for non-empty days. Points to a `workouts` row with `status="template"`. |

### Modify `workouts`

| Column | Change |
|--------|--------|
| `workout_type` | **New** — `text NOT NULL DEFAULT 'strength'`. Enum-like: `strength`, `cardio`, `mobility`, `conditioning`, `other`. Drives calendar color coding. |
| `program_workout_id` | **New** — `text REFERENCES program_workouts(id) ON DELETE SET NULL`. Populated on cloned instances so we can backlink a log to its plan for deviation diffs and history. NULL on standalone workouts. |
| `status` | Accepts new value `template` | Already in use per existing pattern; document it formally here. |

### Modify `coach_clients`

| Column | Change |
|--------|--------|
| `accepted_at` | **New** — `timestamptz` nullable. Set when invite is claimed. |
| `paused_at` | **New** — `timestamptz` nullable. Used when coach toggles pause from Settings tab. |
| `ended_at` | **New** — `timestamptz` nullable. Set when coach or client ends the relationship; row is preserved for history. |
| `status` | Values: `pending`, `active`, `paused`, `ended` | `pending` only used for legacy/edge cases — the new flow creates the row at `active` upon invite claim. |

### New table: `coaching_invites`

| Column | Type | Notes |
|--------|------|-------|
| `id` | `text PK` | UUID |
| `coach_id` | `text FK → users` ON DELETE CASCADE | |
| `email` | `text` | Required. Lowercased on insert. |
| `token` | `text UNIQUE` | URL-safe random 32-byte token. Used for the magic link. |
| `message` | `text NOT NULL DEFAULT ''` | Optional welcome note the coach attaches. |
| `expires_at` | `timestamptz` | Default `created_at + 30 days`. |
| `claimed_at` | `timestamptz` nullable | Set when invite is accepted. |
| `claimed_by_user_id` | `text FK → users` nullable | The user who accepted (may not match `email` if they signed up with a different one). |
| `created_at` | `timestamptz` default `NOW()` | |

Indexes: `(coach_id, claimed_at)`, `(token)`.

### Migration ordering

1. Add `workout_type` to `workouts` (default `strength`, backfill all existing rows).
2. Add `program_workout_id` to `workouts`.
3. Add `notes` to `program_workouts`.
4. Add `accepted_at`, `paused_at`, `ended_at` to `coach_clients`; backfill `accepted_at = created_at` for existing rows with `status='active'`.
5. Create `coaching_invites` table.
6. Add unique partial index on `programs(coach_id, client_id) WHERE status != 'archived'`.

All migrations are additive — no rename or removal — so they're safe to run against existing data.

## Coach-Side Surfaces

### `/coaching/clients` — Client roster

Layout:

- **Header**: page title "Your Clients", subtitle showing active count + pending invite count, search input, primary "+ Invite client" button.
- **Filter chips**: `All`, `Active`, `Pending`, `Paused`, `Archived` — counts beside each.
- **Client cards** in a responsive 2-column grid (1 column on narrow viewports):
  - Avatar (initials, color seeded from user id), name, last-logged relative time.
  - Status dot: green if logged in last 7 days, amber if 7–14, red if >14.
  - Mini-KPI strip: `This wk` (completed/planned), `Adherence` (last 30 days %), `Avg RPE` (last 7 days).
  - Click → `/coaching/clients/[clientId]`.
- **Pending invite cards** appear inline in the grid with a dashed border and amber accent. Inline actions: Copy link, Resend, Cancel.

### Invite-client modal

Triggered from "+ Invite client". Fields:

- Client email (required, validated)
- Optional welcome note (textarea)
- Footer actions: `Cancel`, `Copy invite link instead`, `Send invite` (primary)

`Send invite` calls `POST /v1/coaching/invites`. The response includes the invite link and the email is fired server-side (Postmark or equivalent — pick during implementation). `Copy invite link instead` skips email entirely, returns the same response, and copies `https://app.skwotty.com/coaching/invite/[token]` to clipboard so the coach can share via any channel.

### `/coaching/invite/[token]` — Invite landing

Public route (no auth required to land). Renders:

- Coach name and avatar ("Dani wants to coach you").
- Optional welcome message.
- Two CTAs: `Accept` / `Decline`.
- If not signed in: clicking Accept routes through sign-in/sign-up first, then auto-claims on return.
- If already signed in: Accept calls `POST /v1/coaching/invites/[token]/claim` → creates `coach_clients` row (status `active`), creates an empty `programs` row, redirects to `/coaching/my-coach`.

### `/coaching/clients/[clientId]` — Client detail

Layout:

- **Header**: avatar, name, "coaching since" date, status pill, last-logged indicator. Right side: `Message` (placeholder), `⋯` overflow menu (pause coaching, end relationship, archive).
- **At-a-glance KPI strip** (4 cards):
  - This week completion: `2 / 4` workouts completed
  - 30-day adherence with trend arrow vs prior 30 days
  - PRs this month with the exercise names
  - Avg RPE (last 7 days) with trend indicator
- **Tabs** (TanStack Router search-param-driven so they're deep-linkable):
  - `Program` (default) — the calendar + drawer builder
  - `Progress` — deferred (phase 4). For this spec: render an "Analytics coming soon" placeholder.
  - `History` — chronological list of the client's logged workouts that link back to program workouts. Each row shows date, workout name, deviation summary (e.g., "swapped 1 exercise · added 2 sets"), and tap-through to the workout detail page.
  - `Notes` — free-form coach notes about the client (private to the coach). Saved on blur, autosave indicator.
  - `Settings` — pause / resume program, end coaching relationship, archive past records.

### `/coaching/clients/[clientId]` — Program tab (the calendar)

The default view inside the client detail page. Three sub-views via toggle:

- **Week view** (default) — horizontal row of 7 cards, one per day of the current week. Cards are rich:
  - Date label (`Mon · May 26`)
  - Workout name (`Push C`)
  - Color-coded left bar by `workoutType`: blue=strength, green=cardio, purple=mobility, orange=conditioning, gray=other
  - Muscle group tags (top 2)
  - Top 3 exercises with `sets×reps@RPE` notation
  - `+N more` overflow
  - Status footer: `✓ Completed`, `📅 Planned`, `⚠ Skipped` (if past date with no log), or empty/`+` placeholder for rest days
  - Click → drawer opens on the right
- **Block view** — compact grid, rows = program weeks, columns = days. Each cell shows only workout name + color. Useful for seeing the whole arc at once. Click cell → opens drawer for that day.
- **Month view** — standard month-calendar layout, real dates, workout name in each cell. Click → drawer.

Calendar interactions:

- **Drag a day onto another day** → copy the workout. Server-side, this clones the source `workouts` template (a new row with `status='template'`) and creates a new `program_workouts` row pointing to it — so editing the copy never leaks back into the original. Visual hint: drop-zone highlighting on valid targets.
- **`Alt`+drag** → copy to the same day-of-week every existing week ("apply across all weeks"). For ongoing evergreen programs, this is bounded to weeks that already exist; a follow-up confirm dialog asks "Also auto-apply to future weeks as you add them?" (defer that auto-future part to implementation; design assumes manual for now).
- **"+ Next week" button** at the bottom of Block view → adds a blank week to the program (increments stored `weeks`).

### Workout-builder drawer

Slides in from the right when a day card is clicked. Width: 420px on desktop, full-screen sheet on mobile (existing pattern from the workout builder components).

Header:

- Day label (`Fri · May 30 · Week 3`)
- Workout name (editable inline)
- `workoutType` selector (dropdown: strength / cardio / mobility / conditioning / other)
- Close `✕`

Tabs:

- **Build** (default) — exercise list with drag handles + batch set rows (existing `batch-exercise-card.tsx` and `batch-set-rows.tsx` components, with light wrapper).
  - Quick-action row at top: `+ Template` (opens template picker modal — pickable from coach's existing templates, copies exercises into the day), `Copy prev` (duplicates whichever workout was on the previous occurrence of this weekday), `Save as tpl` (saves the current day as a reusable template).
  - Below: ordered exercise cards with `sets × reps @ RPE @ Rest` rows. Drag to reorder. Per-exercise overflow menu: settings (rest, bodyweight, tempo, notes), delete.
  - Footer: `+ Add exercise` (opens existing exercise picker modal).
- **Notes** — free-form text the coach attaches to this specific workout. Shown to the client in their hero card and inside their workout when they start it.
- **History** — chronological log of the client's instances of this workout across prior weeks. Each entry shows:
  - Date and completion timestamp
  - Per-exercise rows: planned vs actual (`Squat: planned 5×5@8 → did 5×5@8.5 ✓` or `Bench: planned 4×6@8 → did 3×6@8, skipped set 4 ⚠`)
  - PR badges if any
  - Deviation summary at top of each entry (`swapped 1 exercise · added 1 set · skipped 1 set`)
  - Tap an entry → full workout detail page

Footer: `Save` (primary), `Delete` (destructive, with confirm).

## Client-Side Surfaces

### `/coaching/my-coach`

The client's landing page. Renders three states based on their current coaching status:

**State A — no coach, no pending invite**: empty state with instructions ("Have a coach? Wait for their invite link, then accept it here").

**State B — pending invite(s)**: list of cards, each showing "X invited you to be their client" with `Accept` / `Decline` actions. (Direct flow when arriving via `/coaching/invite/[token]` already handles this — this state shows up if they bounced or got multiple invites.)

**State C — active coaching relationship**: the main view.

Main view layout:

- **Coach header strip**: avatar, "Your coach" label, coach name, `Message` button (placeholder).
- **Today's workout hero card** (gradient background, prominent):
  - Date and week label
  - Workout name and `workoutType` badge
  - Exercise count and estimated duration (computed from sets × estimated time per set)
  - Top-3 exercise names preview
  - Big white `Start →` button → `POST /v1/coaching/program-workouts/[id]/start` creates the clone, navigates to `/workout/[newWorkoutId]/live`
  - If a coach note exists on this workout, show it as a callout below the card with `📝 NOTE FROM COACH` label
  - If today has no planned workout: card shows "Rest day" treatment; if past planned-but-not-started: card shows "Catch up" treatment with the option to log retroactively
- **This week strip**: 7-day mini cards, completion badges (`✓` if completed, `today` highlight, `tomorrow` upcoming). Tap any → opens a read-only detail sheet (the planned exercises, no editing).
- **Recent activity**: last 5 completed program workouts with quick stats (sets, PR icons). Tap → existing workout detail page.
- **"View full program →"** link at bottom: opens a read-only version of the same calendar the coach uses, scoped to this client's program.

## API Endpoints

All routes under `/v1/coaching/*` use session-token auth. Permission rules:

- Coach endpoints: caller must be the coach on the resource.
- Client endpoints: caller must be the client on the resource.
- Invite-claim endpoints: caller must be authenticated; the email check is non-strict (a logged-in user can claim any invite they have the token for).

### Invites

```
POST   /v1/coaching/invites                   { email, message? }            → { invite, link }
GET    /v1/coaching/invites                                                   → coach: invites I sent | client: invites I received
GET    /v1/coaching/invites/[token]                                           → public, returns coach info for the landing page
POST   /v1/coaching/invites/[token]/claim                                     → creates coach_clients + empty programs row
DELETE /v1/coaching/invites/[id]                                              → coach-only, cancels an unclaimed invite
POST   /v1/coaching/invites/[id]/resend                                       → coach-only, re-fires the email
```

### Coach roster

```
GET    /v1/coaching/clients                                                   → list of coach_clients rows with embedded user + KPI summary
GET    /v1/coaching/clients/[clientId]                                        → full client detail incl. KPI strip data
PUT    /v1/coaching/clients/[clientId]/pause                                  → flips status to 'paused', sets paused_at
PUT    /v1/coaching/clients/[clientId]/resume                                 → flips status to 'active', clears paused_at
DELETE /v1/coaching/clients/[clientId]                                        → ends relationship (sets status='ended', ended_at)
```

### Program & program workouts

```
GET    /v1/coaching/clients/[clientId]/program                                → the one active program for this client
PUT    /v1/coaching/programs/[programId]                                      → update program name/description/etc.

GET    /v1/coaching/programs/[programId]/workouts?fromWeek=&toWeek=           → list program workouts within range, with linked source workout + exercises
POST   /v1/coaching/programs/[programId]/workouts                             → create a new program workout for a (weekNumber, dayOfWeek)
PUT    /v1/coaching/program-workouts/[id]                                     → edit name, workoutType, notes, exercises, sets
DELETE /v1/coaching/program-workouts/[id]                                     → remove from program (deletes source template too)
POST   /v1/coaching/program-workouts/[id]/copy                                → copy to another (weekNumber, dayOfWeek); body specifies target
POST   /v1/coaching/programs/[programId]/expand                               → add N more weeks
```

### Client side

```
GET    /v1/coaching/my-coach                                                  → returns active coach_clients row + program + today's workout
POST   /v1/coaching/program-workouts/[id]/start                               → clones source workout into a new workouts row for the client, returns the new workout id
GET    /v1/coaching/program-workouts/[id]/history                             → returns the client's prior workouts that linked to this program workout, with deviation diffs
```

### KPI computation (server-side, in the client-detail endpoint)

For each client, the API computes:

- **This week completion** = count of program_workouts in the current ISO week where a linked workout exists with `status='completed'` / total program_workouts in that week (excluding rest days)
- **30-day adherence** = (completed program workouts in last 30 days) / (planned program workouts in last 30 days), with a 30-day-prior comparison
- **PRs this month** = count of `personal_records` rows for this client where `achieved_at` is in the current month, plus their distinct exercise names (top 3)
- **Avg RPE (7d)** = average `rpe` across `workout_sets` linked through the client's workouts in the last 7 days, with a trend arrow vs prior 7

These can be computed inline for the MVP. If query cost grows, move to a materialized view later.

### Deviation diffs (for History tab)

Computed on read. Given a `program_workout` and a `workout` clone (linked via `workouts.program_workout_id`), diff:

- Exercise list — exercises in plan vs in clone (matched by exercise id and order)
- Set counts per exercise — planned vs completed
- Set completion — completed=true vs completed=false sets
- Returns a structured `Deviation` object: `{ swappedExercises: [...], addedExercises: [...], removedExercises: [...], skippedSets: [...], addedSets: [...] }`

The summary string (`swapped 1 exercise · added 1 set`) is derived from this object on the client.

## Component Breakdown (web)

New components under `packages/web/src/components/coaching/`:

```
coaching/
├── client-card.tsx                  → roster card (coach side)
├── client-list.tsx                  → roster grid + filter chips
├── invite-modal.tsx                 → invite creation modal
├── invite-card.tsx                  → pending invite card (and the receive-side variant)
├── client-detail-header.tsx         → avatar/name/status/actions
├── client-kpi-strip.tsx             → 4-card KPI row
├── client-detail-tabs.tsx           → tabs router (Program / Progress / History / Notes / Settings)
├── program-calendar/
│   ├── index.tsx                    → orchestrates view toggle + drawer
│   ├── view-toggle.tsx              → Week/Block/Month switcher
│   ├── week-view.tsx
│   ├── block-view.tsx
│   ├── month-view.tsx
│   ├── day-card.tsx                 → abridged-summary card with color coding
│   └── drag-handlers.ts             → @dnd-kit copy-to-day + alt-drag logic
├── workout-builder-drawer/
│   ├── index.tsx                    → drawer shell + tabs (Build/Notes/History)
│   ├── build-tab.tsx                → reuses batch-exercise-card + batch-set-rows
│   ├── notes-tab.tsx
│   ├── history-tab.tsx
│   ├── deviation-diff.tsx           → renders planned-vs-actual rows
│   └── quick-actions.tsx            → Template / Copy prev / Save as tpl
├── client-side/
│   ├── coach-header.tsx
│   ├── today-hero.tsx               → big Start card
│   ├── coach-note-callout.tsx
│   ├── week-strip.tsx
│   ├── recent-activity-list.tsx
│   └── pending-invite-card.tsx      → State B variant
└── shared/
    ├── workout-type-badge.tsx
    ├── status-pill.tsx
    └── relative-time.tsx
```

API hooks under `packages/web/src/lib/api/hooks/`:

```
use-coaching-clients.ts             → coach roster + per-client detail queries
use-coaching-invites.ts             → invite list, create, claim, cancel, resend
use-coaching-program.ts             → fetch program + program workouts
use-program-workout.ts              → individual program workout (CRUD + start)
use-my-coach.ts                     → client-side landing data
use-program-workout-history.ts      → history tab data with deviation diffs
```

All mutations use the existing `optimistic()` helper. Query keys extend `queryKeys.coaching.*` in `keys.ts`.

## Sync Considerations

The web app already uses Postgres via the API (no local SQLocal sync for these tables — sync is for the older local-first model). Per the recent migration commit, coaching tables live server-side. No `_sync_log` recording needed for coaching writes.

Mobile is its own surface and already has coaching scaffolding (per `feat(mobile): add program detail screen with weekly calendar view`). This spec is web-only; mobile parity is a follow-up.

## Build Sequence

Suggested phasing for implementation plans:

### Plan 1 — Foundation (data + API)

1. Drizzle migrations (schema changes above)
2. `coaching_invites` route handlers + email integration stub
3. `coach_clients` route handlers (list, pause, resume, end)
4. `programs` route handlers (get, update, expand)
5. `program_workouts` route handlers (CRUD, copy, start)
6. KPI computation helpers
7. Deviation-diff computation helpers
8. API integration tests for each route

### Plan 2 — Coach roster + invite flow

1. `/coaching/clients` route + `client-list.tsx` + `client-card.tsx`
2. `invite-modal.tsx` + `invite-card.tsx` (pending state)
3. `/coaching/invite/[token]` route + accept/decline logic
4. Sidebar visibility logic
5. `use-coaching-clients.ts` + `use-coaching-invites.ts` hooks

### Plan 3 — Client detail page (no calendar yet)

1. `/coaching/clients/[clientId]` route shell
2. `client-detail-header.tsx` + `client-kpi-strip.tsx`
3. Tabs scaffolding (`client-detail-tabs.tsx`)
4. Notes tab (simplest — autosave textarea)
5. Settings tab (pause/resume/end actions)
6. History tab (chronological log with deviation summaries)

### Plan 4 — Program builder (the meaty one)

1. `program-calendar/` shell + view toggle
2. `week-view.tsx` + `day-card.tsx` with color coding and abridged summaries
3. `workout-builder-drawer/` shell + Build tab (wired to batch-exercise components)
4. Notes tab + History tab inside the drawer
5. Quick actions (Template picker, Copy prev, Save as tpl)
6. Drag-to-copy via @dnd-kit
7. Block view + Month view
8. `+ Next week` expansion

### Plan 5 — Client side

1. `/coaching/my-coach` route
2. `today-hero.tsx` with Start button → wire to `program-workouts/[id]/start`
3. `coach-note-callout.tsx`
4. `week-strip.tsx`
5. `recent-activity-list.tsx`
6. Read-only program calendar view (reuses coach calendar components in read-only mode)
7. Empty-state and pending-invite-state variants

### Plan 6 — Polish & edge cases

1. Search and filter chips on client list
2. Sidebar visibility refinements (dual-role users)
3. Loading states, error states, empty states
4. Accessibility pass (keyboard nav for calendar, focus management for drawer)
5. Responsive layouts (drawer becomes bottom sheet on mobile)
6. End-to-end test for the coach flow and the client flow

Each plan is sized to be executable independently with its own review gate.

## Risks & Open Questions

- **Invite emails**: requires picking a transactional email provider (Postmark, Resend, etc.) and wiring it into the Worker. Suggest a stub that logs to console first; production email is a small follow-up.
- **`Alt`-drag "apply across all weeks"**: bounded to existing weeks in this spec. Auto-applying to weeks added in the future is a separate feature (templated weekday pattern) — defer.
- **Deviation diff cost**: computed on each History tab render. Should be cheap for typical workouts (5–10 exercises) but watch p95 latency once we have real data; cache per `(program_workout_id, workout_id)` if needed.
- **Permission edge cases**: a client logs against a workout *not* linked to their program (standalone). Make sure `program_workouts/[id]/start` rejects if the caller isn't the program's client.
- **Plan edits while a clone exists**: a clone is an independent `workouts` row (its own exercises/sets). If the coach edits the plan after the client has already started or completed that week's clone, only future clones reflect the change — the existing clone is untouched. This is the intended behavior; document it in client-facing copy if it ever surfaces as a "why did my workout change" question.

## Out of Scope — Roadmap Capture

Phases 4 and 5 of the coaching vision are captured in `ROADMAP.md` as items 12 and 13 respectively:

- **Item 12 — Client Progression Analytics**: per-exercise charts (weight, reps, RPE over time), PR history, comparison-to-prior-weeks views inside the `Progress` tab. Will surface inside the drawer's History tab as charts in addition to the current row-by-row list.
- **Item 13 — Periodization Intelligence**: science-aware programming suggestions (hypertrophy volume landmarks per muscle group, strength wave loading, fat-loss caloric estimates, cardio Z2/Z3 mix), block-level overview with intensity/volume bars, automatic deload detection.

Both will brainstorm separately once phases 1–3 are live and we have real usage data.
