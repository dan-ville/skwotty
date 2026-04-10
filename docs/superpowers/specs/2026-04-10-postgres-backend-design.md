# Postgres Backend + API — Design Spec

## Overview

Migrate Skwotty's data layer from local-first SQLite (SQLocal/OPFS + D1 sync) to a traditional server-backed architecture: Cloudflare Workers + Neon Postgres + R2 for media. This is sub-project 1 of the broader migration — it delivers a fully functional API backed by Postgres, testable independently before the web app is rewired.

## Architecture

### Infrastructure

- **Compute:** Cloudflare Workers (Hono) — reuse existing `packages/api/`
- **Database:** Neon Postgres (serverless), connected via `@neondatabase/serverless` + Drizzle ORM
- **Media storage:** Cloudflare R2 (existing `skwotty-media` bucket)
- **Auth:** Session tokens (30-day, UUID) + API keys (`sk_` prefix, SHA-256 hashed)

### Package Changes

| Package | Change |
|---------|--------|
| `packages/api/` | Rewrite: swap D1/core services for Drizzle + Postgres, add auth endpoints, move business logic into route handlers |
| `packages/core/` | Strip down: keep DTOs, constants, errors, types, validators, default exercises. Delete services, db, sync. |
| `packages/sync-server/` | Freeze: no changes, remove once migration is proven |
| `packages/web/` | No changes in this sub-project (sub-project 2) |

### Data Flow

```
Web/Mobile App → HTTPS → Cloudflare Worker (Hono)
                              ↓
                         Auth Middleware (session token or API key)
                              ↓
                         Route Handler (business logic + Drizzle queries)
                              ↓
                    Neon Postgres (via serverless driver)
```

## Database Schema (Drizzle)

All tables use Postgres-native types: `BOOLEAN` instead of `INTEGER`, `TIMESTAMP WITH TIME ZONE` instead of `TEXT`, `JSONB` for arrays. IDs are `TEXT` (UUID strings generated in application code).

### users

| Column | Type | Notes |
|--------|------|-------|
| id | TEXT PK | UUID |
| email | TEXT UNIQUE | Required |
| name | TEXT | |
| hashed_password | TEXT | Nullable (OAuth-only users) |
| unit_system | TEXT | 'imperial' or 'metric', default 'imperial' |
| default_rest_sec | INTEGER | Default 90 |
| default_reps_min | INTEGER | Default 8 |
| default_reps_max | INTEGER | Default 12 |
| default_sets | INTEGER | Default 3 |
| show_rpe | BOOLEAN | Default true |
| show_rir | BOOLEAN | Default false |
| bodyweight | REAL | Nullable |
| is_coach | BOOLEAN | Default false |
| created_at | TIMESTAMPTZ | Default NOW() |

### user_oauth

| Column | Type | Notes |
|--------|------|-------|
| provider | TEXT | e.g. 'google' |
| provider_user_id | TEXT | |
| user_id | TEXT FK → users | ON DELETE CASCADE |
| email | TEXT | |
| created_at | TIMESTAMPTZ | Default NOW() |
| PK | (provider, provider_user_id) | |

### sessions

| Column | Type | Notes |
|--------|------|-------|
| id | TEXT PK | UUID |
| user_id | TEXT FK → users | ON DELETE CASCADE |
| expires_at | TIMESTAMPTZ | |

### api_keys

| Column | Type | Notes |
|--------|------|-------|
| id | TEXT PK | UUID |
| user_id | TEXT FK → users | ON DELETE CASCADE |
| name | TEXT | User-provided label |
| key_hash | TEXT | SHA-256 of raw key |
| key_prefix | TEXT | First 7 chars for display |
| last_used_at | TIMESTAMPTZ | Nullable |
| created_at | TIMESTAMPTZ | Default NOW() |
| revoked_at | TIMESTAMPTZ | Nullable, non-null = revoked |

### exercises

| Column | Type | Notes |
|--------|------|-------|
| id | TEXT PK | UUID |
| user_id | TEXT FK → users | Nullable (null = built-in) |
| name | TEXT | |
| category | TEXT | compound, isolation, cardio, bodyweight |
| equipment | TEXT | barbell, dumbbell, machine, cable, bodyweight, band, kettlebell, other |
| primary_muscles | JSONB | Array of strings |
| secondary_muscles | JSONB | Array of strings |
| instructions | TEXT | Nullable |
| is_bodyweight | BOOLEAN | Default false |
| is_custom | BOOLEAN | Default false |
| created_at | TIMESTAMPTZ | Default NOW() |

### workouts

| Column | Type | Notes |
|--------|------|-------|
| id | TEXT PK | UUID |
| user_id | TEXT FK → users | ON DELETE CASCADE |
| name | TEXT | |
| description | TEXT | Default '' |
| status | TEXT | 'in_progress', 'completed', 'planned', 'template' |
| started_at | TIMESTAMPTZ | Nullable |
| completed_at | TIMESTAMPTZ | Nullable |
| duration_sec | INTEGER | Nullable |
| notes | TEXT | Default '' |
| bodyweight | REAL | Nullable |
| source_workout_id | TEXT | Nullable, reference to template |
| created_at | TIMESTAMPTZ | Default NOW() |

### workout_exercises

| Column | Type | Notes |
|--------|------|-------|
| id | TEXT PK | UUID |
| workout_id | TEXT FK → workouts | ON DELETE CASCADE |
| exercise_id | TEXT FK → exercises | |
| order | INTEGER | |
| superset_group | INTEGER | Nullable |
| notes | TEXT | Default '' |
| is_warmup | BOOLEAN | Default false |
| rest_seconds | INTEGER | Nullable |
| weight_unit | TEXT | Default 'lbs' |
| is_bodyweight | BOOLEAN | Default false |
| track_duration | BOOLEAN | Default false |

### workout_sets

| Column | Type | Notes |
|--------|------|-------|
| id | TEXT PK | UUID |
| workout_exercise_id | TEXT FK → workout_exercises | ON DELETE CASCADE |
| set_number | INTEGER | |
| set_type | TEXT | 'warmup', 'working', 'drop', 'amrap', 'failure' |
| weight | REAL | Nullable |
| reps | INTEGER | Nullable |
| rpe | REAL | Nullable |
| rir | INTEGER | Nullable |
| completed | BOOLEAN | Default false |
| completed_at | TIMESTAMPTZ | Nullable |
| duration_sec | INTEGER | Nullable |
| is_bodyweight | BOOLEAN | Default false |

### personal_records

| Column | Type | Notes |
|--------|------|-------|
| id | TEXT PK | UUID |
| user_id | TEXT FK → users | ON DELETE CASCADE |
| exercise_id | TEXT FK → exercises | |
| type | TEXT | 'max_weight', 'estimated_1rm', 'max_volume' |
| value | REAL | |
| workout_id | TEXT FK → workouts | |
| achieved_at | TIMESTAMPTZ | Default NOW() |

### media

| Column | Type | Notes |
|--------|------|-------|
| id | TEXT PK | UUID |
| user_id | TEXT FK → users | ON DELETE CASCADE |
| filename | TEXT | |
| path | TEXT | R2 key |
| thumbnail_path | TEXT | Nullable |
| mime_type | TEXT | Default 'image/jpeg' |
| entity_type | TEXT | Nullable (e.g. 'workout', 'exercise') |
| entity_id | TEXT | Nullable |
| created_at | TIMESTAMPTZ | Default NOW() |

### programs

| Column | Type | Notes |
|--------|------|-------|
| id | TEXT PK | UUID |
| coach_id | TEXT FK → users | |
| client_id | TEXT FK → users | Nullable |
| name | TEXT | |
| description | TEXT | Default '' |
| status | TEXT | 'draft', 'active', 'completed' |
| start_date | TEXT | Nullable |
| weeks | INTEGER | Default 4 |
| created_at | TIMESTAMPTZ | Default NOW() |

### program_workouts

| Column | Type | Notes |
|--------|------|-------|
| id | TEXT PK | UUID |
| program_id | TEXT FK → programs | ON DELETE CASCADE |
| source_workout_id | TEXT FK → workouts | Nullable |
| name | TEXT | |
| day_of_week | INTEGER | 0-6 |
| week_number | INTEGER | |
| order | INTEGER | |

### coach_clients

| Column | Type | Notes |
|--------|------|-------|
| id | TEXT PK | UUID |
| coach_id | TEXT FK → users | ON DELETE CASCADE |
| client_id | TEXT FK → users | ON DELETE CASCADE |
| status | TEXT | 'pending', 'accepted' |
| created_at | TIMESTAMPTZ | Default NOW() |

### Indexes

- `exercises`: (user_id), (category), (equipment)
- `workouts`: (user_id, status), (user_id, created_at)
- `workout_exercises`: (workout_id)
- `workout_sets`: (workout_exercise_id)
- `personal_records`: (user_id, exercise_id)
- `media`: (user_id), (entity_type, entity_id)
- `api_keys`: (key_hash), (user_id)
- `sessions`: (user_id)
- `programs`: (coach_id), (client_id)

## API Routes

### Auth (no auth required)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/v1/auth/signup` | Email + password. Returns `{ data: { sessionId, user } }` |
| POST | `/v1/auth/login` | Email + password. Returns `{ data: { sessionId, user } }` |
| POST | `/v1/auth/google` | Google OAuth token. Creates user if needed. Returns `{ data: { sessionId, user } }` |
| POST | `/v1/auth/logout` | Invalidate session. Returns 204. |

### CRUD (auth required — session token or API key)

Same routes as the existing API spec (`2026-04-08-public-rest-api-design.md`):
- `/v1/workouts` + nested `/exercises` + `/sets`
- `/v1/exercises`
- `/v1/templates`
- `/v1/me`
- `/v1/keys`

No changes to route paths, request/response shapes, or the response envelope format.

### Media (auth required)

| Method | Path | Description |
|--------|------|-------------|
| PUT | `/v1/media/upload/:filename` | Upload file to R2. Body is raw file. Returns metadata. |
| GET | `/v1/media/download/:filename` | Download file from R2. |
| GET | `/v1/media` | List user's media files. |
| DELETE | `/v1/media/:id` | Delete media file + R2 object. |

## `packages/core/` — Shared Utilities

After stripping database logic, core exports:

```
packages/core/src/
  index.ts
  constants.ts          # WORKOUT_STATUSES, SET_TYPES, EXERCISE_CATEGORIES, etc.
  errors.ts             # NotFoundError, ForbiddenError
  types/                # Shared TypeScript types for API responses
  dto/                  # Zod schemas (all existing DTOs)
    workout.dto.ts
    exercise.dto.ts
    template.dto.ts
    program.dto.ts
    user.dto.ts
    coaching.dto.ts
  validators/           # Pure utility functions
    timestamps.ts       # ISO formatting, date parsing, timezone helpers
    formatting.ts       # Duration formatting, weight formatting, etc.
  exercises/
    default-exercises.ts  # Seed exercise list (55 exercises)
```

## `packages/api/` — Structure After Rewrite

```
packages/api/
  wrangler.toml
  package.json
  drizzle.config.ts
  src/
    index.ts              # Hono app, CORS, route registration, error handler
    types.ts              # Bindings (DB, R2), Variables, AppEnv
    db/
      schema.ts           # Drizzle schema (all tables)
      connection.ts       # Neon serverless pool + Drizzle instance
      seed.ts             # Seed exercises on first deploy
    middleware/
      auth.ts             # API key + session token validation
      rate-limit.ts       # Per-user 100 req/min
    routes/
      auth.ts             # signup, login, google, logout
      workouts.ts         # CRUD + nested exercises/sets
      exercises.ts        # CRUD
      templates.ts        # CRUD (workouts with status='template')
      user.ts             # GET/PUT /v1/me
      keys.ts             # API key management
      media.ts            # Upload/download/list/delete via R2
    lib/
      response.ts         # JSON envelope helpers
      password.ts         # PBKDF2 hash/verify (Workers-compatible)
      google-oauth.ts     # Verify Google tokens
      personal-records.ts # PR calculation on workout completion
```

## Deployment

### Neon Setup

Create a Neon project with a single database. Connection string stored as a Worker secret:

```bash
npx wrangler secret put DATABASE_URL
# paste: postgresql://user:pass@ep-xyz.us-east-2.aws.neon.tech/skwotty?sslmode=require
```

### Wrangler Config

```toml
name = "skwotty-api"
main = "src/index.ts"
compatibility_date = "2025-01-01"

[[r2_buckets]]
binding = "MEDIA_BUCKET"
bucket_name = "skwotty-media"
```

D1 binding removed. R2 binding added (moved from sync server).

### Dependencies

```json
{
  "dependencies": {
    "hono": "^4.7.0",
    "@skwotty/core": "workspace:*",
    "@neondatabase/serverless": "^0.10.0",
    "drizzle-orm": "^0.39.0"
  },
  "devDependencies": {
    "drizzle-kit": "^0.30.0",
    "@cloudflare/workers-types": "^4.20250214.0",
    "typescript": "^5.8.3",
    "wrangler": "^4.8.0"
  }
}
```

### Migration

Schema applied via Drizzle Kit:

```bash
npx drizzle-kit push
```

Exercise seeding done via a one-time API call or a seed script that inserts the 55 default exercises.

## What This Does NOT Cover

- Web app refactor (sub-project 2) — removing SQLocal, rewiring to API calls, offline cache
- Data migration (sub-project 5) — moving existing user data to Postgres
- Deleting `packages/sync-server/` — frozen for now
- Mobile app changes
