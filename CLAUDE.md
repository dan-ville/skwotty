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
