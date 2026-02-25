# Skwotty Platform Migration Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Migrate Skwotty from a Next.js monolith to a local-first, plugin-driven, multi-platform fitness app on Vite + TanStack Router + SQLite + Capacitor + Cloudflare.

**Architecture:** Extract framework-agnostic business logic into a shared `core` package. Build a Vite SPA with TanStack Router that calls services directly (no HTTP layer). Add local SQLite for on-device storage, a plugin system with full API access, Capacitor for mobile, and a thin Cloudflare Workers sync server for optional cloud features.

**Tech Stack:** Vite, React 19, TanStack Router + Query, Zod, SQLite (wa-sqlite), Prisma, Capacitor, Hono, Cloudflare Workers/D1/R2, Lucia Auth, Tailwind CSS v4, Vitest

**Reference:** See `ROADMAP.md` for strategic context, architecture decisions, and trade-off analysis.

---

## Phase Overview

| Phase | Branches | What It Delivers |
|-------|----------|-----------------|
| 1. Foundation | 1-3 | Monorepo, core package extraction, test infrastructure |
| 2. Framework Migration | 4-7 | Vite + TanStack Router replaces Next.js |
| 3. Local-First | 8-11 | On-device SQLite, account-optional, no server dependency |
| 4. Plugin System | 12-14 | Plugin SDK, manager, extension points |
| 5. Multi-Platform | 15-17 | Capacitor mobile, platform adaptation, PWA |
| 6. Media | 18 | Photo/video capture and local storage |
| 7. Sync Infrastructure | 19-21 | Cloudflare sync server, sync engine, media sync |
| 8. User Migration | 22-23 | Export from old server, import into new app |
| 9. Plugin Ecosystem | 24-26 | Registry, in-app browser, official plugins |

---

## Codebase Inventory (Current State)

Before starting, understand what exists:

- **29 API route files** under `src/app/api/` — all will be deleted by end of Phase 3
- **26 page/layout files** under `src/app/` — all will be converted to TanStack Router routes in Phase 2
- **48 next/* imports** across the codebase — all must be replaced
- **7 service files** in `src/lib/services/` — framework-agnostic, move to core as-is
- **6 DTO files** in `src/lib/dto/` — framework-agnostic, move to core as-is
- **9 API client files** in `src/lib/api/client/` — will be deleted (replaced by direct service calls)
- **11 hook files** in `src/lib/api/hooks/` — will be rewritten to call services directly
- **0 test files** — clean slate
- **11 Prisma models** — move to core package
- **50+ React components** — transfer as-is (already client components)

---

## Phase 1: Foundation

### Task 1: Monorepo Setup

**Branch:** `feature/monorepo-setup`

**Goal:** Convert the project to a pnpm workspace monorepo with a `packages/` directory structure.

**Files:**
- Create: `pnpm-workspace.yaml`
- Create: `packages/core/package.json`
- Create: `packages/core/tsconfig.json`
- Create: `packages/core/src/index.ts`
- Create: `packages/web/package.json` (placeholder — populated in Phase 2)
- Modify: `package.json` (root — convert to workspace root)
- Modify: `tsconfig.json` (root — add project references)

**Step 1: Install pnpm if not already installed**

```bash
npm install -g pnpm
```

**Step 2: Create workspace config**

Create `pnpm-workspace.yaml` at project root:

```yaml
packages:
  - "packages/*"
```

**Step 3: Create core package scaffold**

```bash
mkdir -p packages/core/src
```

Create `packages/core/package.json`:

```json
{
  "name": "@skwotty/core",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "src/index.ts",
  "types": "src/index.ts",
  "scripts": {
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "zod": "^4.3.6"
  },
  "devDependencies": {
    "typescript": "^5.0.0"
  }
}
```

Create `packages/core/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "outDir": "dist",
    "rootDir": "src",
    "jsx": "react-jsx",
    "paths": {
      "@skwotty/core/*": ["./src/*"]
    }
  },
  "include": ["src/**/*.ts"]
}
```

Create `packages/core/src/index.ts`:

```ts
// @skwotty/core - shared business logic, DTOs, and constants
// Populated in Task 2
export {}
```

**Step 4: Create web package placeholder**

```bash
mkdir -p packages/web
```

Create `packages/web/package.json`:

```json
{
  "name": "@skwotty/web",
  "version": "0.1.0",
  "private": true,
  "dependencies": {
    "@skwotty/core": "workspace:*"
  }
}
```

**Step 5: Update root package.json**

Modify the root `package.json`: keep existing scripts but ensure it works as a workspace root. Add `"private": true` if not already present. Do NOT move dependencies yet — the existing Next.js app needs to keep working.

**Step 6: Install dependencies**

```bash
pnpm install
```

**Step 7: Verify existing app still works**

```bash
pnpm run dev
```

Navigate to the app, verify it loads correctly. The monorepo setup should not break anything.

**Step 8: Commit**

```bash
git checkout -b feature/monorepo-setup
git add pnpm-workspace.yaml packages/ pnpm-lock.yaml package.json
git commit -m "feat: initialize pnpm monorepo with core and web packages"
```

---

### Task 2: Extract Core Package

**Branch:** `feature/extract-core`

**Goal:** Move all framework-agnostic business logic (services, DTOs, constants, Prisma schema) into `packages/core`. The existing Next.js app should import from `@skwotty/core` after this task.

**Files to move (src → packages/core/src):**
- `src/lib/services/*.ts` → `packages/core/src/services/`
- `src/lib/dto/*.ts` → `packages/core/src/dto/`
- `src/lib/constants.ts` → `packages/core/src/constants.ts`
- `prisma/schema.prisma` → `packages/core/prisma/schema.prisma`
- `prisma/seed.ts` → `packages/core/prisma/seed.ts`
- `prisma/migrations/` → `packages/core/prisma/migrations/`

**Files to modify:**
- `packages/core/src/index.ts` — barrel export everything
- `packages/core/package.json` — add Prisma dependencies
- All files that import from `@/lib/services/*`, `@/lib/dto/*`, `@/lib/constants` — update import paths to `@skwotty/core`

**Step 1: Move service layer**

```bash
mkdir -p packages/core/src/services
cp src/lib/services/*.ts packages/core/src/services/
```

**Step 2: Move DTO layer**

```bash
mkdir -p packages/core/src/dto
cp src/lib/dto/*.ts packages/core/src/dto/
```

**Step 3: Move constants**

```bash
cp src/lib/constants.ts packages/core/src/constants.ts
```

**Step 4: Move Prisma schema and migrations**

```bash
mkdir -p packages/core/prisma
cp -r prisma/schema.prisma packages/core/prisma/
cp -r prisma/migrations packages/core/prisma/
cp prisma/seed.ts packages/core/prisma/
```

**Step 5: Update service imports**

Each service file imports from `@/lib/db` (the Prisma client) and `@/lib/dto/*`. Update the service files in core to use relative imports within the package. The database client becomes an injected dependency rather than a direct import — this is critical because the core package must work both server-side (current Next.js) and client-side (future local SQLite).

Refactor each service to accept a `db` parameter instead of importing it:

```ts
// Before (in src/lib/services/exercise.service.ts):
import { db } from "@/lib/db"

export async function listExercises(userId: string, filters: ListExercisesQuery) {
  return db.exercise.findMany({ where: { ... } })
}

// After (in packages/core/src/services/exercise.service.ts):
import type { PrismaClient } from "../../generated/prisma"
import type { ListExercisesQuery } from "../dto/exercise.dto"

export function createExerciseService(db: PrismaClient) {
  return {
    async list(userId: string, filters: ListExercisesQuery) {
      return db.exercise.findMany({ where: { ... } })
    },
    // ... other methods
  }
}
```

Apply this pattern to all 7 service files:
- `workout.service.ts` → `createWorkoutService(db)`
- `exercise.service.ts` → `createExerciseService(db)`
- `template.service.ts` → `createTemplateService(db)`
- `program.service.ts` → `createProgramService(db)`
- `user.service.ts` → `createUserService(db)`
- `coaching.service.ts` → `createCoachingService(db)`
- `analytics.service.ts` → `createAnalyticsService(db)`

**Step 6: Create barrel export**

`packages/core/src/index.ts`:

```ts
// Services
export { createWorkoutService } from "./services/workout.service"
export { createExerciseService } from "./services/exercise.service"
export { createTemplateService } from "./services/template.service"
export { createProgramService } from "./services/program.service"
export { createUserService } from "./services/user.service"
export { createCoachingService } from "./services/coaching.service"
export { createAnalyticsService } from "./services/analytics.service"

// DTOs
export * from "./dto/workout.dto"
export * from "./dto/exercise.dto"
export * from "./dto/template.dto"
export * from "./dto/program.dto"
export * from "./dto/user.dto"
export * from "./dto/coaching.dto"

// Constants
export * from "./constants"
```

**Step 7: Update API route imports**

Update all 29 API route files to import services from `@skwotty/core` instead of `@/lib/services/*`. The API routes now create service instances by passing the db client:

```ts
// In each API route file:
import { createWorkoutService } from "@skwotty/core"
import { db } from "@/lib/db"

const workoutService = createWorkoutService(db)

export async function GET(req: NextRequest) {
  // ... use workoutService.list(), etc.
}
```

**Step 8: Delete old source files**

Once all imports are updated and the app works:

```bash
rm -rf src/lib/services
rm -rf src/lib/dto
rm src/lib/constants.ts
```

Keep `prisma/` at root as a symlink or reference for now — the existing Next.js dev scripts expect it there.

**Step 9: Verify**

```bash
pnpm run dev
```

Test all major flows: create workout, add exercises, complete sets, view analytics. Everything should work identically.

**Step 10: Commit**

```bash
git checkout -b feature/extract-core
git add packages/core/ src/ prisma/
git commit -m "feat: extract services, DTOs, and constants into @skwotty/core package"
```

---

### Task 3: Test Infrastructure

**Branch:** `feature/test-infrastructure`

**Goal:** Set up Vitest for the core package and write tests for the service layer. This is the only testable layer right now (pure functions with injected db dependency).

**Files:**
- Create: `packages/core/vitest.config.ts`
- Create: `packages/core/src/services/__tests__/exercise.service.test.ts`
- Create: `packages/core/src/services/__tests__/workout.service.test.ts`
- Create: `packages/core/src/dto/__tests__/workout.dto.test.ts`
- Modify: `packages/core/package.json` — add vitest

**Step 1: Install Vitest**

```bash
cd packages/core
pnpm add -D vitest
```

**Step 2: Create Vitest config**

`packages/core/vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
  },
})
```

**Step 3: Write DTO validation tests**

Test that Zod schemas accept valid input and reject invalid input. Example for workout DTOs:

`packages/core/src/dto/__tests__/workout.dto.test.ts`:

```ts
import { describe, it, expect } from "vitest"
import { createWorkoutDto, addSetDto } from "../workout.dto"

describe("createWorkoutDto", () => {
  it("accepts valid workout input", () => {
    const result = createWorkoutDto.safeParse({
      name: "Morning Workout",
      status: "in_progress",
    })
    expect(result.success).toBe(true)
  })

  it("rejects invalid status", () => {
    const result = createWorkoutDto.safeParse({
      name: "Test",
      status: "invalid",
    })
    expect(result.success).toBe(false)
  })
})

describe("addSetDto", () => {
  it("accepts valid set input", () => {
    const result = addSetDto.safeParse({
      weight: 135,
      reps: 8,
      setType: "working",
    })
    expect(result.success).toBe(true)
  })

  it("rejects negative weight", () => {
    const result = addSetDto.safeParse({
      weight: -10,
      reps: 8,
    })
    expect(result.success).toBe(false)
  })
})
```

Write similar tests for all 6 DTO files. Focus on boundary conditions: required vs optional fields, enum values, numeric ranges.

**Step 4: Write service layer tests with mock db**

The service factory pattern makes testing easy — inject a mock Prisma client:

`packages/core/src/services/__tests__/exercise.service.test.ts`:

```ts
import { describe, it, expect, vi } from "vitest"
import { createExerciseService } from "../exercise.service"

function mockDb() {
  return {
    exercise: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  } as any
}

describe("exerciseService", () => {
  it("list returns exercises for user", async () => {
    const db = mockDb()
    db.exercise.findMany.mockResolvedValue([
      { id: "1", name: "Squat", category: "legs" },
    ])

    const service = createExerciseService(db)
    const result = await service.list("user-1", {})

    expect(db.exercise.findMany).toHaveBeenCalled()
    expect(result).toHaveLength(1)
    expect(result[0].name).toBe("Squat")
  })
})
```

Write tests for the critical paths in each service. Prioritize:
- Workout creation (3 paths: empty, from source, with exercises)
- Workout completion (status transition + PR detection)
- Exercise CRUD
- Set CRUD with validation

**Step 5: Add test script**

Update `packages/core/package.json`:

```json
{
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```

**Step 6: Run tests**

```bash
cd packages/core
pnpm test
```

All tests should pass.

**Step 7: Commit**

```bash
git checkout -b feature/test-infrastructure
git add packages/core/
git commit -m "feat: add Vitest test infrastructure and core package tests"
```

---

## Phase 2: Framework Migration

### Task 4: Vite + TanStack Router Scaffold

**Branch:** `feature/vite-scaffold`

**Goal:** Create the new Vite-based web application in `packages/web` with TanStack Router and TanStack Query configured. No routes migrated yet — just the shell.

**Files:**
- Create: `packages/web/vite.config.ts`
- Create: `packages/web/index.html`
- Create: `packages/web/src/main.tsx`
- Create: `packages/web/src/App.tsx`
- Create: `packages/web/src/routes/__root.tsx`
- Create: `packages/web/src/routes/index.tsx`
- Create: `packages/web/src/routeTree.gen.ts` (auto-generated)
- Create: `packages/web/tsconfig.json`
- Modify: `packages/web/package.json`

**Step 1: Install dependencies**

```bash
cd packages/web
pnpm add react react-dom @tanstack/react-router @tanstack/react-query
pnpm add -D vite @vitejs/plugin-react @tanstack/router-plugin typescript @types/react @types/react-dom @tanstack/react-router-devtools @tanstack/react-query-devtools
```

**Step 2: Create Vite config**

`packages/web/vite.config.ts`:

```ts
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import { TanStackRouterVite } from "@tanstack/router-plugin/vite"

export default defineConfig({
  plugins: [
    TanStackRouterVite(),
    react(),
  ],
  resolve: {
    alias: {
      "@": "/src",
    },
  },
})
```

**Step 3: Create index.html**

`packages/web/index.html`:

```html
<!DOCTYPE html>
<html lang="en" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Skwotty</title>
  </head>
  <body class="bg-background text-foreground">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

**Step 4: Create app entry point**

`packages/web/src/main.tsx`:

```tsx
import React from "react"
import ReactDOM from "react-dom/client"
import { RouterProvider, createRouter } from "@tanstack/react-router"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { routeTree } from "./routeTree.gen"

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60, // 1 minute
      retry: false,
    },
  },
})

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreloadStaleTime: 0, // Delegate cache decisions to TanStack Query
})

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router
  }
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </React.StrictMode>
)
```

**Step 5: Create root route**

`packages/web/src/routes/__root.tsx`:

```tsx
import { createRootRouteWithContext, Outlet } from "@tanstack/react-router"
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools"
import { ReactQueryDevtools } from "@tanstack/react-query-devtools"
import type { QueryClient } from "@tanstack/react-query"

interface RouterContext {
  queryClient: QueryClient
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: () => (
    <>
      <Outlet />
      <TanStackRouterDevtools position="bottom-right" />
      <ReactQueryDevtools buttonPosition="bottom-left" />
    </>
  ),
})
```

**Step 6: Create placeholder index route**

`packages/web/src/routes/index.tsx`:

```tsx
import { createFileRoute } from "@tanstack/react-router"

export const Route = createFileRoute("/")({
  component: () => <div>Skwotty — Migration in progress</div>,
})
```

**Step 7: Add scripts and verify**

Update `packages/web/package.json` scripts:

```json
{
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  }
}
```

```bash
cd packages/web
pnpm dev
```

Verify the app loads at `http://localhost:5173` with the placeholder text and both devtools panels visible.

**Step 8: Commit**

```bash
git checkout -b feature/vite-scaffold
git add packages/web/
git commit -m "feat: scaffold Vite + TanStack Router web application"
```

---

### Task 5: Migrate Routes and Pages

**Branch:** `feature/migrate-routes`

**Goal:** Convert all 26 Next.js page/layout files into TanStack Router file-based routes. Components and business logic are NOT migrated yet — this task creates the route structure with placeholder components that import the real ones later.

**Route mapping (Next.js App Router → TanStack Router):**

| Next.js Path | TanStack Router File | URL |
|---|---|---|
| `src/app/layout.tsx` | `routes/__root.tsx` | (root layout) |
| `src/app/page.tsx` | `routes/index.tsx` | `/` |
| `src/app/login/page.tsx` | `routes/login.tsx` | `/login` |
| `src/app/register/page.tsx` | `routes/register.tsx` | `/register` |
| `src/app/forgot-password/page.tsx` | `routes/forgot-password.tsx` | `/forgot-password` |
| `src/app/reset-password/page.tsx` | `routes/reset-password.tsx` | `/reset-password` |
| `src/app/(app)/layout.tsx` | `routes/_app.tsx` | (layout route) |
| `src/app/(app)/dashboard/page.tsx` | `routes/_app/dashboard.tsx` | `/dashboard` |
| `src/app/(app)/exercises/page.tsx` | `routes/_app/exercises.tsx` | `/exercises` |
| `src/app/(app)/analytics/page.tsx` | `routes/_app/analytics.tsx` | `/analytics` |
| `src/app/(app)/settings/page.tsx` | `routes/_app/settings.tsx` | `/settings` |
| `src/app/(app)/templates/page.tsx` | `routes/_app/templates.tsx` | `/templates` |
| `src/app/(app)/templates/new/page.tsx` | `routes/_app/templates.new.tsx` | `/templates/new` |
| `src/app/(app)/templates/[id]/edit/page.tsx` | `routes/_app/templates.$id.edit.tsx` | `/templates/:id/edit` |
| `src/app/(app)/workout/new/page.tsx` | `routes/_app/workout.new.tsx` | `/workout/new` |
| `src/app/(app)/workout/[id]/page.tsx` | `routes/_app/workout.$id.tsx` | `/workout/:id` |
| `src/app/(app)/workout/[id]/live/page.tsx` | `routes/_app/workout.$id.live.tsx` | `/workout/:id/live` |
| `src/app/(app)/workout/[id]/edit/page.tsx` | `routes/_app/workout.$id.edit.tsx` | `/workout/:id/edit` |
| `src/app/(app)/workout/[id]/log/page.tsx` | `routes/_app/workout.$id.log.tsx` | `/workout/:id/log` |
| `src/app/(app)/program/page.tsx` | `routes/_app/program.tsx` | `/program` |
| `src/app/(app)/program/new/page.tsx` | `routes/_app/program.new.tsx` | `/program/new` |
| `src/app/(app)/program/[id]/page.tsx` | `routes/_app/program.$id.tsx` | `/program/:id` |
| `src/app/(app)/coaching/layout.tsx` | `routes/_app/coaching.tsx` | (layout) |
| `src/app/(app)/coaching/page.tsx` | `routes/_app/coaching/index.tsx` | `/coaching` |
| `src/app/(app)/coaching/programs/new/page.tsx` | `routes/_app/coaching/programs.new.tsx` | `/coaching/programs/new` |
| `src/app/(app)/coaching/programs/[id]/page.tsx` | `routes/_app/coaching/programs.$id.tsx` | `/coaching/programs/:id` |

**Step 1: Create the layout route for authenticated pages**

`packages/web/src/routes/_app.tsx`:

```tsx
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router"

export const Route = createFileRoute("/_app")({
  // Auth check will go here in Phase 3 (for now, always allow)
  component: AppLayout,
})

function AppLayout() {
  return (
    <div className="flex min-h-screen">
      {/* Navigation component will be migrated in Task 6 */}
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  )
}
```

**Step 2: Create each route file**

For each route, create the TanStack Router file. Example for a parameterized route with search params:

`packages/web/src/routes/_app/workout.$id.tsx`:

```tsx
import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"
import { zodValidator } from "@tanstack/zod-adapter"

const workoutSearchSchema = z.object({
  tab: z.enum(["summary", "edit"]).catch("summary"),
})

export const Route = createFileRoute("/_app/workout/$id")({
  validateSearch: zodValidator(workoutSearchSchema),
  component: WorkoutPage,
})

function WorkoutPage() {
  const { id } = Route.useParams()
  const { tab } = Route.useSearch()
  // Component body migrated in Task 6
  return <div>Workout {id} — tab: {tab}</div>
}
```

Repeat for all 26 routes. Each route file follows the same pattern:
1. `createFileRoute` with the path
2. `validateSearch` with Zod if the page uses search params
3. Placeholder component that will be filled with real UI in Task 6

**Step 3: Verify route tree generation**

```bash
cd packages/web
pnpm dev
```

The TanStack Router Vite plugin should auto-generate `src/routeTree.gen.ts`. Check that all routes appear in the devtools panel.

**Step 4: Commit**

```bash
git checkout -b feature/migrate-routes
git add packages/web/src/routes/
git commit -m "feat: create TanStack Router file-based route structure for all pages"
```

---

### Task 6: Migrate Components

**Branch:** `feature/migrate-components`

**Goal:** Move all React components from the Next.js app into the Vite app. Replace all `next/*` imports with TanStack Router equivalents. Wire up real component code into the route files created in Task 5.

**Import replacements (apply to all files):**

| Next.js Import | TanStack Router Replacement |
|---|---|
| `import { useRouter } from "next/navigation"` | `import { useNavigate } from "@tanstack/react-router"` |
| `import { useSearchParams } from "next/navigation"` | `Route.useSearch()` (per-route, typed) |
| `import { useParams } from "next/navigation"` | `Route.useParams()` (per-route, typed) |
| `import { usePathname } from "next/navigation"` | `import { useRouterState } from "@tanstack/react-router"` → `useRouterState({ select: s => s.location.pathname })` |
| `import Link from "next/link"` | `import { Link } from "@tanstack/react-router"` |
| `import { redirect } from "next/navigation"` | `import { redirect } from "@tanstack/react-router"` (in `beforeLoad`) or `navigate({ to: "/path" })` |
| `router.push("/path")` | `navigate({ to: "/path" })` |
| `router.back()` | `navigate({ to: "..", from: Route.fullPath })` or `window.history.back()` |
| `import { Geist } from "next/font/google"` | Load via `<link>` in `index.html` or `@fontsource` package |

**Step 1: Copy component directories**

```bash
cp -r src/components/* packages/web/src/components/
```

**Step 2: Copy shared lib files**

Copy the files the components depend on that are NOT in core:

```bash
mkdir -p packages/web/src/lib
cp src/lib/utils.ts packages/web/src/lib/
cp -r src/lib/hooks packages/web/src/lib/
cp -r src/lib/api packages/web/src/lib/  # Hooks and types (clients deleted in Phase 3)
```

**Step 3: Copy Tailwind CSS**

```bash
cp src/app/globals.css packages/web/src/globals.css
```

Import in `packages/web/src/main.tsx`:

```tsx
import "./globals.css"
```

Install Tailwind:

```bash
cd packages/web
pnpm add -D tailwindcss @tailwindcss/postcss postcss
```

Create `packages/web/postcss.config.mjs`:

```js
export default {
  plugins: {
    "@tailwindcss/postcss": {},
  },
}
```

**Step 4: Replace next/* imports across all copied files**

This is the bulk of the work. Go through every file that imports from `next/*` and apply the replacement table above. The 48 imports are spread across:

- 3 API hook files (`use-workouts.ts`, `use-templates.ts`, `use-programs.ts`) — replace `useRouter` with `useNavigate`
- 1 nav component (`nav.tsx`) — replace `Link` and `usePathname`
- 20+ page components — already in route files, replace `useRouter`/`useSearchParams`/`useParams`

**Key pattern for hooks that use `useRouter` for navigation:**

```ts
// Before:
import { useRouter } from "next/navigation"
const router = useRouter()
router.push(`/workout/${id}/live`)

// After:
import { useNavigate } from "@tanstack/react-router"
const navigate = useNavigate()
navigate({ to: "/workout/$id/live", params: { id } })
```

**Step 5: Wire components into route files**

Replace the placeholder components in each route file with the real migrated components. Example:

```tsx
// routes/_app/dashboard.tsx
import { createFileRoute } from "@tanstack/react-router"
import { DashboardPage } from "@/components/dashboard"  // migrated component

export const Route = createFileRoute("/_app/dashboard")({
  component: DashboardPage,
})
```

**Step 6: Verify**

```bash
cd packages/web
pnpm dev
```

Navigate through every page in the app. Verify:
- Navigation works (sidebar links, back buttons)
- Parameterized routes load correctly (`/workout/123`)
- Search params work (`/workout/123?tab=edit`)
- All UI renders correctly (Tailwind, Radix components, icons)

**Step 7: Commit**

```bash
git checkout -b feature/migrate-components
git add packages/web/
git commit -m "feat: migrate all components and pages to Vite + TanStack Router"
```

---

### Task 7: Remove Next.js

**Branch:** `feature/remove-nextjs`

**Goal:** Delete all Next.js-specific code and configuration. The `packages/web` Vite app is now the only frontend.

**Files to delete:**
- `src/app/` — entire directory (all pages, layouts, API routes, globals.css)
- `src/components/` — already copied to packages/web
- `src/lib/` — services/DTOs moved to core, hooks/api moved to web
- `src/generated/` — Prisma generated client (regenerated in core)
- `next.config.ts`
- `next-env.d.ts`
- `.next/` — build output

**Files to modify:**
- Root `package.json` — remove Next.js dependencies, update scripts
- Root `tsconfig.json` — remove Next.js-specific config

**Step 1: Delete Next.js source**

```bash
rm -rf src/
rm -f next.config.ts next-env.d.ts
rm -rf .next/
```

**Step 2: Update root package.json**

Remove Next.js and related dependencies from root:
- `next`
- `next-auth`
- `@auth/prisma-adapter`

Update scripts to point to workspace packages:

```json
{
  "scripts": {
    "dev": "pnpm --filter @skwotty/web dev",
    "build": "pnpm --filter @skwotty/web build",
    "test": "pnpm --filter @skwotty/core test",
    "db:migrate": "pnpm --filter @skwotty/core db:migrate",
    "db:seed": "pnpm --filter @skwotty/core db:seed",
    "db:studio": "pnpm --filter @skwotty/core db:studio"
  }
}
```

**Step 3: Verify clean build**

```bash
pnpm install
pnpm run dev
pnpm run build
```

The Vite app should build and run cleanly with zero Next.js remnants.

**Step 4: Commit**

```bash
git checkout -b feature/remove-nextjs
git add -A
git commit -m "feat: remove Next.js — Vite + TanStack Router is now the sole frontend"
```

---

## Phase 3: Local-First

### Task 8: Local SQLite Database

**Branch:** `feature/local-sqlite`

**Goal:** Replace server-side PostgreSQL with on-device SQLite. The web app uses wa-sqlite (WASM) for browser-based SQLite. Schema initialization happens on first app load.

**Files:**
- Create: `packages/core/src/db/local-database.ts` — SQLite initialization and schema management
- Create: `packages/core/src/db/schema.sql` — DDL generated from Prisma schema
- Create: `packages/core/src/db/migrations.ts` — versioned migration runner
- Create: `packages/core/src/db/seed-exercises.ts` — exercise library seed data (extracted from prisma/seed.ts)
- Create: `packages/web/src/lib/database.ts` — wa-sqlite WASM initialization for browser
- Modify: `packages/core/package.json` — add wa-sqlite dependency

**Step 1: Generate SQLite DDL from Prisma schema**

Use the existing Prisma schema as the source of truth. Generate a SQL file that creates all tables with SQLite-compatible types. This replaces Prisma's migration system for on-device use.

`packages/core/src/db/schema.sql`:

```sql
-- Schema version: 1
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS _schema_version (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  -- Local-only: no email/password needed
  unit_system TEXT NOT NULL DEFAULT 'imperial',
  default_rest_sec INTEGER NOT NULL DEFAULT 90,
  show_rpe INTEGER NOT NULL DEFAULT 0,
  show_rir INTEGER NOT NULL DEFAULT 0,
  bodyweight REAL,
  default_reps_min INTEGER NOT NULL DEFAULT 8,
  default_reps_max INTEGER NOT NULL DEFAULT 12,
  default_sets INTEGER NOT NULL DEFAULT 3,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS exercises (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  primary_muscles TEXT NOT NULL DEFAULT '[]',
  secondary_muscles TEXT NOT NULL DEFAULT '[]',
  equipment TEXT,
  instructions TEXT,
  is_custom INTEGER NOT NULL DEFAULT 0,
  is_bodyweight INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ... (remaining tables follow the same pattern as Prisma schema)
-- Workouts, WorkoutExercises, WorkoutSets, PersonalRecords,
-- Programs, ProgramWorkouts, Templates (via workout status),
-- CoachClient, CoachingInvite
```

**Step 2: Create migration runner**

`packages/core/src/db/migrations.ts`:

```ts
export interface Migration {
  version: number
  description: string
  up: string // SQL statements
}

export const migrations: Migration[] = [
  {
    version: 1,
    description: "Initial schema",
    up: "-- contents of schema.sql",
  },
  // Future migrations added here — always additive (add columns/tables, never rename/remove)
]

export async function runMigrations(db: SqliteDatabase) {
  // Create version table if not exists
  // Check current version
  // Apply all migrations > current version in a transaction
  // Update version table
}
```

**Step 3: Create browser SQLite adapter**

`packages/web/src/lib/database.ts`:

```ts
import * as SQLite from "wa-sqlite"
// Initialize wa-sqlite WASM
// Create database in OPFS (Origin Private File System) for persistence
// Return a database handle that the core services can use
// Expose a query interface compatible with what services expect
```

This is the most complex step — bridging wa-sqlite's API to the interface that core services expect. The core services currently expect a Prisma-like API. Two options:

**Option A:** Use `@electric-sql/pglite` or `sqlocal` which provides a higher-level API over wa-sqlite.

**Option B:** Write a thin adapter that translates Prisma-style calls (`findMany`, `create`, `update`) to raw SQL queries.

Option A is recommended for MVP — it's faster to implement and well-documented.

**Step 4: Seed exercise library on first launch**

Extract the 55 exercises from `prisma/seed.ts` into a JSON file:

`packages/core/src/db/seed-exercises.json`:

```json
[
  {
    "name": "Barbell Bench Press",
    "category": "chest",
    "primaryMuscles": ["chest"],
    "secondaryMuscles": ["triceps", "shoulders"],
    "equipment": "barbell",
    "isBodyweight": false
  }
  // ... 54 more
]
```

On first app load, if the exercises table is empty, seed it from this JSON.

**Step 5: Verify**

Open the app in the browser. The SQLite database should initialize in OPFS. Verify with browser DevTools > Application > Storage.

**Step 6: Commit**

```bash
git checkout -b feature/local-sqlite
git add packages/core/src/db/ packages/web/src/lib/database.ts
git commit -m "feat: add local SQLite database with wa-sqlite WASM for browser"
```

---

### Task 9: Remove Auth Requirement

**Branch:** `feature/remove-auth-requirement`

**Goal:** Make the app work without any user account. Remove NextAuth, login/register pages, and auth guards. The app creates a local-only "device user" on first launch.

**Files to delete:**
- `packages/web/src/routes/login.tsx`
- `packages/web/src/routes/register.tsx`
- `packages/web/src/routes/forgot-password.tsx`
- `packages/web/src/routes/reset-password.tsx`
- Any remaining auth configuration files

**Files to modify:**
- `packages/web/src/routes/__root.tsx` — remove auth check
- `packages/web/src/routes/_app.tsx` — remove auth guard, remove redirect to login
- All service calls — use a local device user ID instead of session user ID

**Step 1: Create device user concept**

On first app launch, create a single "device user" in the local SQLite database with a generated UUID. Store the ID in localStorage as a fallback reference.

`packages/web/src/lib/device-user.ts`:

```ts
import { v4 as uuid } from "uuid"

const DEVICE_USER_KEY = "skwotty_device_user_id"

export function getDeviceUserId(): string {
  let id = localStorage.getItem(DEVICE_USER_KEY)
  if (!id) {
    id = uuid()
    localStorage.setItem(DEVICE_USER_KEY, id)
  }
  return id
}
```

**Step 2: Remove auth-related routes**

Delete login, register, forgot-password, reset-password route files. Remove any `beforeLoad` auth guards from the `_app` layout route.

**Step 3: Update the app layout**

The `_app.tsx` layout route no longer checks for a session. It always renders the app:

```tsx
export const Route = createFileRoute("/_app")({
  component: AppLayout,
})
```

**Step 4: Remove auth dependencies**

```bash
pnpm remove next-auth @auth/prisma-adapter bcryptjs
```

**Step 5: Verify**

```bash
cd packages/web
pnpm dev
```

App should load directly to the dashboard with no login screen.

**Step 6: Commit**

```bash
git checkout -b feature/remove-auth-requirement
git add -A
git commit -m "feat: remove auth requirement — app works with local device user, no account needed"
```

---

### Task 10: Direct Service Calls

**Branch:** `feature/direct-service-calls`

**Goal:** Replace the HTTP client layer (BaseClient → fetch → API routes → services) with direct service calls (hooks → services → local SQLite). This is the key architectural shift — the frontend now calls business logic directly instead of going through an HTTP API.

**Files to delete:**
- `packages/web/src/lib/api/client/` — entire directory (all HTTP clients)
- `packages/web/src/lib/api-helpers.ts` — server-side response helpers

**Files to create:**
- `packages/web/src/lib/services.ts` — instantiate core services with the local database

**Files to modify:**
- All hook files in `packages/web/src/lib/api/hooks/` — replace `api.workouts.list()` calls with `services.workouts.list(deviceUserId, ...)`

**Step 1: Create local service instances**

`packages/web/src/lib/services.ts`:

```ts
import {
  createWorkoutService,
  createExerciseService,
  createTemplateService,
  createProgramService,
  createUserService,
  createCoachingService,
  createAnalyticsService,
} from "@skwotty/core"
import { getDatabase } from "./database"

const db = getDatabase()

export const services = {
  workouts: createWorkoutService(db),
  exercises: createExerciseService(db),
  templates: createTemplateService(db),
  programs: createProgramService(db),
  user: createUserService(db),
  coaching: createCoachingService(db),
  analytics: createAnalyticsService(db),
}
```

**Step 2: Rewrite hooks to call services directly**

Example for `use-exercises.ts`:

```ts
// Before:
const { data } = useQuery({
  queryKey: queryKeys.exercises.all,
  queryFn: () => api.exercises.list(),
})

// After:
import { services } from "@/lib/services"
import { getDeviceUserId } from "@/lib/device-user"

const userId = getDeviceUserId()
const { data } = useQuery({
  queryKey: queryKeys.exercises.all,
  queryFn: () => services.exercises.list(userId, {}),
})
```

Apply this pattern to all 11 hook files. The key change: every `api.domain.method()` call becomes `services.domain.method(userId, ...)`.

**Step 3: Delete HTTP client layer**

```bash
rm -rf packages/web/src/lib/api/client/
rm -f packages/web/src/lib/api-helpers.ts
```

**Step 4: Verify**

Test all major flows:
- View dashboard (lists workouts)
- Create a workout
- Add exercises to a workout
- Complete sets
- View exercise library
- Create/use a template

All data should be read from and written to the local SQLite database.

**Step 5: Commit**

```bash
git checkout -b feature/direct-service-calls
git add -A
git commit -m "feat: replace HTTP API calls with direct local service calls"
```

---

### Task 11: Remove API Layer

**Branch:** `feature/remove-api-layer`

**Goal:** Clean up. Delete all remaining server-side code (API routes were removed with Next.js, but any lingering references to the HTTP layer should be cleaned up).

**Files to delete (if still present):**
- Any remaining references to `BaseClient`, `ApiError` (from HTTP client)
- `packages/web/src/lib/api/client/` (should already be gone)
- Any server-side utility files

**Files to modify:**
- `packages/web/src/lib/api/types.ts` — keep response types if still used by components, or migrate them to core
- `packages/web/src/lib/api/index.ts` — update barrel exports (remove `api`, `ApiError`)

**Step 1: Audit remaining imports**

Search for any remaining imports of `api` (the HTTP client singleton), `ApiError`, `BaseClient` across the web package. Remove or replace them.

**Step 2: Move shared types to core if needed**

If `types.ts` defines types that components use (like `WorkoutData`, `SetData`), move them to `@skwotty/core` so they're the single source of truth.

**Step 3: Clean up barrel exports**

`packages/web/src/lib/api/index.ts` should now only export:
- Hooks (`useWorkout`, `useWorkouts`, etc.)
- Query keys (`queryKeys`)
- Types (if not moved to core)

**Step 4: Verify clean build**

```bash
cd packages/web
pnpm build
```

No TypeScript errors, no unused imports, clean build.

**Step 5: Commit**

```bash
git checkout -b feature/remove-api-layer
git add -A
git commit -m "feat: remove HTTP API layer — app is fully local-first"
```

---

## Phase 4: Plugin System

### Task 12: Plugin SDK

**Branch:** `feature/plugin-sdk`

**Goal:** Create the `@skwotty/plugin-sdk` package that plugin authors will use. Defines the `SkwottyPlugin` base class, the `PluginAPI` interface, event types, and extension point types.

**Files:**
- Create: `packages/plugin-sdk/package.json`
- Create: `packages/plugin-sdk/tsconfig.json`
- Create: `packages/plugin-sdk/src/index.ts`
- Create: `packages/plugin-sdk/src/plugin.ts` — base class
- Create: `packages/plugin-sdk/src/api.ts` — PluginAPI interface
- Create: `packages/plugin-sdk/src/events.ts` — event type definitions
- Create: `packages/plugin-sdk/src/extensions.ts` — extension point types (views, commands, metrics, settings)
- Create: `packages/plugin-sdk/src/storage.ts` — per-plugin storage interface
- Create: `packages/plugin-sdk/src/manifest.ts` — manifest type definition

**Step 1: Create package**

```bash
mkdir -p packages/plugin-sdk/src
```

**Step 2: Define the plugin base class**

`packages/plugin-sdk/src/plugin.ts`:

```ts
import type { PluginAPI } from "./api"
import type { PluginManifest } from "./manifest"

export abstract class SkwottyPlugin {
  app: PluginAPI
  manifest: PluginManifest

  constructor(app: PluginAPI, manifest: PluginManifest) {
    this.app = app
    this.manifest = manifest
  }

  abstract onLoad(): Promise<void>
  abstract onUnload(): Promise<void>
}
```

**Step 3: Define events**

`packages/plugin-sdk/src/events.ts`:

```ts
export interface SkwottyEvents {
  "workout:created": { workoutId: string }
  "workout:started": { workoutId: string }
  "workout:completed": { workoutId: string; durationSec: number }
  "workout:deleted": { workoutId: string }
  "set:completed": { workoutId: string; exerciseId: string; setId: string; weight: number; reps: number }
  "exercise:added": { workoutId: string; exerciseId: string }
  "exercise:removed": { workoutId: string; exerciseId: string }
  "pr:detected": { exerciseId: string; recordType: string; value: number }
  "app:loaded": {}
  "app:unloaded": {}
}

export type SkwottyEvent = keyof SkwottyEvents
```

**Step 4: Define extension point types**

`packages/plugin-sdk/src/extensions.ts`:

```ts
export interface Command {
  id: string
  name: string
  icon?: string
  callback: () => void | Promise<void>
}

export interface ViewRegistration {
  id: string
  name: string
  icon?: string
  component: () => any // React component
}

export interface MetricRegistration {
  id: string
  label: string
  type: "number" | "string" | "duration"
  appliesTo?: string[] // exercise categories
}

export interface SettingsTabRegistration {
  id: string
  name: string
  component: () => any // React component
}
```

**Step 5: Define the PluginAPI interface**

`packages/plugin-sdk/src/api.ts`:

```ts
import type { SkwottyEvent, SkwottyEvents } from "./events"
import type { Command, ViewRegistration, MetricRegistration, SettingsTabRegistration } from "./extensions"

export interface PluginDataAPI {
  workouts: {
    list(filters?: any): Promise<any[]>
    getById(id: string): Promise<any>
    create(input: any): Promise<any>
    update(id: string, input: any): Promise<any>
    delete(id: string): Promise<void>
  }
  exercises: {
    list(filters?: any): Promise<any[]>
    getById(id: string): Promise<any>
    create(input: any): Promise<any>
    update(id: string, input: any): Promise<any>
    delete(id: string): Promise<void>
  }
  sets: {
    update(id: string, input: any): Promise<any>
  }
  // Add more domains as needed
}

export interface PluginStorageAPI {
  get<T = any>(key: string): Promise<T | null>
  set<T = any>(key: string, value: T): Promise<void>
  delete(key: string): Promise<void>
  getAll(): Promise<Record<string, any>>
}

export interface PluginAPI {
  data: PluginDataAPI
  storage: PluginStorageAPI

  // Events
  on<E extends SkwottyEvent>(event: E, handler: (data: SkwottyEvents[E]) => void | Promise<void>): void
  off<E extends SkwottyEvent>(event: E, handler: (data: SkwottyEvents[E]) => void | Promise<void>): void

  // Extension points
  registerView(registration: ViewRegistration): void
  registerMetric(registration: MetricRegistration): void
  addCommand(command: Command): void
  addSettingsTab(tab: SettingsTabRegistration): void

  // Inter-plugin communication
  exposeApi(api: Record<string, (...args: any[]) => any>): void
  getPluginApi(pluginId: string): Record<string, (...args: any[]) => any> | null
}
```

**Step 6: Define manifest**

`packages/plugin-sdk/src/manifest.ts`:

```ts
export interface PluginManifest {
  id: string
  name: string
  version: string
  minAppVersion: string
  author: string
  description: string
  main: string
  permissions?: string[]
}
```

**Step 7: Barrel export**

`packages/plugin-sdk/src/index.ts`:

```ts
export { SkwottyPlugin } from "./plugin"
export type { PluginAPI, PluginDataAPI, PluginStorageAPI } from "./api"
export type { SkwottyEvents, SkwottyEvent } from "./events"
export type { Command, ViewRegistration, MetricRegistration, SettingsTabRegistration } from "./extensions"
export type { PluginManifest } from "./manifest"
```

**Step 8: Commit**

```bash
git checkout -b feature/plugin-sdk
git add packages/plugin-sdk/
git commit -m "feat: create @skwotty/plugin-sdk with base class, events, and extension types"
```

---

### Task 13: Plugin Manager

**Branch:** `feature/plugin-manager`

**Goal:** Build the plugin manager that loads, unloads, and isolates plugins at runtime. Implements the `PluginAPI` interface, manages the event bus, and provides error isolation.

**Files:**
- Create: `packages/web/src/plugins/manager.ts` — PluginManager class
- Create: `packages/web/src/plugins/event-bus.ts` — typed event emitter with error isolation
- Create: `packages/web/src/plugins/storage.ts` — per-plugin localStorage-backed storage
- Create: `packages/web/src/plugins/api-impl.ts` — PluginAPI implementation wired to local services
- Create: `packages/web/src/plugins/index.ts` — barrel export

**Key implementation details:**

**Event bus with error isolation:**

```ts
class EventBus {
  private handlers = new Map<string, Array<{ pluginId: string; handler: Function }>>()

  async emit(event: string, data: any) {
    for (const { pluginId, handler } of this.handlers.get(event) ?? []) {
      try {
        await handler(data)
      } catch (err) {
        console.error(`Plugin ${pluginId} failed on ${event}:`, err)
        // Notify user via toast, do NOT rethrow
      }
    }
  }
}
```

**Plugin manager lifecycle:**

```ts
class PluginManager {
  private plugins = new Map<string, LoadedPlugin>()
  private eventBus = new EventBus()

  async loadPlugin(manifest: PluginManifest, moduleUrl: string) {
    // 1. Check minAppVersion compatibility
    // 2. Dynamic import the plugin module
    // 3. Instantiate with PluginAPI
    // 4. Call onLoad()
    // 5. Store in map
  }

  async unloadPlugin(pluginId: string) {
    // 1. Call onUnload()
    // 2. Remove all event handlers registered by this plugin
    // 3. Remove all views, commands, metrics registered by this plugin
    // 4. Remove from map
  }

  async enablePlugin(pluginId: string) { ... }
  async disablePlugin(pluginId: string) { ... }
  getRegisteredViews(): ViewRegistration[] { ... }
  getRegisteredCommands(): Command[] { ... }
}
```

**Data API with validation:**

The `PluginDataAPI` implementation wraps the core services with Zod validation on writes:

```ts
function createPluginDataAPI(services, userId): PluginDataAPI {
  return {
    workouts: {
      list: (filters) => services.workouts.list(userId, filters ?? {}),
      create: (input) => {
        const parsed = createWorkoutDto.safeParse(input)
        if (!parsed.success) throw new PluginValidationError(parsed.error)
        return services.workouts.create(userId, parsed.data)
      },
      // ...
    },
  }
}
```

**Step 1-5:** Implement each file listed above.

**Step 6: Commit**

```bash
git checkout -b feature/plugin-manager
git add packages/web/src/plugins/
git commit -m "feat: implement plugin manager with lifecycle, event bus, and error isolation"
```

---

### Task 14: Plugin Extension Points

**Branch:** `feature/plugin-extension-points`

**Goal:** Wire the plugin manager's registered views, commands, and metrics into the actual UI. Plugins can now add sidebar panels, dashboard widgets, custom set metrics, and command palette entries.

**Files:**
- Create: `packages/web/src/components/plugins/PluginView.tsx` — renders a plugin-registered view
- Create: `packages/web/src/components/plugins/CommandPalette.tsx` — command palette overlay (Ctrl+K)
- Modify: `packages/web/src/routes/_app.tsx` — render plugin views in sidebar
- Modify: `packages/web/src/routes/_app/settings.tsx` — render plugin settings tabs
- Modify: Set-related components — render plugin-registered metrics on sets

**The core pattern:** Each UI extension point queries the plugin manager for registrations and renders them.

```tsx
function Sidebar() {
  const pluginViews = pluginManager.getRegisteredViews()
  return (
    <nav>
      {/* Core navigation items */}
      {pluginViews.map(view => (
        <Link key={view.id} to={`/plugins/${view.id}`}>
          {view.name}
        </Link>
      ))}
    </nav>
  )
}
```

**Step 1-4:** Implement each extension point.

**Step 5: Create a sample plugin to test**

Create a simple "Hello World" plugin that registers a view and a command, to verify the extension points work end-to-end.

**Step 6: Commit**

```bash
git checkout -b feature/plugin-extension-points
git add packages/web/src/components/plugins/ packages/web/src/routes/
git commit -m "feat: wire plugin extension points into UI — views, commands, metrics, settings"
```

---

## Phase 5: Multi-Platform

### Task 15: Capacitor Mobile Project

**Branch:** `feature/capacitor-mobile`

**Goal:** Add Capacitor to the web project so it can run as a native iOS and Android app.

**Files:**
- Create: `packages/mobile/capacitor.config.ts`
- Create: `packages/mobile/package.json`
- Create: `packages/mobile/ios/` (generated by Capacitor)
- Create: `packages/mobile/android/` (generated by Capacitor)

**Steps:**

```bash
mkdir packages/mobile
cd packages/mobile
pnpm add @capacitor/core @capacitor/cli @capacitor/filesystem @capacitor/camera @capacitor/haptics @capacitor/share
npx cap init Skwotty com.skwotty.app --web-dir ../web/dist
```

Configure `capacitor.config.ts` to point at the Vite build output from `packages/web`.

Build the web app, then sync with Capacitor:

```bash
cd packages/web && pnpm build
cd packages/mobile && npx cap sync
npx cap open ios  # or android
```

**Commit:**

```bash
git checkout -b feature/capacitor-mobile
git add packages/mobile/
git commit -m "feat: add Capacitor project for iOS and Android builds"
```

---

### Task 16: Platform Adaptation Layer

**Branch:** `feature/platform-adaptation`

**Goal:** Create the platform detection and adaptation utilities. Navigation renders as bottom tabs on mobile, sidebar on desktop. Modals render as slide-up sheets on mobile.

**Files:**
- Create: `packages/web/src/platform/usePlatform.ts`
- Create: `packages/web/src/platform/useCamera.ts`
- Create: `packages/web/src/platform/useHaptics.ts`
- Create: `packages/web/src/platform/useNativeShare.ts`
- Modify: `packages/web/src/components/layout/nav.tsx` — conditional rendering based on platform
- Create: `packages/web/src/components/ui/sheet.tsx` — modal on desktop, slide-up sheet on mobile

**Implementation:**

```ts
// packages/web/src/platform/usePlatform.ts
import { Capacitor } from "@capacitor/core"

export type Platform = "web" | "ios" | "android" | "desktop"

export function usePlatform(): Platform {
  if (Capacitor.isNativePlatform()) {
    return Capacitor.getPlatform() as "ios" | "android"
  }
  // Could detect desktop via Tauri later
  return "web"
}

export function isMobile(): boolean {
  const p = usePlatform()
  return p === "ios" || p === "android"
}
```

**Commit:**

```bash
git checkout -b feature/platform-adaptation
git add packages/web/src/platform/ packages/web/src/components/
git commit -m "feat: add platform adaptation layer — mobile vs desktop UI rendering"
```

---

### Task 17: PWA Offline Support

**Branch:** `feature/pwa-offline`

**Goal:** Add a service worker for offline caching so the web version works without internet (progressive enhancement).

**Files:**
- Create: `packages/web/src/sw.ts` — service worker
- Modify: `packages/web/vite.config.ts` — add vite-plugin-pwa
- Create: `packages/web/public/manifest.json` — PWA manifest

**Steps:**

```bash
cd packages/web
pnpm add -D vite-plugin-pwa
```

Configure the PWA plugin in `vite.config.ts`. The service worker caches the app shell and static assets. Data is already local (SQLite), so offline data access works by default.

**Commit:**

```bash
git checkout -b feature/pwa-offline
git add packages/web/
git commit -m "feat: add PWA service worker for offline support"
```

---

## Phase 6: Media

### Task 18: Local Media Capture and Storage

**Branch:** `feature/local-media`

**Goal:** Add photo and video capture with on-device storage. Media files are stored in OPFS (web) or native filesystem (mobile). Thumbnails generated on-device.

**Files:**
- Create: `packages/web/src/lib/media/capture.ts` — camera/file input abstraction
- Create: `packages/web/src/lib/media/storage.ts` — local file storage (OPFS for web, Capacitor Filesystem for mobile)
- Create: `packages/web/src/lib/media/thumbnails.ts` — canvas-based thumbnail generation
- Create: `packages/web/src/components/media/MediaCapture.tsx` — camera/upload UI component
- Create: `packages/web/src/components/media/MediaGallery.tsx` — grid view of captured media
- Create: `packages/web/src/components/media/MediaViewer.tsx` — full-screen media viewer
- Modify: `packages/core/src/db/schema.sql` — add `media` table (id, type, filename, thumbnail_path, entity_type, entity_id, created_at)

**Key implementation:**

```ts
// packages/web/src/lib/media/storage.ts
import { Capacitor } from "@capacitor/core"
import { Filesystem, Directory } from "@capacitor/filesystem"

export async function saveMedia(file: Blob, filename: string): Promise<string> {
  if (Capacitor.isNativePlatform()) {
    // Write to app documents directory via Capacitor Filesystem
    const base64 = await blobToBase64(file)
    await Filesystem.writeFile({
      path: `media/${filename}`,
      data: base64,
      directory: Directory.Documents,
    })
    return `media/${filename}`
  } else {
    // Write to OPFS via File System Access API
    const root = await navigator.storage.getDirectory()
    const mediaDir = await root.getDirectoryHandle("media", { create: true })
    const fileHandle = await mediaDir.getFileHandle(filename, { create: true })
    const writable = await fileHandle.createWritable()
    await writable.write(file)
    await writable.close()
    return `media/${filename}`
  }
}
```

**Commit:**

```bash
git checkout -b feature/local-media
git add packages/web/src/lib/media/ packages/web/src/components/media/ packages/core/src/db/
git commit -m "feat: add local photo/video capture and on-device storage"
```

---

## Phase 7: Sync Infrastructure

### Task 19: Sync Server

**Branch:** `feature/sync-server`

**Goal:** Create the thin Cloudflare Workers server with Hono. Handles auth (Lucia), user accounts, and exposes endpoints for sync and media upload.

**Files:**
- Create: `packages/sync-server/package.json`
- Create: `packages/sync-server/wrangler.toml` — Cloudflare Workers config
- Create: `packages/sync-server/src/index.ts` — Hono app entry
- Create: `packages/sync-server/src/routes/auth.ts` — sign up, login, logout
- Create: `packages/sync-server/src/routes/sync.ts` — changeset upload/download
- Create: `packages/sync-server/src/routes/media.ts` — media upload to R2
- Create: `packages/sync-server/src/db/schema.sql` — D1 schema (users, sessions, sync_changesets)
- Create: `packages/sync-server/src/auth/lucia.ts` — Lucia auth setup with D1 adapter

**Hono app structure:**

```ts
// packages/sync-server/src/index.ts
import { Hono } from "hono"
import { authRoutes } from "./routes/auth"
import { syncRoutes } from "./routes/sync"
import { mediaRoutes } from "./routes/media"

type Bindings = {
  DB: D1Database
  MEDIA_BUCKET: R2Bucket
}

const app = new Hono<{ Bindings: Bindings }>()

app.route("/auth", authRoutes)
app.route("/sync", syncRoutes)
app.route("/media", mediaRoutes)

export default app
```

**D1 schema:**

```sql
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  hashed_password TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE sync_changesets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL,
  data BLOB NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

**Steps:**

```bash
mkdir -p packages/sync-server/src
cd packages/sync-server
pnpm add hono lucia @lucia-auth/adapter-sqlite
pnpm add -D wrangler @cloudflare/workers-types
```

Create `wrangler.toml`:

```toml
name = "skwotty-sync"
main = "src/index.ts"
compatibility_date = "2025-01-01"

[[d1_databases]]
binding = "DB"
database_name = "skwotty-sync"
database_id = "<create via wrangler d1 create>"

[[r2_buckets]]
binding = "MEDIA_BUCKET"
bucket_name = "skwotty-media"
```

**Commit:**

```bash
git checkout -b feature/sync-server
git add packages/sync-server/
git commit -m "feat: create Cloudflare Workers sync server with Hono, Lucia auth, D1, and R2"
```

---

### Task 20: Sync Engine

**Branch:** `feature/sync-engine`

**Goal:** Implement the sync protocol between the client's local SQLite and the sync server. Start with PowerSync self-hosted, or a custom changeset-based sync.

**Files:**
- Create: `packages/web/src/lib/sync/sync-client.ts` — sync client that pushes/pulls changesets
- Create: `packages/web/src/lib/sync/conflict-resolution.ts` — last-write-wins or CRDT merge
- Create: `packages/web/src/components/sync/SyncStatus.tsx` — sync indicator in header
- Create: `packages/web/src/routes/_app/account.tsx` — account creation / login for sync
- Modify: `packages/sync-server/src/routes/sync.ts` — changeset storage and relay

**Key concept:** Sync is opt-in. The app works without it. When a user creates an account and enables sync:

1. Client tracks local changes in a `_sync_log` table (INSERT/UPDATE/DELETE operations with timestamps)
2. On sync trigger (manual or periodic), client pushes unsynced changesets to server
3. Server stores changesets keyed by user + device
4. Client pulls changesets from other devices
5. Conflict resolution: last-write-wins by timestamp (simple, good enough for single-user multi-device)

**Commit:**

```bash
git checkout -b feature/sync-engine
git add packages/web/src/lib/sync/ packages/web/src/components/sync/ packages/sync-server/
git commit -m "feat: implement changeset-based sync between local SQLite and sync server"
```

---

### Task 21: Media Sync

**Branch:** `feature/media-sync`

**Goal:** Allow users with sync accounts to optionally sync media files to R2 for cross-device access.

**Files:**
- Modify: `packages/web/src/lib/sync/sync-client.ts` — add media sync queue
- Modify: `packages/sync-server/src/routes/media.ts` — presigned upload/download URLs
- Create: `packages/web/src/components/sync/MediaSyncSettings.tsx` — toggle media sync on/off

**Implementation:** Media sync is separate from data sync. Large files upload in the background with progress indicators. Downloads are on-demand (thumbnails sync immediately, full files download when viewed).

**Commit:**

```bash
git checkout -b feature/media-sync
git add packages/web/ packages/sync-server/
git commit -m "feat: add optional media sync to R2 for cross-device photo/video access"
```

---

## Phase 8: User Migration

### Task 22: Migration Export Endpoint

**Branch:** `feature/migration-export`

**Goal:** Add a migration export endpoint to the OLD Next.js server (or a standalone script) that dumps a user's complete data as JSON.

**Important:** This task works on the original codebase (or a migration utility), NOT the new Vite app.

**Files:**
- Create: `packages/migration/export-user.ts` — script that connects to the existing Postgres DB and exports all data for a given user

**The export format:**

```json
{
  "version": 1,
  "exportedAt": "2026-03-01T00:00:00Z",
  "user": {
    "email": "user@example.com",
    "settings": { ... }
  },
  "exercises": [ ... ],
  "workouts": [
    {
      "id": "...",
      "exercises": [
        {
          "id": "...",
          "sets": [ ... ]
        }
      ]
    }
  ],
  "templates": [ ... ],
  "programs": [ ... ],
  "personalRecords": [ ... ],
  "coaching": {
    "relationships": [ ... ],
    "invites": [ ... ]
  }
}
```

**Commit:**

```bash
git checkout -b feature/migration-export
git add packages/migration/
git commit -m "feat: add migration export script for existing user data"
```

---

### Task 23: Migration Import Flow

**Branch:** `feature/migration-import`

**Goal:** Build the in-app migration flow that lets existing users sign in with their old credentials, download their data, and import it into the local database.

**Files:**
- Create: `packages/web/src/routes/migrate.tsx` — migration page
- Create: `packages/web/src/lib/migration/importer.ts` — parses export JSON and inserts into local SQLite
- Create: `packages/web/src/components/migration/MigrationWizard.tsx` — step-by-step UI

**Flow:**
1. User navigates to `/migrate`
2. Enters old email/password
3. App authenticates against old server, downloads export JSON
4. Shows summary: "Found 47 workouts, 12 custom exercises..."
5. User confirms → data imported into local SQLite in a single transaction
6. Account auto-registered on new sync server with sync enabled
7. Redirect to dashboard

**Commit:**

```bash
git checkout -b feature/migration-import
git add packages/web/src/routes/migrate.tsx packages/web/src/lib/migration/ packages/web/src/components/migration/
git commit -m "feat: add migration import flow for existing users"
```

---

## Phase 9: Plugin Ecosystem

### Task 24: Plugin Registry

**Branch:** `feature/plugin-registry`

**Goal:** Add a plugin registry endpoint to the sync server. Plugins are listed with metadata, versions, and download URLs. No account needed to browse or install.

**Files:**
- Create: `packages/sync-server/src/routes/registry.ts` — GET /registry/plugins, GET /registry/plugins/:id
- Create: `packages/sync-server/src/db/registry-schema.sql` — plugins table (id, name, author, version, description, download_url, min_app_version, downloads, created_at)

**Account required only for publishing.** Installing is anonymous.

**Commit:**

```bash
git checkout -b feature/plugin-registry
git add packages/sync-server/
git commit -m "feat: add plugin registry API to sync server"
```

---

### Task 25: In-App Plugin Browser

**Branch:** `feature/plugin-browser`

**Goal:** Build an in-app plugin discovery and installation UI. Users can browse, install, enable/disable, and uninstall plugins.

**Files:**
- Create: `packages/web/src/routes/_app/plugins.tsx` — plugin browser page
- Create: `packages/web/src/routes/_app/plugins.$id.tsx` — plugin detail page
- Create: `packages/web/src/components/plugins/PluginBrowser.tsx` — search/filter/install UI
- Create: `packages/web/src/components/plugins/PluginCard.tsx` — plugin list item
- Create: `packages/web/src/components/plugins/PluginSettings.tsx` — manage installed plugins

**Commit:**

```bash
git checkout -b feature/plugin-browser
git add packages/web/src/routes/_app/plugins* packages/web/src/components/plugins/
git commit -m "feat: add in-app plugin browser for discovery and installation"
```

---

### Task 26: Official Plugins

**Branch:** `feature/official-plugins`

**Goal:** Build the first-party plugins that ship pre-installed.

**Files:**
- Create: `packages/official-plugins/import-export/` — CSV/JSON export of all data, import from other fitness apps
- Create: `packages/official-plugins/backup/` — automated local backups of the SQLite database
- Create: `packages/official-plugins/apple-health/` — HealthKit integration via Capacitor (iOS only)
- Create: `packages/official-plugins/google-fit/` — Google Fit integration (Android only)

**Start with import-export and backup** — they work on all platforms and provide immediate value. Apple Health and Google Fit require native testing on actual devices.

**Import/Export plugin example:**

```ts
import { SkwottyPlugin } from "@skwotty/plugin-sdk"

export default class ImportExportPlugin extends SkwottyPlugin {
  async onLoad() {
    this.app.addCommand({
      id: "export-csv",
      name: "Export all data as CSV",
      callback: () => this.exportCsv(),
    })

    this.app.addCommand({
      id: "export-json",
      name: "Export all data as JSON",
      callback: () => this.exportJson(),
    })

    this.app.addCommand({
      id: "import-data",
      name: "Import data from file",
      callback: () => this.importData(),
    })

    this.app.addSettingsTab({
      id: "import-export-settings",
      name: "Import / Export",
      component: () => ImportExportSettings,
    })
  }

  async onUnload() {}

  private async exportCsv() {
    const workouts = await this.app.data.workouts.list()
    // Convert to CSV, trigger file download
  }

  private async exportJson() {
    const workouts = await this.app.data.workouts.list()
    const exercises = await this.app.data.exercises.list()
    // Bundle as JSON, trigger file download
  }

  private async importData() {
    // Show file picker, parse CSV/JSON, validate, insert into database
  }
}
```

**Commit:**

```bash
git checkout -b feature/official-plugins
git add packages/official-plugins/
git commit -m "feat: add official plugins — import/export, backup, Apple Health, Google Fit"
```

---

## Branch Dependency Graph

```
Phase 1 (Foundation)
  1. feature/monorepo-setup
  └─ 2. feature/extract-core
     └─ 3. feature/test-infrastructure

Phase 2 (Framework Migration) — depends on Phase 1
  4. feature/vite-scaffold
  └─ 5. feature/migrate-routes
     └─ 6. feature/migrate-components
        └─ 7. feature/remove-nextjs

Phase 3 (Local-First) — depends on Phase 2
  8. feature/local-sqlite
  └─ 9. feature/remove-auth-requirement
     └─ 10. feature/direct-service-calls
        └─ 11. feature/remove-api-layer

Phase 4 (Plugin System) — depends on Phase 3
  12. feature/plugin-sdk
  └─ 13. feature/plugin-manager
     └─ 14. feature/plugin-extension-points

Phase 5 (Multi-Platform) — depends on Phase 3
  15. feature/capacitor-mobile ─┐
  16. feature/platform-adaptation ┘
  17. feature/pwa-offline (independent, can run parallel)

Phase 6 (Media) — depends on Phase 5
  18. feature/local-media

Phase 7 (Sync Infrastructure) — depends on Phase 3
  19. feature/sync-server
  └─ 20. feature/sync-engine
     └─ 21. feature/media-sync (depends on Phase 6 too)

Phase 8 (User Migration) — depends on Phase 7
  22. feature/migration-export
  23. feature/migration-import (depends on 22)

Phase 9 (Plugin Ecosystem) — depends on Phase 4 + Phase 7
  24. feature/plugin-registry
  └─ 25. feature/plugin-browser
     └─ 26. feature/official-plugins
```

**Parallelization opportunities:**
- Phase 4 (Plugins) and Phase 5 (Mobile) can run in parallel — both depend on Phase 3 but not on each other
- Phase 7 (Sync) can start as soon as Phase 3 is done, in parallel with Phase 4 and 5
- Task 17 (PWA) is independent and can run anytime after Phase 2
- Task 22 (Migration Export) is independent — works on the old codebase

---

## Git Workflow

Each feature branch is created from the branch it depends on:

```bash
# Phase 1
git checkout master && git checkout -b feature/monorepo-setup
# ... complete, merge to master
git checkout master && git checkout -b feature/extract-core
# ... complete, merge to master
git checkout master && git checkout -b feature/test-infrastructure

# Phase 2
git checkout master && git checkout -b feature/vite-scaffold
# ... and so on
```

Each branch is merged to `master` via PR before the next dependent branch starts. Independent branches (like PWA and migration-export) can be developed in parallel.
