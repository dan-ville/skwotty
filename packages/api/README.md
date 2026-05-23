# Skwotty API

Public REST API for the Skwotty workout tracker. Built with Cloudflare Workers, Hono, Drizzle ORM, and Neon Postgres.

**Production URL:** `https://skwotty-api.dvillegaspro.workers.dev`

## Quick Start

### Prerequisites

- Node.js 18+
- pnpm
- [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/) (installed as dev dependency)
- A [Neon](https://neon.tech) Postgres database
- A Cloudflare account (for deployment)

### Setup

```bash
# Install dependencies
cd packages/api
pnpm install

# Set your Neon connection string as a Worker secret
echo "postgresql://user:pass@host/db?sslmode=require" | npx wrangler secret put DATABASE_URL

# Push the database schema to Neon
DATABASE_URL="postgresql://user:pass@host/db?sslmode=require" npx drizzle-kit push

# Seed the default exercise library
npx wrangler deploy
curl -X POST https://skwotty-api.dvillegaspro.workers.dev/seed
```

### Local Development

```bash
# Start local dev server (uses wrangler dev)
pnpm run dev

# Note: local dev requires DATABASE_URL in a .dev.vars file
# Create packages/api/.dev.vars:
# DATABASE_URL=postgresql://user:pass@host/db?sslmode=require
```

### Deployment

```bash
npx wrangler deploy
```

### Database Tools

```bash
# Push schema changes to Neon (after editing src/db/schema.ts)
DATABASE_URL="your-connection-string" npx drizzle-kit push

# Generate SQL migration files (alternative to push)
DATABASE_URL="your-connection-string" npx drizzle-kit generate

# Open Drizzle Studio (visual database browser)
DATABASE_URL="your-connection-string" npx drizzle-kit studio
```

## Authentication

The API supports two authentication methods:

### Session Tokens (for app users)

Obtained via the auth endpoints. Sent as `Authorization: Bearer <session-token>`. Sessions expire after 30 days.

```bash
# Sign up
curl -X POST https://skwotty-api.dvillegaspro.workers.dev/v1/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"email":"you@example.com","password":"yourpassword","name":"Your Name"}'

# Response: { "data": { "sessionId": "...", "user": { ... } } }

# Login
curl -X POST https://skwotty-api.dvillegaspro.workers.dev/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"you@example.com","password":"yourpassword"}'

# Google OAuth
curl -X POST https://skwotty-api.dvillegaspro.workers.dev/v1/auth/google \
  -H "Content-Type: application/json" \
  -d '{"token":"google-access-or-id-token"}'

# Logout
curl -X POST https://skwotty-api.dvillegaspro.workers.dev/v1/auth/logout \
  -H "Authorization: Bearer YOUR_SESSION_TOKEN"
```

### API Keys (for scripts and integrations)

Keys prefixed with `sk_`. Created via the API or the web app settings page.
Keys are **scoped** (least-privilege permissions) and can have an **expiry**.

```bash
# Create an API key with explicit scopes + 30-day expiry
curl -X POST https://skwotty-api.dvillegaspro.workers.dev/v1/keys \
  -H "Authorization: Bearer YOUR_SESSION_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "my script",
    "scopes": ["workouts:read", "workouts:write"],
    "expiresInDays": 30
  }'

# Response: { "data": { "id": "...", "key": "sk_abc123...", "scopes": [...], "expiresAt": "..." } }
# Save the key — it's only shown once!

# If `scopes` is omitted, the default is read+write on all resources but NO delete.
# Pass an empty/short array to be even more restrictive.

# Use the API key for all subsequent requests
curl https://skwotty-api.dvillegaspro.workers.dev/v1/exercises \
  -H "Authorization: Bearer sk_abc123..."
```

**Available scopes:** `workouts:{read,write,delete}`, `exercises:{read,write,delete}`,
`templates:{read,write,delete}`, `blueprints:{read,write,delete}`,
`user:{read,write}`, `media:{read,write,delete}`,
`coaching:{read,write,delete}`, `keys:{read,write,delete}`, `audit:read`.

**Scope escalation guard:** an API key cannot create another key with scopes
it doesn't itself hold. Only session tokens (web/mobile login) can mint keys
with arbitrary scopes.

**Expiry:** `expiresInDays` is optional (1–365). Omit it for a non-expiring key.
Expired keys are rejected with `401 unauthorized`.

### Soft Deletes

`DELETE` on workouts, custom exercises, templates, and blueprints is a
**soft delete** — the row is marked with `deletedAt` and hidden from all
reads, but retained in the database for recovery. A separate purge job
hard-deletes rows older than the retention window. Nested rows (workout
exercises, sets) still hard-delete, since they're scoped to their parent.

### Audit Log

Every sensitive action (create / update / delete / key issuance) is recorded
in an append-only audit log. View the caller's audit trail:

```bash
curl https://skwotty-api.dvillegaspro.workers.dev/v1/audit-log \
  -H "Authorization: Bearer YOUR_TOKEN"
# Requires `audit:read` scope when using an API key.
```

Each entry records `userId`, `apiKeyId` (if applicable), `action`,
`entityType`, `entityId`, `ipAddress`, `userAgent`, and a `createdAt`
timestamp. Use this to verify what an automation has been doing on
your behalf.

## API Reference

All endpoints return JSON in the format `{ "data": ... }` for success, `{ "error": { "code": "...", "message": "..." } }` for errors. List endpoints include `{ "pagination": { "total", "limit", "offset" } }`.

### Rate Limiting

- **100 req/min per authenticated user** for `/v1/*` routes
  (Cloudflare Rate Limiting binding, falls back to in-memory in local dev).
- **10 req/min per IP** for unauthenticated `/v1/auth/*` and
  `/v1/coaching-public/*` routes (deters credential stuffing).

Returns `429` with `Retry-After` header when exceeded.

### Pagination

All list endpoints support `?limit=50&offset=0`. Default limit is 50, max is 100.

---

### Auth

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/v1/auth/signup` | No | Register with email + password |
| POST | `/v1/auth/login` | No | Login with email + password |
| POST | `/v1/auth/google` | No | Login/register with Google OAuth token |
| POST | `/v1/auth/logout` | Yes | Invalidate session |

### Workouts

| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/workouts` | List workouts. Filters: `?status=completed&from=2026-01-01&to=2026-12-31` |
| POST | `/v1/workouts` | Create workout. Optionally clone from `sourceWorkoutId` |
| GET | `/v1/workouts/:id` | Get workout with exercises and sets |
| PUT | `/v1/workouts/:id` | Update workout. Setting `status: "completed"` triggers PR detection |
| DELETE | `/v1/workouts/:id` | Delete workout (cascades) |

**Create workout with exercises:**
```bash
curl -X POST .../v1/workouts \
  -H "Authorization: Bearer ..." \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Push Day",
    "exercises": [
      {
        "exerciseId": "seed-barbell-bench-press-barbell",
        "order": 0,
        "sets": [
          {"setNumber": 1, "setType": "working", "weight": 135, "reps": 10},
          {"setNumber": 2, "setType": "working", "weight": 155, "reps": 8}
        ]
      }
    ]
  }'
```

**Clone from template:**
```bash
curl -X POST .../v1/workouts \
  -H "Authorization: Bearer ..." \
  -H "Content-Type: application/json" \
  -d '{"sourceWorkoutId": "template-id-here"}'
```

### Workout Exercises

| Method | Path | Description |
|--------|------|-------------|
| POST | `/v1/workouts/:id/exercises` | Add exercise. Body: `{ exerciseId, order?, notes?, isWarmup?, sets? }` (sets = number of default sets to create) |
| PUT | `/v1/workouts/:id/exercises/:entryId` | Update settings: `{ order?, restSeconds?, weightUnit?, notes?, isBodyweight?, trackDuration?, supersetGroup? }` |
| DELETE | `/v1/workouts/:id/exercises/:entryId` | Remove exercise |

### Workout Sets

| Method | Path | Description |
|--------|------|-------------|
| POST | `/v1/workouts/:id/exercises/:entryId/sets` | Add set: `{ setType?, weight?, reps?, rpe?, rir?, durationSec?, isBodyweight? }` |
| PUT | `/v1/workouts/:id/exercises/:entryId/sets/:setId` | Update set. Set `completed: true` to mark complete |
| DELETE | `/v1/workouts/:id/exercises/:entryId/sets/:setId` | Delete set |

### Exercises

| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/exercises` | List exercises. Filters: `?category=compound&equipment=barbell&muscle=Chest&search=bench` |
| POST | `/v1/exercises` | Create custom exercise: `{ name, category, primaryMuscles[], equipment, ... }` |
| GET | `/v1/exercises/:id` | Get exercise |
| PUT | `/v1/exercises/:id` | Update custom exercise |
| DELETE | `/v1/exercises/:id` | Delete custom exercise |

**Categories:** `compound`, `isolation`, `cardio`, `bodyweight`

**Equipment:** `barbell`, `dumbbell`, `machine`, `cable`, `bodyweight`, `band`, `kettlebell`, `other`

### Templates

Templates are reusable workout blueprints. They're stored as workouts with `status: "template"`.

| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/templates` | List templates |
| POST | `/v1/templates` | Create template: `{ name, description?, exercises[] }` |
| GET | `/v1/templates/:id` | Get template with exercises/sets |
| PUT | `/v1/templates/:id` | Update template |
| DELETE | `/v1/templates/:id` | Delete template |

### User Settings

| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/me` | Get profile + settings |
| PUT | `/v1/me` | Update: `{ name?, unitSystem?, defaultRestSec?, showRpe?, showRir?, bodyweight?, defaultRepsMin?, defaultRepsMax?, defaultSets?, isCoach? }` |

### API Keys

| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/keys` | List active keys (key values masked) |
| POST | `/v1/keys` | Create key: `{ name, scopes?, expiresInDays? }`. Returns raw key once |
| DELETE | `/v1/keys/:id` | Revoke key |

### Audit Log

| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/audit-log` | List the caller's audit entries (paginated, newest first) |

### Media

| Method | Path | Description |
|--------|------|-------------|
| PUT | `/v1/media/upload/:filename` | Upload file. Send raw body. Optional query params: `?entityType=workout&entityId=...` |
| GET | `/v1/media/download/:filename` | Download file |
| GET | `/v1/media` | List user's media files |
| DELETE | `/v1/media/:id` | Delete file |

## Project Structure

```
packages/api/
  wrangler.toml             # Worker config (R2 binding, DATABASE_URL as secret)
  drizzle.config.ts         # Drizzle Kit config for schema push/migrations
  src/
    index.ts                # Hono app, route registration, error handler
    types.ts                # Bindings, Variables, AppEnv
    db/
      schema.ts             # Drizzle schema (13 Postgres tables)
      connection.ts         # Neon connection factory
      seed.ts               # Default exercise seeding
    middleware/
      auth.ts               # API key + session token validation
      rate-limit.ts         # 100 req/min per user
    routes/
      auth.ts               # Signup, login, Google OAuth, logout
      workouts.ts           # Workout CRUD + nested exercises/sets
      exercises.ts          # Exercise library CRUD
      templates.ts          # Template CRUD
      user.ts               # User settings
      keys.ts               # API key management
      media.ts              # R2 file upload/download
    lib/
      response.ts           # JSON envelope helpers
      password.ts           # PBKDF2 hash/verify
      google-oauth.ts       # Google token verification
      personal-records.ts   # PR calculation on workout completion
```

## Environment Variables

| Variable | Set via | Description |
|----------|---------|-------------|
| `DATABASE_URL` | `wrangler secret put` | Neon Postgres connection string |
| `MEDIA_BUCKET` | `wrangler.toml` (R2 binding) | Cloudflare R2 bucket for media |

For local dev, create `packages/api/.dev.vars`:
```
DATABASE_URL=postgresql://user:pass@host/db?sslmode=require
```

## Shared Package: @skwotty/core

The API imports DTOs (Zod validation schemas), constants, error types, and the default exercise list from `packages/core/`. This package is shared with the web and mobile apps.

Key exports used by the API:
- `createWorkoutDto`, `updateWorkoutDto`, `addExerciseDto`, `addSetDto`, etc. (input validation)
- `WORKOUT_STATUSES`, `SET_TYPES`, `EXERCISE_CATEGORIES`, `EQUIPMENT_TYPES` (enum constants)
- `NotFoundError`, `ForbiddenError` (domain errors)
- `defaultExercises`, `seedExerciseId` (exercise seeding)
