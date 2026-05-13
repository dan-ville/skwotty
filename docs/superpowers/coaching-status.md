# Coaching Feature — Status

> **For future agents:** This is the current state of the coaching feature build. Start here when picking the work back up.

## Source of truth

- **Spec:** [`docs/superpowers/specs/2026-05-11-coaching-ui-design.md`](specs/2026-05-11-coaching-ui-design.md) — full design covering phases 1–3 (coach roster, client detail, program builder calendar + drawer, client-side view).
- **Roadmap items:** `ROADMAP.md` §12 (Client Progression Analytics) and §13 (Periodization Intelligence) cover deferred phases 4–5. Brainstorm separately when ready.
- **Plan files:** `docs/superpowers/plans/2026-05-11-coaching-*.md` (one per phased plan).

## Plan status

| Plan | Scope | Status | Notes |
|------|-------|--------|-------|
| **Plan 1 — Foundation (data + API)** | Schema, DTOs, helpers, `/v1/coaching/*` endpoints | ✅ Complete | API deployed; 79 tests passing |
| **Plan 2 — Coach roster + invite flow UI** | `/coaching/clients` page, invite modal, public `/coaching/invite/[token]`, sidebar visibility, hooks | ✅ Complete | Plan at `2026-05-13-coaching-coach-roster.md` |
| **Plan 3 — Client detail page (no calendar)** | `/coaching/clients/[id]` with KPI strip, tabs (Program/Progress/History/Notes/Settings), notes autosave, lifecycle actions, deviation summaries, `coach_clients.notes` column + `/clients/:id/notes` + `/clients/:id/history` endpoints | ✅ Complete | Plan at `2026-05-13-coaching-client-detail.md` |
| **Plan 4-MVP — Program builder (simplified)** | Week-grouped list view inside Program tab, add-workout modal (week/day/name/type), expand-by-week, delete, "Edit exercises →" link to existing `/templates/$id/edit` | ✅ Complete | Plan at `2026-05-13-coaching-program-builder-mvp.md`. Polished calendar/drawer/drag deferred to "Plan 4-polish" |
| **Plan 5 — Client side `/coaching/my-coach`** | Three states (empty / pending invites / active); coach header, today's hero with Start, this-week strip, recent activity. `/coaching` redirect repointed | ✅ Complete | Plan at `2026-05-13-coaching-my-coach.md` |
| Plan 4-polish — Calendar + drawer + drag | Three-view calendar (Week/Block/Month), workout-builder drawer (Build/Notes/History tabs), `@dnd-kit` drag-to-copy, Alt-drag across weeks | Deferred | Existing list view covers MVP; revisit when there's user demand |
| Plan 6 — Polish & edge cases | Inline exercise editing (no bouncing to /templates/edit), filter program-source templates out of standalone templates page, read-only program view for clients, real messaging, email provider integration, dual-role sidebar refinements, a11y, e2e | Deferred | Each item is independent — pick when needed |

## What landed in Plan 1

**Database (Postgres / Drizzle):**
- `workouts`: added `workout_type` (default `strength`) and `program_workout_id` (FK to program_workouts) + index
- `program_workouts`: added `notes`
- `coach_clients`: added `accepted_at`, `paused_at`, `ended_at`; default status `pending` → `active`
- `programs`: status default `draft` → `active`; unique partial index `uniq_programs_active_per_pair` enforces one program per (coach, client) pair where status ≠ archived
- New `coaching_invites` table with token + expiration + claim tracking
- Migration applied to live Neon DB

**API endpoints (all under `/v1/coaching/*` except the noted public one):**
- Invites: `POST /invites`, `GET /invites` (sent + received), `DELETE /invites/:id`, `POST /invites/:id/resend`, `POST /invites/:token/claim`, **public** `GET /v1/coaching-public/invites/:token`
- Coach-client: `GET /clients`, `GET /clients/:clientId` (both with KPI strip), `PUT /clients/:id/pause`, `PUT /clients/:id/resume`, `DELETE /clients/:id`
- Programs: `GET /clients/:clientId/program`, `PUT /programs/:id`, `POST /programs/:id/expand`
- Program workouts: `GET /programs/:id/workouts?fromWeek=&toWeek=`, `POST /programs/:id/workouts`, `PUT /program-workouts/:id`, `DELETE /program-workouts/:id`, `POST /program-workouts/:id/copy`, `POST /program-workouts/:id/start`
- Client-side: `GET /my-coach`, `GET /program-workouts/:id/history`

**Code:**
- `packages/api/src/routes/coaching.ts` (~750 lines)
- `packages/api/src/lib/` — `invite-token.ts`, `email.ts`, `coaching-kpis.ts`, `coaching-deviation.ts`
- `packages/api/tests/` — `invite-token.test.ts`, `coaching-kpis.test.ts`, `coaching-deviation.test.ts`, `coaching.test.ts`
- `packages/core/src/dto/coaching.dto.ts` rewrites; `PROGRAM_STATUSES` in `constants.ts` updated to `["active","paused","archived"]`

**Tests:** 79 passing API-side (Vitest). Integration tests in `coaching.test.ts` gracefully skip when `TEST_SESSION_ID` env isn't set.

## What landed in Plans 2-5

**API additions (Plan 3):**
- `coach_clients`: added `notes text NOT NULL DEFAULT ''` column. Migration `0001_absurd_starbolt.sql` applied to live Neon DB.
- `PUT /v1/coaching/clients/:clientId/notes` — coach updates private notes.
- `GET /v1/coaching/clients/:clientId/history` — chronological client workouts that linked to a program workout, with deviation diffs.

**Web (Plans 2 + 3 + 4-MVP + 5):**
- Routes: `_app/coaching/clients.index.tsx` (roster), `_app/coaching/clients.$clientId.tsx` (detail with URL-search-param-driven tab), `_app/coaching/my-coach.tsx` (client landing), public `coaching.invite.$token.tsx`. `_app/coaching/index.tsx` redirects by role.
- Hooks: `useCoachingClients`, `useCoachingClient` (with notes mutation), `useClientHistory`, `useCoachingInvites`, `usePublicInvite`, `useClaimInvite`, `useCoachingRoles`, `useProgramWorkouts` (with create/update/delete/expand), `useMyCoach` (with `startWorkout`).
- Pure helpers (TDD'd, +23 tests): `formatRelativeTime`, `lastLoggedDotColor`, `filterAndSearchClients`, `formatDeviationSummary`.
- Components: `ClientList`, `ClientCard`, `InviteCard`, `InviteModal`, `ClientDetailHeader`, `ClientKpiStrip`, `ClientDetailTabs` (+ NotesTab/SettingsTab/HistoryTab/ProgramTab/ProgressTab), `ProgramWorkoutsView`, `ProgramWorkoutRow`, `AddProgramWorkoutModal`, `CoachHeader`, `TodayHero`, `WeekStrip`, `RecentActivityList`, `PendingInviteCard`, shared `StatusPill`/`RelativeTime`.
- Sidebar "Coaching" entry now driven by real `useCoachingRoles()` (isCoach OR isClient).

**Tests:** 89 web-side passing (Vitest).

## Known follow-ups (carry into future plans)

1. **KPI `dayOfWeek` math drift.** `loadKpisForClient` (`coaching.ts`) treats `dayOfWeek` as an offset from `program.startDate` rather than a literal weekday (0=Sun…6=Sat). When `startDate` isn't a Sunday, planned-workout dates drift by up to 6 days. Approximately correct at week-level, but revisit when wiring up the calendar UI — likely needs to anchor to the Sunday of week 1.
2. **N+1 in `loadKpisForClient` (per client)** and in `GET /program-workouts/:id/history` (per clone). Acceptable for MVP. Flatten with `inArray` batches when a coach has >10 clients or a workout has >20 clones.
3. **Email stub** — `sendInviteEmail` just `console.log`s. Pick a provider (Postmark / Resend / etc.) and wire it. Suggest doing this once first beta coach signs up.
4. **Invite claim non-transactional** — Neon HTTP driver doesn't support multi-statement transactions in one request. Three-step sequence (insert coach_client, insert program, mark invite claimed) has a partial-write window. For now: the unique partial index prevents duplicate programs; an orphan coach_client is harmless. Long term, switch to Neon WebSocket driver or a stored procedure for this endpoint.
5. **CLAUDE.md was deleted** during Plan 1 brainstorm because it was stale (referenced Prisma + SQLite + Next.js). If you want a fresh one, run `/init` against the current code; the actual stack is Drizzle + Postgres + Hono + Vite + TanStack Router.

## How to pick this up

**Branch state:** `feat/coaching-foundation` is pushed; PR #1 is open against `master` covering Plans 1-5 (83 commits).

**To resume work:**
- Decide first: merge PR #1, or keep stacking on the branch.
- Plan 4-polish (calendar + drawer + drag) is the natural next major piece — only worth doing once user demand justifies the cost.
- Plan 6 polish items are all independent; pick whichever is most painful.

**To test the feature end-to-end manually:**
1. Sign in as user A (mark `isCoach=true` via Settings or directly in DB).
2. Visit `/coaching` → redirects to `/coaching/clients`. Click "+ Invite client", enter user B's email, "Copy link instead".
3. Open the link in another browser session, sign in as user B → invite auto-claims → lands on `/coaching/my-coach`.
4. As coach (user A): click the new client card → goes to `/coaching/clients/:userBId`. KPI strip + tabs render.
5. Program tab → "+ Add workout" → fill name/week/day/type → "Create & add exercises" → bounces to `/templates/:sourceId/edit`. Add exercises with sets, save.
6. As client (user B): refresh `/coaching/my-coach`. Today's hero shows the workout if the day-of-week matches. "Start" creates a clone and lands on `/workout/$id/live`.
7. Complete the workout. Back as coach: History tab shows the completed workout with deviation summary.

**Authorization rules in force on this repo:**
- Don't push or merge without explicit ask. PR #1 is currently up to date with all of Plans 1-5.
- Don't change `CLAUDE.md` / `MEMORY.md` content without context.
- Commits per task are pre-authorized within a single Plan execution.
