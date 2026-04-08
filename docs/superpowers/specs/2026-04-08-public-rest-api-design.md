# Skwotty Public REST API — Design Spec

## Overview

A public REST API enabling developers to programmatically create workouts, manage exercises, and interact with Skwotty data. Serves both internal tooling (scripts, automations) and third-party integrations (extensions, plugins).

## Architecture

### Deployment

New package `packages/api/` — a standalone Cloudflare Worker using the Hono framework. Binds to the **same D1 database** as the existing sync server (`skwotty-sync`, ID `8d023e8e-3e2f-426b-afa3-c9ec8048bcca`). Deployed independently.

### Core Integration

The API imports `@skwotty/core` for all business logic — services, DTOs, and validation. No business logic lives in the API layer itself; routes are thin wrappers that:

1. Validate input (via core Zod DTOs)
2. Call the appropriate core service method
3. Return the result in the standard response envelope

### D1 AsyncDatabase Adapter

Core services expect the `AsyncDatabase` interface. The API provides a D1 adapter:

```typescript
function createD1Adapter(d1: D1Database): AsyncDatabase {
  return {
    async execute(sql, params?) {
      await d1.prepare(sql).bind(...(params ?? [])).run()
    },
    async query<T>(sql, params?) {
      const result = await d1.prepare(sql).bind(...(params ?? [])).all()
      return result.results as T[]
    },
    async queryFirst<T>(sql, params?) {
      const result = await d1.prepare(sql).bind(...(params ?? [])).first()
      return (result as T) ?? null
    },
    async transaction<T>(fn) {
      // D1 doesn't support interactive transactions —
      // wrap in a batch or execute sequentially
      return fn(this)
    },
  }
}
```

## Authentication

### API Keys

Keys use the format `sk_` + 32 random hex characters (e.g. `sk_a1b2c3d4e5f6...`).

- Raw key shown **once** at creation time
- Stored as SHA-256 hash in D1
- Sent via `Authorization: Bearer sk_...` header

### D1 Schema

```sql
CREATE TABLE api_keys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  last_used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  revoked_at TEXT
);

CREATE INDEX idx_api_keys_hash ON api_keys(key_hash);
CREATE INDEX idx_api_keys_user ON api_keys(user_id);
```

### Auth Middleware

Every request to `/v1/*` passes through auth middleware that:

1. Extracts the Bearer token from the `Authorization` header
2. If token starts with `sk_`: hashes it with SHA-256, looks up `api_keys` by `key_hash` where `revoked_at IS NULL`
3. If token does not start with `sk_`: looks up `sessions` table (sync server session token) — this enables bootstrapping the first API key
4. Sets `userId` on the Hono context
5. Updates `last_used_at` on the API key (debounced — not every request)

### Bootstrap Flow

To create the first API key:

1. User logs into Skwotty web app (already authenticated via sync server)
2. **Option A:** Navigate to Settings > API Keys, click "Generate Key"
3. **Option B:** Use sync session token directly: `curl -H "Authorization: Bearer <session-token>" -X POST .../v1/keys`

Both call the same endpoint. After the first key exists, subsequent keys can be created using an API key.

### Rate Limiting

100 requests per minute per API key. Implemented via Cloudflare Worker-level logic (in-memory counter per key, reset on minute boundary). Returns `429` with `Retry-After` header when exceeded.

## Response Format

### Success (single resource)

```json
{
  "data": {
    "id": "abc-123",
    "name": "Push Day",
    "status": "completed",
    ...
  }
}
```

### Success (list)

```json
{
  "data": [ ... ],
  "pagination": {
    "total": 42,
    "limit": 50,
    "offset": 0
  }
}
```

### Success (delete)

HTTP `204 No Content`, empty body.

### Error

```json
{
  "error": {
    "code": "not_found",
    "message": "Workout not found"
  }
}
```

### HTTP Status Codes

| Code | Meaning |
|------|---------|
| 200  | Success |
| 201  | Created |
| 204  | Deleted (no content) |
| 400  | Validation error (bad input, Zod parse failure) |
| 401  | Missing or invalid auth token |
| 403  | Forbidden (resource belongs to another user) |
| 404  | Resource not found |
| 429  | Rate limited |
| 500  | Internal server error |

### Pagination

Offset-based: `?limit=50&offset=0`. Default limit 50, max 100. The `pagination` object is included in all list responses.

## API Routes

All routes prefixed with `/v1/`. All require authentication.

### Workouts

| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/workouts` | List workouts. Query params: `status` (in_progress, completed, planned, template), `from` (ISO date), `to` (ISO date), `limit`, `offset` |
| POST | `/v1/workouts` | Create workout. Body: `{ name, description?, sourceWorkoutId?, status?, exercises?[] }` |
| GET | `/v1/workouts/:id` | Get workout with full exercise/set hierarchy |
| PUT | `/v1/workouts/:id` | Update workout metadata. Body: `{ name?, description?, status? }` |
| DELETE | `/v1/workouts/:id` | Delete workout (cascades to exercises and sets) |

### Workout Exercises

| Method | Path | Description |
|--------|------|-------------|
| POST | `/v1/workouts/:id/exercises` | Add exercise. Body: `{ exerciseId, order?, supersetGroup?, notes?, isWarmup? }` |
| PUT | `/v1/workouts/:id/exercises/:entryId` | Update exercise settings. Body: `{ order?, restSeconds?, weightUnit?, notes?, isBodyweight?, trackDuration?, supersetGroup? }` |
| DELETE | `/v1/workouts/:id/exercises/:entryId` | Remove exercise (cascades to sets) |

### Workout Sets

| Method | Path | Description |
|--------|------|-------------|
| POST | `/v1/workouts/:id/exercises/:entryId/sets` | Add set. Body: `{ setNumber?, setType?, weight?, reps?, rpe?, rir?, durationSec?, isBodyweight? }` |
| PUT | `/v1/workouts/:id/exercises/:entryId/sets/:setId` | Update set. Body: same fields, all optional |
| DELETE | `/v1/workouts/:id/exercises/:entryId/sets/:setId` | Delete set |

### Exercises

| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/exercises` | List exercises. Query params: `category`, `equipment`, `muscle`, `search`, `limit`, `offset` |
| POST | `/v1/exercises` | Create custom exercise. Body: `{ name, category, primaryMuscles[], secondaryMuscles?[], equipment, instructions?, isBodyweight? }` |
| GET | `/v1/exercises/:id` | Get exercise details |
| PUT | `/v1/exercises/:id` | Update exercise. Body: all fields optional |
| DELETE | `/v1/exercises/:id` | Delete custom exercise |

### Templates

| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/templates` | List templates. Query params: `limit`, `offset` |
| POST | `/v1/templates` | Create template. Body: `{ name, description?, exercises?[] }` |
| GET | `/v1/templates/:id` | Get template with exercises/sets |
| PUT | `/v1/templates/:id` | Update template. Body: `{ name?, description?, exercises?[] }` |
| DELETE | `/v1/templates/:id` | Delete template |

### User

| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/me` | Get current user profile and settings |
| PUT | `/v1/me` | Update settings. Body: `{ name?, unitSystem?, defaultRestSec?, showRpe?, showRir?, defaultRepsMin?, defaultRepsMax?, defaultSets?, bodyweight? }` |

### API Keys

| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/keys` | List active keys (masked: only `id`, `name`, `key_prefix`, `created_at`, `last_used_at`) |
| POST | `/v1/keys` | Create key. Body: `{ name }`. Returns full raw key **once**. |
| DELETE | `/v1/keys/:id` | Revoke key (soft delete via `revoked_at`) |

## Web UI — API Keys Settings

A new section in the Settings page: **API Keys**.

### Components

- **API Keys list** — Table showing `name`, `key_prefix` (e.g. `sk_a1b2...`), `created_at`, `last_used_at`. Each row has a "Revoke" button.
- **Create key dialog** — Input for key name, "Generate" button. On success, displays the raw key with a copy button and a warning: "This key won't be shown again."
- **Empty state** — "No API keys yet. Generate one to get started."

### Integration

The web app calls the API server's `/v1/keys` endpoints. The settings page already exists at `/settings` — add a new tab or section for API keys. Uses the existing sync session token for auth (the `/v1/keys` endpoint accepts both session tokens and API keys).

## Package Structure

```
packages/api/
  wrangler.toml          # Worker config, same D1 binding
  package.json           # hono, @skwotty/core dependency
  tsconfig.json
  src/
    index.ts             # Hono app, route registration, CORS
    middleware/
      auth.ts            # API key + session token validation
      rate-limit.ts      # Per-key rate limiting
    routes/
      workouts.ts        # Workout CRUD + nested resources
      exercises.ts       # Exercise CRUD
      templates.ts       # Template CRUD
      user.ts            # GET/PUT /v1/me
      keys.ts            # API key management
    lib/
      d1-adapter.ts      # AsyncDatabase wrapper for D1
      response.ts        # Envelope helpers (success, error, paginated)
```

## Sync Considerations

The API writes directly to D1, which is the same database the sync server uses. The sync pull endpoint reads from `sync_changesets`, not from canonical tables — so API writes must also record changesets to be visible on user devices.

- After each write (create/update/delete), the API route records a changeset in `sync_changesets` with a special `device_id` (e.g. `"api"`) so that all real devices pick up the change on their next pull
- The changeset `data` column stores the same JSON blob format that clients push (table name, row ID, operation, column values)
- If a user modifies the same workout from both the API and the app simultaneously, last-write-wins applies (same as current cross-device behavior)
- The `"api"` device ID ensures API-originated changes are never filtered out for any real device

## Deployment

```bash
cd packages/api
npx wrangler deploy
```

Separate from sync server deployment. Same D1 database binding in `wrangler.toml`:

```toml
name = "skwotty-api"
main = "src/index.ts"
compatibility_date = "2024-01-01"

[[d1_databases]]
binding = "DB"
database_name = "skwotty-sync"
database_id = "8d023e8e-3e2f-426b-afa3-c9ec8048bcca"
```
