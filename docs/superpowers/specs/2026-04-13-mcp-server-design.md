# Skwotty MCP Server Design

## Overview

A stdio MCP server that wraps the Skwotty REST API, allowing AI tools (Claude Code, Cursor, etc.) to interact with a user's workout data. Authenticates via API key. Targets both end users managing their workouts through AI and developers building integrations.

## Architecture

Thin HTTP client approach — the MCP server translates tool calls into fetch requests against the deployed Skwotty API. No direct database access, no duplicated business logic.

```
AI Client (Claude Code, Cursor, etc.)
  ↕ stdio (JSON-RPC)
MCP Server (packages/mcp/)
  ↕ HTTPS + Bearer token
Skwotty API (skwotty-api.dvillegaspro.workers.dev)
```

## Package Structure

```
packages/mcp/
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts          # Server setup, stdio transport, startup validation
│   ├── client.ts         # HTTP client (fetch wrapper with API key auth)
│   └── tools/
│       ├── workouts.ts   # Workout CRUD + exercises + sets (11 tools)
│       ├── exercises.ts  # Exercise library search + CRUD (3 tools)
│       ├── templates.ts  # Template listing + creation (3 tools)
│       └── user.ts       # Profile + settings (2 tools)
```

## Configuration

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `SKWOTTY_API_KEY` | Yes | — | API key starting with `sk_` |
| `SKWOTTY_API_URL` | No | `https://skwotty-api.dvillegaspro.workers.dev` | API base URL |

### MCP Client Config Example

```json
{
  "mcpServers": {
    "skwotty": {
      "command": "node",
      "args": ["path/to/packages/mcp/dist/index.js"],
      "env": {
        "SKWOTTY_API_KEY": "sk_..."
      }
    }
  }
}
```

## Dependencies

- `@modelcontextprotocol/sdk` — MCP server SDK (stdio transport)
- `zod` — input schema validation (already used in the monorepo)

## HTTP Client (`src/client.ts`)

Single class that wraps fetch:

- Constructor takes `apiKey` and `baseUrl`
- Attaches `Authorization: Bearer <apiKey>` and `Content-Type: application/json` to every request
- Methods: `get(path, params?)`, `post(path, body)`, `put(path, body)`, `delete(path)`
- Returns `response.data` on success (unwraps the API envelope)
- Throws on non-2xx with the API's error message

## Tools (19 total)

All tool names prefixed with `skwotty_` to avoid collisions with other MCP servers.

### Workouts (11 tools)

| Tool | Method | Endpoint | Description |
|------|--------|----------|-------------|
| `skwotty_list_workouts` | GET | /v1/workouts | List workouts with optional status/date filters |
| `skwotty_get_workout` | GET | /v1/workouts/:id | Get full workout detail with exercises and sets |
| `skwotty_create_workout` | POST | /v1/workouts | Create a new workout session |
| `skwotty_update_workout` | PUT | /v1/workouts/:id | Update workout name, notes, status, etc. |
| `skwotty_delete_workout` | DELETE | /v1/workouts/:id | Delete a workout and all its data |
| `skwotty_add_exercise_to_workout` | POST | /v1/workouts/:id/exercises | Add an exercise to an in-progress workout |
| `skwotty_update_workout_exercise` | PUT | /v1/workouts/:id/exercises/:entryId | Update exercise order, notes, rest time |
| `skwotty_remove_exercise_from_workout` | DELETE | /v1/workouts/:id/exercises/:entryId | Remove an exercise from a workout |
| `skwotty_add_set` | POST | /v1/workouts/:id/exercises/:entryId/sets | Add a set to a workout exercise |
| `skwotty_update_set` | PUT | /v1/workouts/:id/exercises/:entryId/sets/:setId | Update set weight, reps, RPE, completion |
| `skwotty_delete_set` | DELETE | /v1/workouts/:id/exercises/:entryId/sets/:setId | Delete a set |

### Exercises (3 tools)

| Tool | Method | Endpoint | Description |
|------|--------|----------|-------------|
| `skwotty_list_exercises` | GET | /v1/exercises | Search exercise library by name, muscle, category, equipment |
| `skwotty_get_exercise` | GET | /v1/exercises/:id | Get exercise details |
| `skwotty_create_exercise` | POST | /v1/exercises | Create a custom exercise |

### Templates (3 tools)

| Tool | Method | Endpoint | Description |
|------|--------|----------|-------------|
| `skwotty_list_templates` | GET | /v1/templates | List workout templates |
| `skwotty_get_template` | GET | /v1/templates/:id | Get template with exercises and sets |
| `skwotty_create_template` | POST | /v1/templates | Create a new workout template |

### User (2 tools)

| Tool | Method | Endpoint | Description |
|------|--------|----------|-------------|
| `skwotty_get_profile` | GET | /v1/me | Get user profile and settings |
| `skwotty_update_settings` | PUT | /v1/me | Update user preferences (units, defaults, etc.) |

## Tool Input Schemas

Each tool defines a Zod schema that maps to the API's expected request shape. The MCP SDK validates inputs before the handler runs. Examples:

**`skwotty_list_workouts`:**
```typescript
{
  status: z.enum(["in_progress", "completed", "draft"]).optional(),
  from: z.string().optional().describe("ISO date string, e.g. 2026-01-01"),
  to: z.string().optional().describe("ISO date string"),
  limit: z.number().min(1).max(100).optional(),
  offset: z.number().min(0).optional(),
}
```

**`skwotty_create_workout`:**
```typescript
{
  name: z.string().optional(),
  description: z.string().optional(),
  notes: z.string().optional(),
  status: z.enum(["in_progress", "completed", "draft"]).optional(),
  bodyweight: z.number().optional(),
  sourceWorkoutId: z.string().optional().describe("Clone exercises/sets from this workout or template"),
  exercises: z.array(z.object({
    exerciseId: z.string(),
    order: z.number(),
    restSeconds: z.number().optional(),
    supersetGroup: z.number().optional(),
    notes: z.string().optional(),
    sets: z.array(z.object({
      setNumber: z.number(),
      setType: z.enum(["working", "warmup", "dropset"]).optional(),
      weight: z.number().optional(),
      reps: z.number().optional(),
      rpe: z.number().optional(),
    })).optional(),
  })).optional(),
}
```

**`skwotty_list_exercises`:**
```typescript
{
  search: z.string().optional().describe("Search by exercise name"),
  category: z.string().optional(),
  equipment: z.string().optional(),
  muscle: z.string().optional().describe("Filter by primary or secondary muscle group"),
  limit: z.number().min(1).max(100).optional(),
  offset: z.number().min(0).optional(),
}
```

## Error Handling

**API errors (non-2xx):** Returned as MCP tool errors. The API's error message is passed through:
```typescript
{ isError: true, content: [{ type: "text", text: "Not found: workout does not exist" }] }
```

**Network failures:** Returned as `"Could not connect to Skwotty API at <url>. Check your network connection and SKWOTTY_API_URL."`.

**Startup validation:** On init, verify `SKWOTTY_API_KEY` is set. If missing, log `"SKWOTTY_API_KEY environment variable is required"` to stderr and exit with code 1.

## Excluded Endpoints

The following API endpoints are intentionally excluded:

- **Auth routes** (`/v1/auth/*`) — not needed, API key handles authentication
- **API key management** (`/v1/keys/*`) — security risk to expose key creation/revocation through AI tools
- **Media** (`/v1/media/*`) — binary upload/download doesn't work well over MCP's JSON-RPC transport

## Distribution (Local for Now)

Users build the package locally and point their MCP client at the built file:

```bash
cd packages/mcp && npm run build
```

The plan is to publish to npm as `@skwotty/mcp` later, enabling `npx @skwotty/mcp` usage.
