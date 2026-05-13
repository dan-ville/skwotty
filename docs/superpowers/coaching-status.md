# Coaching Feature — Status

> **For future agents:** This is the current state of the coaching feature build. Start here when picking the work back up.

## Source of truth

- **Spec:** [`docs/superpowers/specs/2026-05-11-coaching-ui-design.md`](specs/2026-05-11-coaching-ui-design.md) — full design covering phases 1–3 (coach roster, client detail, program builder calendar + drawer, client-side view).
- **Roadmap items:** `ROADMAP.md` §12 (Client Progression Analytics) and §13 (Periodization Intelligence) cover deferred phases 4–5. Brainstorm separately when ready.
- **Plan files:** `docs/superpowers/plans/2026-05-11-coaching-*.md` (one per phased plan).

## Plan status

| Plan | Scope | Status | Branch |
|------|-------|--------|--------|
| **Plan 1 — Foundation (data + API)** | Schema, DTOs, helpers, `/v1/coaching/*` endpoints | ✅ Complete (17/17 tasks) | `feat/coaching-foundation` (18 commits, not pushed) |
| Plan 2 — Coach roster + invite flow UI | `/coaching/clients` page, invite modal, sidebar visibility, hooks | Not started | — |
| Plan 3 — Client detail page (no calendar yet) | `/coaching/clients/[id]` shell, KPI strip, tabs (Notes, Settings, History) | Not started | — |
| Plan 4 — Program builder | Calendar (Week / Block / Month) + drawer (Build / Notes / History tabs) + drag-to-copy | Not started | — |
| Plan 5 — Client side | `/coaching/my-coach`, today's hero, week strip, recent activity | Not started | — |
| Plan 6 — Polish & edge cases | Search/filter, dual-role sidebar, a11y, responsive, e2e | Not started | — |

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

**Tests:** 77 passing (Vitest). Integration tests in `coaching.test.ts` gracefully skip when `TEST_SESSION_ID` env isn't set.

## Known follow-ups (carry into future plans)

1. **KPI `dayOfWeek` math drift.** `loadKpisForClient` (`coaching.ts`) treats `dayOfWeek` as an offset from `program.startDate` rather than a literal weekday (0=Sun…6=Sat). When `startDate` isn't a Sunday, planned-workout dates drift by up to 6 days. Approximately correct at week-level, but revisit when wiring up the calendar UI — likely needs to anchor to the Sunday of week 1.
2. **N+1 in `loadKpisForClient` (per client)** and in `GET /program-workouts/:id/history` (per clone). Acceptable for MVP. Flatten with `inArray` batches when a coach has >10 clients or a workout has >20 clones.
3. **Email stub** — `sendInviteEmail` just `console.log`s. Pick a provider (Postmark / Resend / etc.) and wire it. Suggest doing this once first beta coach signs up.
4. **Invite claim non-transactional** — Neon HTTP driver doesn't support multi-statement transactions in one request. Three-step sequence (insert coach_client, insert program, mark invite claimed) has a partial-write window. For now: the unique partial index prevents duplicate programs; an orphan coach_client is harmless. Long term, switch to Neon WebSocket driver or a stored procedure for this endpoint.
5. **CLAUDE.md was deleted** during Plan 1 brainstorm because it was stale (referenced Prisma + SQLite + Next.js). If you want a fresh one, run `/init` against the current code; the actual stack is Drizzle + Postgres + Hono + Vite + TanStack Router.

## How to pick this up

**Before doing anything:**
1. Read the spec.
2. Check this status doc.
3. `git log feat/coaching-foundation ^master` to see all the commits.

**To resume work:**
- If the branch hasn't been pushed/merged yet, decide first: merge to master, or stay on feature branch through Plan 6.
- For Plan 2: invoke `superpowers:writing-plans` with the spec + this status doc as input. The plan file goes at `docs/superpowers/plans/YYYY-MM-DD-coaching-coach-roster.md`. Subagent-driven execution worked well for the gnarly tasks in Plan 1; for UI plans, hybrid (subagent for routing/state, inline for components) likely fits.

**To test before merging:**
- Schema sanity: `psql $DATABASE_URL` → `\dt` and `\d workouts` to confirm the migration applied.
- Deploy + smoke: `cd packages/api && npx wrangler deploy` then curl the endpoints. Email stub fires in `wrangler tail`.
- Run tests: `cd packages/api && pnpm test` (will hit deployed API by default; needs `TEST_SESSION_ID` for the auth-requiring tests).

**Authorization rules in force on this repo:**
- Don't push or merge without explicit ask.
- Don't change `CLAUDE.md` / `MEMORY.md` content without context.
- Commits per task are pre-authorized within a single Plan execution.
