# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Skwotty — A full-stack exercise tracker web app for logging workouts, tracking progress, and crushing personal records.

## Tech Stack

- **Framework**: Next.js 16 (App Router) + TypeScript
- **Styling**: Tailwind CSS v4 + custom dark theme
- **Database**: SQLite via Prisma 7 + better-sqlite3 adapter
- **Auth**: NextAuth.js v5 (beta) with credentials provider
- **State**: TanStack Query + React Context
- **Drag & Drop**: @dnd-kit
- **Charts**: Recharts
- **Validation**: Zod
- **Icons**: Lucide React

## Key Commands

- `npm run dev` — Start dev server
- `npm run build` — Production build
- `npm run db:migrate` — Run Prisma migrations
- `npm run db:seed` — Seed exercise library (55 exercises)
- `npm run db:studio` — Open Prisma Studio

## Architecture

### Directory Structure

- `src/app/(app)/` — Authenticated app routes (dashboard, exercises, templates, workout, analytics, program, coaching, settings)
- `src/app/api/` — REST API routes
- `src/components/` — UI components (`ui/`) and feature components (`workout/`, `exercises/`, `layout/`)
- `src/lib/` — Utilities, auth, db, hooks, validators
- `src/lib/api/` — API layer (client classes, hooks, types, query keys)
- `src/generated/prisma/` — Prisma generated client (don't edit)
- `prisma/schema.prisma` — Database schema

### API Layer (`src/lib/api/`)

The API layer follows a 3-tier pattern:

1. **Client classes** (`client/*.ts`) — Thin HTTP wrappers extending `BaseClient`. Each domain (workouts, exercises, templates, etc.) has its own client class. The `BaseClient` handles fetch, JSON parsing, and error wrapping into `ApiError`.
2. **Hooks** (`hooks/*.ts`) — TanStack Query hooks that use the client classes. Each hook returns query data + mutation objects. Mutations use the `optimistic()` helper for optimistic updates.
3. **Types** (`types.ts`) — API response types (wire-format). Mutation input types are also defined here.

Key exports from `src/lib/api/index.ts`: `useWorkout`, `useWorkouts`, `useExercises`, `useTemplates`, `usePrograms`, `useProgram`, `useCoaching`, `useAnalytics`, `useUser`, `api`, `ApiError`, `queryKeys`.

### Optimistic Update Pattern

The `optimistic()` helper in `src/lib/api/hooks/optimistic.ts` generates `onMutate`/`onError`/`onSettled` callbacks. Usage:

```ts
useMutation({
  mutationFn: ...,
  ...optimistic(queryClient, key, (old, vars) => updatedData),
})
```

It cancels in-flight queries, snapshots previous data, applies the updater optimistically, rolls back on error, and invalidates on settle.

### Query Keys

Centralized in `src/lib/api/keys.ts` via `queryKeys` factory. All hooks reference these — never hardcode key arrays.

## Database

Prisma 7 with SQLite requires the `@prisma/adapter-better-sqlite3` driver adapter. The PrismaClient is initialized in `src/lib/db.ts` with the adapter pattern.

### Core Models & Relations

- **User** — has exercises, templates, workouts, personalRecords; coach/client relations
- **Exercise** — library items (seeded + custom per-user); linked to templateExercises and workoutExercises
- **Template** — reusable workout blueprints with ordered TemplateExercises, each with TemplateSets
- **Workout** — actual workout sessions; `status` field: `"in_progress"` or `"completed"`; has WorkoutExercises > WorkoutSets
- **PersonalRecord** — tracked per exercise per user; types: `max_weight`, `estimated_1rm`, `max_volume`; created on workout completion
- **Program/ProgramWorkout** — coach-assigned multi-week programs linking templates to specific days
- **CoachClient/CoachingInvite** — coaching relationship system

### Workout Lifecycle

1. **Create**: POST `/api/workouts` — optionally from a template (copies exercises/sets). Status starts as `"in_progress"`.
2. **Live session**: `/workout/[id]/live` page — timer, add/remove exercises, complete sets (autosaved via PUT to set endpoint).
3. **Complete**: PUT `/api/workouts/[id]` with `{ status: "completed" }` — calculates duration, checks for PRs (max_weight, estimated_1rm, max_volume).
4. **View**: `/workout/[id]` page — read-only summary with stats, or edit mode for retroactive changes.

### Cascade Deletes

All child records use `onDelete: Cascade` — deleting a Workout cascades to WorkoutExercises > WorkoutSets. Same for Templates > TemplateExercises > TemplateSets.

## API Route Patterns

All API routes follow the same structure:
1. Auth check: `const session = await auth(); if (!session?.user?.id) return 401;`
2. Ownership check: `findFirst({ where: { id, userId } })` — ensures user owns the resource
3. Prisma operation with includes for nested data
4. Try/catch with console.error and 500 response

Route params in Next.js 16: `{ params }: { params: Promise<{ id: string }> }` — must `await params`.

## Component Patterns

- **Modals**: Inline components controlled by boolean state, rendered as fixed overlays with `bg-black/60` backdrop
- **Confirmation**: Uses `confirm()` browser dialog for destructive actions (remove exercise, etc.)
- **Toast**: Custom toast system via `useToast()` from `src/components/ui/toast.tsx`
- **Form inputs**: Direct state + onBlur save pattern (no form libraries)
- **Loading states**: Spinner (`animate-spin rounded-full border-2`) centered in viewport

## Design Principles

- Dark-mode first (gym-friendly)
- Large touch targets (min 44px) for sweaty-hand gym use
- Autosave on every set completion
- Previous workout overlay for progressive overload tracking
- RPE/RIR tracking is optional but integrated
- Cards use `rounded-xl border border-border bg-card` pattern
- Buttons: primary (`bg-primary`), destructive (`text-destructive hover:bg-destructive/10`), ghost (`hover:bg-secondary`)
- Font mono for numeric values (weights, reps, timers)

## Sync Architecture

### Overview

Optional cloud sync via Cloudflare Workers + D1. Local-first: all data lives in browser SQLite (SQLocal/OPFS), sync is opt-in via Google OAuth.

### Sync Flow

1. **Recording**: Every mutation in `services.ts` calls `maybeRecordSyncChange()` which writes to the local `_sync_log` table (no-ops if sync not initialized)
2. **Push**: `SyncClient.push()` reads unsynced rows from `_sync_log`, sends to `POST /sync/push` in batches of 1000, marks as synced
3. **Pull**: `SyncClient.pull()` fetches from `GET /sync/pull?deviceId=X&since=T`, applies changesets locally via `applyRemoteChangeset()`
4. Both push and pull **loop until drained** — all pending changes sync in one cycle

### Key Files

- `packages/core/src/sync/sync-client.ts` — `SyncClient` class with push/pull/init/start/stop
- `packages/core/src/sync/conflict-resolution.ts` — `applyRemoteChangeset()`, `sortChangesetsByDependency()`, `TABLE_COLUMNS` whitelist
- `packages/web/src/lib/sync/sync-context.tsx` — React context provider, creates `SyncClient` on account connect
- `packages/web/src/lib/sync/sync-recorder.ts` — `maybeRecordSyncChange()` wrapper (safe no-op when sync not initialized)
- `packages/sync-server/src/routes/sync.ts` — Cloudflare Worker endpoints for push/pull

### Sync Constraints

- **FK safety**: Foreign keys are disabled during pull (`PRAGMA foreign_keys = OFF/ON`) because changesets may reference parent rows not yet in this batch
- **Dependency ordering**: Changesets are sorted by table dependency before applying (exercises > workouts > workout_exercises > workout_sets > etc.)
- **Data import**: The importer (`migration/importer.ts`) records sync changes when a `syncDb` adapter is provided. Import callers must pass `syncDb: createSQLocalAdapter(sq)` for imported data to sync
- **Batch size**: Both client and server use LIMIT 1000 per batch. Client loops until empty.
- **camelCase/snake_case**: Core services return camelCase DTOs, SQLite schema uses snake_case. `conflict-resolution.ts` converts keys via `camelToSnake()` and filters through `TABLE_COLUMNS` whitelist

### Deployment

- **Web app**: Vercel (auto-deploys on push to master). Requires `Cross-Origin-Embedder-Policy: require-corp` and `Cross-Origin-Opener-Policy: same-origin` headers for SQLocal OPFS.
- **Sync server**: Cloudflare Workers. Deploy manually via `cd packages/sync-server && npx wrangler deploy`
- **SPA rewrite**: `vercel.json` rewrites `/((?!assets/).*)` to `/index.html`. The `/assets/` exclusion is critical — Vite outputs worker/WASM files there.
