# Skwotty MCP Server Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a stdio MCP server that wraps the Skwotty REST API, exposing 19 tools for workouts, exercises, templates, and user profile management.

**Architecture:** Thin HTTP client in `packages/mcp/` that translates MCP tool calls into fetch requests against the deployed API. Authenticates via `SKWOTTY_API_KEY` env var. Uses `@modelcontextprotocol/sdk` with stdio transport.

**Tech Stack:** TypeScript, `@modelcontextprotocol/sdk`, Zod, Node.js

---

## File Structure

```
packages/mcp/
├── package.json          # @skwotty/mcp, type: module, bin entry
├── tsconfig.json         # ESNext, bundler resolution, outDir: dist
├── src/
│   ├── index.ts          # Server setup, env validation, stdio transport
│   ├── client.ts         # SkwottyClient class — fetch wrapper with auth
│   └── tools/
│       ├── workouts.ts   # 11 workout tools (CRUD + exercises + sets)
│       ├── exercises.ts  # 3 exercise tools (list, get, create)
│       ├── templates.ts  # 3 template tools (list, get, create)
│       └── user.ts       # 2 user tools (get profile, update settings)
```

---

### Task 1: Package scaffolding

**Files:**
- Create: `packages/mcp/package.json`
- Create: `packages/mcp/tsconfig.json`
- Create: `packages/mcp/src/index.ts` (minimal placeholder)

- [ ] **Step 1: Create package.json**

```json
{
  "name": "@skwotty/mcp",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "dist/index.js",
  "bin": {
    "skwotty-mcp": "dist/index.js"
  },
  "scripts": {
    "build": "tsc",
    "dev": "tsc --watch"
  },
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.12.1",
    "zod": "^3.24.4"
  },
  "devDependencies": {
    "typescript": "^5.8.3"
  }
}
```

- [ ] **Step 2: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ESNext",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "outDir": "dist",
    "rootDir": "src",
    "declaration": true,
    "lib": ["ESNext"]
  },
  "include": ["src"],
  "exclude": ["node_modules", "dist"]
}
```

- [ ] **Step 3: Create minimal src/index.ts placeholder**

```typescript
#!/usr/bin/env node
console.error("skwotty-mcp: not yet implemented")
process.exit(1)
```

- [ ] **Step 4: Install dependencies**

Run: `cd packages/mcp && pnpm install`
Expected: Installs `@modelcontextprotocol/sdk` and `zod`, creates `node_modules`

- [ ] **Step 5: Verify build**

Run: `cd packages/mcp && pnpm build`
Expected: `dist/index.js` created with no errors

- [ ] **Step 6: Commit**

```bash
git add packages/mcp/
git commit -m "feat(mcp): scaffold package with deps and build"
```

---

### Task 2: HTTP client

**Files:**
- Create: `packages/mcp/src/client.ts`

- [ ] **Step 1: Create the SkwottyClient class**

```typescript
export class SkwottyClient {
  private baseUrl: string
  private apiKey: string

  constructor(apiKey: string, baseUrl: string) {
    this.apiKey = apiKey
    this.baseUrl = baseUrl.replace(/\/$/, "")
  }

  private headers(): Record<string, string> {
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${this.apiKey}`,
    }
  }

  async get<T = unknown>(path: string, params?: Record<string, string | undefined>): Promise<T> {
    const url = new URL(`${this.baseUrl}${path}`)
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined) url.searchParams.set(k, v)
      }
    }
    const res = await fetch(url, { headers: this.headers() })
    return this.handleResponse<T>(res)
  }

  async post<T = unknown>(path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: "POST",
      headers: this.headers(),
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
    return this.handleResponse<T>(res)
  }

  async put<T = unknown>(path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: "PUT",
      headers: this.headers(),
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
    return this.handleResponse<T>(res)
  }

  async delete(path: string): Promise<void> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: "DELETE",
      headers: this.headers(),
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({})) as Record<string, any>
      throw new Error(body?.error?.message || `API error ${res.status}`)
    }
  }

  private async handleResponse<T>(res: Response): Promise<T> {
    if (!res.ok) {
      const body = await res.json().catch(() => ({})) as Record<string, any>
      throw new Error(body?.error?.message || `API error ${res.status}`)
    }
    if (res.status === 204) return undefined as T
    const json = await res.json() as { data: T }
    return json.data
  }
}
```

- [ ] **Step 2: Verify build**

Run: `cd packages/mcp && pnpm build`
Expected: Compiles with no errors

- [ ] **Step 3: Commit**

```bash
git add packages/mcp/src/client.ts
git commit -m "feat(mcp): add HTTP client with API key auth"
```

---

### Task 3: Server entry point with stdio transport

**Files:**
- Modify: `packages/mcp/src/index.ts`

- [ ] **Step 1: Implement the MCP server entry point**

Replace the placeholder `src/index.ts` with:

```typescript
#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { SkwottyClient } from "./client.js"

const DEFAULT_API_URL = "https://skwotty-api.dvillegaspro.workers.dev"

const apiKey = process.env.SKWOTTY_API_KEY
if (!apiKey) {
  console.error("SKWOTTY_API_KEY environment variable is required")
  process.exit(1)
}

const apiUrl = process.env.SKWOTTY_API_URL || DEFAULT_API_URL
const client = new SkwottyClient(apiKey, apiUrl)

const server = new McpServer({
  name: "skwotty",
  version: "0.1.0",
})

// Tools will be registered here in subsequent tasks

const transport = new StdioServerTransport()
await server.connect(transport)
```

- [ ] **Step 2: Verify build**

Run: `cd packages/mcp && pnpm build`
Expected: Compiles with no errors

- [ ] **Step 3: Verify startup validation**

Run: `cd packages/mcp && node dist/index.js 2>&1; echo "exit: $?"`
Expected: Output includes `SKWOTTY_API_KEY environment variable is required` and `exit: 1`

- [ ] **Step 4: Commit**

```bash
git add packages/mcp/src/index.ts
git commit -m "feat(mcp): server entry point with env validation and stdio transport"
```

---

### Task 4: User tools

**Files:**
- Create: `packages/mcp/src/tools/user.ts`
- Modify: `packages/mcp/src/index.ts` (import and register)

- [ ] **Step 1: Create user tools**

```typescript
import { z } from "zod"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import type { SkwottyClient } from "../client.js"

export function registerUserTools(server: McpServer, client: SkwottyClient) {
  server.tool(
    "skwotty_get_profile",
    "Get the current user's profile and settings (name, email, unit system, workout defaults).",
    {},
    async () => {
      try {
        const data = await client.get("/v1/me")
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_update_settings",
    "Update user preferences: name, unit system (imperial/metric), default rest timer, default sets/reps, RPE/RIR visibility, bodyweight.",
    {
      name: z.string().optional().describe("Display name"),
      unitSystem: z.enum(["imperial", "metric"]).optional(),
      defaultRestSec: z.number().optional().describe("Default rest timer in seconds"),
      defaultSets: z.number().optional().describe("Default number of sets per exercise"),
      defaultRepsMin: z.number().optional().describe("Default minimum reps"),
      defaultRepsMax: z.number().optional().describe("Default maximum reps"),
      showRpe: z.boolean().optional().describe("Show RPE (Rate of Perceived Exertion) column"),
      showRir: z.boolean().optional().describe("Show RIR (Reps in Reserve) column"),
      bodyweight: z.number().optional().describe("User's bodyweight"),
    },
    async (args) => {
      try {
        const data = await client.put("/v1/me", args)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )
}
```

- [ ] **Step 2: Register user tools in index.ts**

Add to `src/index.ts`, after the `const server = ...` block and before `const transport = ...`:

```typescript
import { registerUserTools } from "./tools/user.js"
```

Replace the `// Tools will be registered here in subsequent tasks` comment with:

```typescript
registerUserTools(server, client)
```

- [ ] **Step 3: Verify build**

Run: `cd packages/mcp && pnpm build`
Expected: Compiles with no errors

- [ ] **Step 4: Commit**

```bash
git add packages/mcp/src/tools/user.ts packages/mcp/src/index.ts
git commit -m "feat(mcp): add user profile tools (get_profile, update_settings)"
```

---

### Task 5: Exercise tools

**Files:**
- Create: `packages/mcp/src/tools/exercises.ts`
- Modify: `packages/mcp/src/index.ts` (import and register)

- [ ] **Step 1: Create exercise tools**

```typescript
import { z } from "zod"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import type { SkwottyClient } from "../client.js"

export function registerExerciseTools(server: McpServer, client: SkwottyClient) {
  server.tool(
    "skwotty_list_exercises",
    "Search the exercise library by name, muscle group, category, or equipment. Returns both built-in exercises and user-created custom exercises.",
    {
      search: z.string().optional().describe("Search by exercise name"),
      category: z.string().optional().describe("Filter by category (e.g. 'Chest', 'Back', 'Legs')"),
      equipment: z.string().optional().describe("Filter by equipment (e.g. 'Barbell', 'Dumbbell', 'Cable')"),
      muscle: z.string().optional().describe("Filter by primary or secondary muscle group"),
      limit: z.number().min(1).max(100).optional().describe("Results per page (default 50, max 100)"),
      offset: z.number().min(0).optional().describe("Pagination offset"),
    },
    async (args) => {
      try {
        const params: Record<string, string | undefined> = {
          search: args.search,
          category: args.category,
          equipment: args.equipment,
          muscle: args.muscle,
          limit: args.limit?.toString(),
          offset: args.offset?.toString(),
        }
        const data = await client.get("/v1/exercises", params)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_get_exercise",
    "Get full details of a specific exercise by ID, including instructions and muscle groups.",
    {
      id: z.string().describe("Exercise ID"),
    },
    async (args) => {
      try {
        const data = await client.get(`/v1/exercises/${args.id}`)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_create_exercise",
    "Create a new custom exercise in the user's library.",
    {
      name: z.string().describe("Exercise name"),
      category: z.string().describe("Category (e.g. 'Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core', 'Cardio')"),
      equipment: z.string().describe("Equipment needed (e.g. 'Barbell', 'Dumbbell', 'Cable', 'Machine', 'Bodyweight')"),
      primaryMuscles: z.array(z.string()).describe("Primary muscle groups targeted"),
      secondaryMuscles: z.array(z.string()).optional().describe("Secondary muscle groups targeted"),
      instructions: z.string().optional().describe("Exercise instructions"),
      isBodyweight: z.boolean().optional().describe("Whether this is a bodyweight exercise"),
    },
    async (args) => {
      try {
        const data = await client.post("/v1/exercises", args)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )
}
```

- [ ] **Step 2: Register in index.ts**

Add import:
```typescript
import { registerExerciseTools } from "./tools/exercises.js"
```

Add after `registerUserTools(server, client)`:
```typescript
registerExerciseTools(server, client)
```

- [ ] **Step 3: Verify build**

Run: `cd packages/mcp && pnpm build`
Expected: Compiles with no errors

- [ ] **Step 4: Commit**

```bash
git add packages/mcp/src/tools/exercises.ts packages/mcp/src/index.ts
git commit -m "feat(mcp): add exercise tools (list, get, create)"
```

---

### Task 6: Template tools

**Files:**
- Create: `packages/mcp/src/tools/templates.ts`
- Modify: `packages/mcp/src/index.ts` (import and register)

- [ ] **Step 1: Create template tools**

```typescript
import { z } from "zod"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import type { SkwottyClient } from "../client.js"

export function registerTemplateTools(server: McpServer, client: SkwottyClient) {
  server.tool(
    "skwotty_list_templates",
    "List all workout templates. Templates are reusable workout blueprints with pre-defined exercises and sets.",
    {
      limit: z.number().min(1).max(100).optional().describe("Results per page (default 50, max 100)"),
      offset: z.number().min(0).optional().describe("Pagination offset"),
    },
    async (args) => {
      try {
        const params: Record<string, string | undefined> = {
          limit: args.limit?.toString(),
          offset: args.offset?.toString(),
        }
        const data = await client.get("/v1/templates", params)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_get_template",
    "Get a workout template by ID with its full exercise and set details.",
    {
      id: z.string().describe("Template ID"),
    },
    async (args) => {
      try {
        const data = await client.get(`/v1/templates/${args.id}`)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_create_template",
    "Create a new workout template with exercises and sets. Templates can later be used to start workouts.",
    {
      name: z.string().describe("Template name"),
      description: z.string().optional().describe("Template description"),
      exercises: z.array(z.object({
        exerciseId: z.string().describe("Exercise ID from the exercise library"),
        order: z.number().describe("Order in the template (1-based)"),
        supersetGroup: z.number().optional().describe("Superset group number (exercises with same group are supersetted)"),
        notes: z.string().optional().describe("Notes for this exercise"),
        restSeconds: z.number().optional().describe("Rest time between sets in seconds"),
        sets: z.array(z.object({
          setNumber: z.number().describe("Set number (1-based)"),
          setType: z.enum(["working", "warmup", "dropset"]).optional().describe("Set type (default: working)"),
          weight: z.number().optional().describe("Target weight"),
          reps: z.number().optional().describe("Target reps"),
          rpe: z.number().optional().describe("Target RPE (1-10)"),
        })).optional().describe("Pre-defined sets (default: 3 working sets)"),
      })).describe("Exercises in the template"),
    },
    async (args) => {
      try {
        const data = await client.post("/v1/templates", args)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )
}
```

- [ ] **Step 2: Register in index.ts**

Add import:
```typescript
import { registerTemplateTools } from "./tools/templates.js"
```

Add after `registerExerciseTools(server, client)`:
```typescript
registerTemplateTools(server, client)
```

- [ ] **Step 3: Verify build**

Run: `cd packages/mcp && pnpm build`
Expected: Compiles with no errors

- [ ] **Step 4: Commit**

```bash
git add packages/mcp/src/tools/templates.ts packages/mcp/src/index.ts
git commit -m "feat(mcp): add template tools (list, get, create)"
```

---

### Task 7: Workout tools

**Files:**
- Create: `packages/mcp/src/tools/workouts.ts`
- Modify: `packages/mcp/src/index.ts` (import and register)

This is the largest tool file — 11 tools covering workout CRUD, exercise management within workouts, and set management.

- [ ] **Step 1: Create workout tools**

```typescript
import { z } from "zod"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import type { SkwottyClient } from "../client.js"

export function registerWorkoutTools(server: McpServer, client: SkwottyClient) {
  // ── Workout CRUD ──

  server.tool(
    "skwotty_list_workouts",
    "List workouts with optional filters for status and date range. Returns workouts with their exercises and sets.",
    {
      status: z.enum(["in_progress", "completed", "draft"]).optional().describe("Filter by workout status"),
      from: z.string().optional().describe("Start date filter (ISO date, e.g. '2026-01-01')"),
      to: z.string().optional().describe("End date filter (ISO date)"),
      limit: z.number().min(1).max(100).optional().describe("Results per page (default 50, max 100)"),
      offset: z.number().min(0).optional().describe("Pagination offset"),
    },
    async (args) => {
      try {
        const params: Record<string, string | undefined> = {
          status: args.status,
          from: args.from,
          to: args.to,
          limit: args.limit?.toString(),
          offset: args.offset?.toString(),
        }
        const data = await client.get("/v1/workouts", params)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_get_workout",
    "Get full details of a workout by ID, including all exercises and their sets with weights, reps, RPE, and completion status.",
    {
      id: z.string().describe("Workout ID"),
    },
    async (args) => {
      try {
        const data = await client.get(`/v1/workouts/${args.id}`)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_create_workout",
    "Create a new workout. Can be blank, or pre-populated with exercises and sets. Use sourceWorkoutId to clone from a template or previous workout.",
    {
      name: z.string().optional().describe("Workout name"),
      description: z.string().optional(),
      notes: z.string().optional(),
      status: z.enum(["in_progress", "completed", "draft"]).optional().describe("Workout status (default: in_progress)"),
      bodyweight: z.number().optional().describe("User's bodyweight at time of workout"),
      sourceWorkoutId: z.string().optional().describe("Clone exercises and sets from this workout or template ID"),
      exercises: z.array(z.object({
        exerciseId: z.string().describe("Exercise ID"),
        order: z.number().describe("Order in workout (1-based)"),
        restSeconds: z.number().optional().describe("Rest time between sets in seconds"),
        supersetGroup: z.number().optional().describe("Superset group number"),
        notes: z.string().optional(),
        sets: z.array(z.object({
          setNumber: z.number().describe("Set number (1-based)"),
          setType: z.enum(["working", "warmup", "dropset"]).optional(),
          weight: z.number().optional(),
          reps: z.number().optional(),
          rpe: z.number().optional().describe("Rate of Perceived Exertion (1-10)"),
        })).optional(),
      })).optional().describe("Exercises to include (ignored if sourceWorkoutId is provided)"),
    },
    async (args) => {
      try {
        const data = await client.post("/v1/workouts", args)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_update_workout",
    "Update a workout's name, notes, status, or other metadata. Set status to 'completed' to finish a workout (triggers personal record checks).",
    {
      id: z.string().describe("Workout ID"),
      name: z.string().optional(),
      description: z.string().optional(),
      notes: z.string().optional(),
      status: z.enum(["in_progress", "completed", "draft"]).optional(),
      bodyweight: z.number().optional(),
    },
    async (args) => {
      try {
        const { id, ...body } = args
        const data = await client.put(`/v1/workouts/${id}`, body)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_delete_workout",
    "Permanently delete a workout and all its exercises and sets. This cannot be undone.",
    {
      id: z.string().describe("Workout ID"),
    },
    async (args) => {
      try {
        await client.delete(`/v1/workouts/${args.id}`)
        return { content: [{ type: "text" as const, text: "Workout deleted successfully." }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  // ── Workout Exercises ──

  server.tool(
    "skwotty_add_exercise_to_workout",
    "Add an exercise to an existing workout. The exercise must exist in the exercise library.",
    {
      workoutId: z.string().describe("Workout ID"),
      exerciseId: z.string().describe("Exercise ID from the library"),
      sets: z.number().optional().describe("Number of empty sets to create (default: 1)"),
      supersetGroup: z.number().optional().describe("Superset group number"),
      notes: z.string().optional(),
    },
    async (args) => {
      try {
        const { workoutId, ...body } = args
        const data = await client.post(`/v1/workouts/${workoutId}/exercises`, body)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_update_workout_exercise",
    "Update a workout exercise entry's order, notes, rest time, or other settings.",
    {
      workoutId: z.string().describe("Workout ID"),
      entryId: z.string().describe("Workout exercise entry ID"),
      order: z.number().optional().describe("New order position"),
      supersetGroup: z.number().optional(),
      notes: z.string().optional(),
      restSeconds: z.number().optional().describe("Rest time between sets in seconds"),
    },
    async (args) => {
      try {
        const { workoutId, entryId, ...body } = args
        const data = await client.put(`/v1/workouts/${workoutId}/exercises/${entryId}`, body)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_remove_exercise_from_workout",
    "Remove an exercise and all its sets from a workout.",
    {
      workoutId: z.string().describe("Workout ID"),
      entryId: z.string().describe("Workout exercise entry ID"),
    },
    async (args) => {
      try {
        await client.delete(`/v1/workouts/${args.workoutId}/exercises/${args.entryId}`)
        return { content: [{ type: "text" as const, text: "Exercise removed from workout." }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  // ── Sets ──

  server.tool(
    "skwotty_add_set",
    "Add a new set to a workout exercise.",
    {
      workoutId: z.string().describe("Workout ID"),
      entryId: z.string().describe("Workout exercise entry ID"),
      setNumber: z.number().describe("Set number (1-based)"),
      setType: z.enum(["working", "warmup", "dropset", "amrap", "myor"]).optional().describe("Set type (default: working)"),
      weight: z.number().optional().describe("Weight used"),
      reps: z.number().optional().describe("Reps performed"),
      rpe: z.number().optional().describe("Rate of Perceived Exertion (1-10)"),
      rir: z.number().optional().describe("Reps in Reserve (0-5)"),
      isBodyweight: z.boolean().optional(),
      durationSec: z.number().optional().describe("Duration in seconds (for timed exercises)"),
    },
    async (args) => {
      try {
        const { workoutId, entryId, ...body } = args
        const data = await client.post(`/v1/workouts/${workoutId}/exercises/${entryId}/sets`, body)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_update_set",
    "Update a set's weight, reps, RPE, completion status, or other fields.",
    {
      workoutId: z.string().describe("Workout ID"),
      entryId: z.string().describe("Workout exercise entry ID"),
      setId: z.string().describe("Set ID"),
      setNumber: z.number().optional(),
      setType: z.enum(["working", "warmup", "dropset", "amrap", "myor"]).optional(),
      weight: z.number().optional(),
      reps: z.number().optional(),
      rpe: z.number().optional(),
      rir: z.number().optional(),
      isBodyweight: z.boolean().optional(),
      durationSec: z.number().optional(),
      completed: z.boolean().optional().describe("Mark set as completed"),
    },
    async (args) => {
      try {
        const { workoutId, entryId, setId, ...body } = args
        const data = await client.put(`/v1/workouts/${workoutId}/exercises/${entryId}/sets/${setId}`, body)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_delete_set",
    "Delete a set from a workout exercise.",
    {
      workoutId: z.string().describe("Workout ID"),
      entryId: z.string().describe("Workout exercise entry ID"),
      setId: z.string().describe("Set ID"),
    },
    async (args) => {
      try {
        await client.delete(`/v1/workouts/${args.workoutId}/exercises/${args.entryId}/sets/${args.setId}`)
        return { content: [{ type: "text" as const, text: "Set deleted." }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )
}
```

- [ ] **Step 2: Register in index.ts**

Add import:
```typescript
import { registerWorkoutTools } from "./tools/workouts.js"
```

Add after `registerTemplateTools(server, client)`:
```typescript
registerWorkoutTools(server, client)
```

- [ ] **Step 3: Verify build**

Run: `cd packages/mcp && pnpm build`
Expected: Compiles with no errors

- [ ] **Step 4: Commit**

```bash
git add packages/mcp/src/tools/workouts.ts packages/mcp/src/index.ts
git commit -m "feat(mcp): add workout tools (CRUD, exercises, sets — 11 tools)"
```

---

### Task 8: End-to-end smoke test

**Files:** None (testing only)

- [ ] **Step 1: Full build**

Run: `cd packages/mcp && pnpm build`
Expected: Compiles with no errors, `dist/` contains `index.js`, `client.js`, and `tools/*.js`

- [ ] **Step 2: Test startup without API key**

Run: `cd packages/mcp && node dist/index.js 2>&1; echo "exit: $?"`
Expected: `SKWOTTY_API_KEY environment variable is required` and `exit: 1`

- [ ] **Step 3: Test MCP tool listing**

Run:
```bash
cd packages/mcp && echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"test","version":"0.1.0"}}}' | SKWOTTY_API_KEY=sk_test node dist/index.js 2>/dev/null
```

Expected: JSON response containing server info with name `"skwotty"`. The server will hang waiting for more input — kill with Ctrl+C. The key thing is it doesn't crash on startup.

- [ ] **Step 4: Test with real API key (manual)**

Set the env var with a real key and use an MCP inspector or configure in Claude Code's `.mcp.json` to verify tools appear and a `skwotty_get_profile` call returns real data.

- [ ] **Step 5: Commit (no changes — verification only)**

No commit needed for this task unless fixes were required.

---

### Task 9: Final index.ts cleanup and README

**Files:**
- Verify: `packages/mcp/src/index.ts` (final state)

- [ ] **Step 1: Verify final state of index.ts**

The final `src/index.ts` should look like:

```typescript
#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { SkwottyClient } from "./client.js"
import { registerUserTools } from "./tools/user.js"
import { registerExerciseTools } from "./tools/exercises.js"
import { registerTemplateTools } from "./tools/templates.js"
import { registerWorkoutTools } from "./tools/workouts.js"

const DEFAULT_API_URL = "https://skwotty-api.dvillegaspro.workers.dev"

const apiKey = process.env.SKWOTTY_API_KEY
if (!apiKey) {
  console.error("SKWOTTY_API_KEY environment variable is required")
  process.exit(1)
}

const apiUrl = process.env.SKWOTTY_API_URL || DEFAULT_API_URL
const client = new SkwottyClient(apiKey, apiUrl)

const server = new McpServer({
  name: "skwotty",
  version: "0.1.0",
})

registerUserTools(server, client)
registerExerciseTools(server, client)
registerTemplateTools(server, client)
registerWorkoutTools(server, client)

const transport = new StdioServerTransport()
await server.connect(transport)
```

If it matches, no changes needed. If earlier tasks drifted, fix and rebuild.

- [ ] **Step 2: Final build and verify dist output**

Run: `cd packages/mcp && pnpm build && ls dist/ && ls dist/tools/`
Expected:
```
dist/: index.js, index.d.ts, client.js, client.d.ts
dist/tools/: workouts.js, exercises.js, templates.js, user.js (and .d.ts for each)
```

- [ ] **Step 3: Commit if any fixes were needed**

```bash
git add packages/mcp/
git commit -m "feat(mcp): finalize MCP server — 19 tools, ready for local use"
```
