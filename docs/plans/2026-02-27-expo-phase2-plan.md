# Expo Mobile App Phase 2: Core Screens

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build the core screens (Dashboard, Exercises, Templates) with full query infrastructure and optimistic updates.

**Architecture:** Reuse core services from Phase 1 via TanStack Query hooks. Port the web's queryKeys factory and optimistic() helper. Each screen is a native React Native implementation of the web equivalent.

---

## Task 14: Query Key System + Optimistic Updates + Hooks

Foundation for all screens. Port the web's query infrastructure.

**Files to create:**
- `packages/mobile/lib/query-keys.ts`
- `packages/mobile/lib/optimistic.ts`
- `packages/mobile/hooks/use-exercises.ts`
- `packages/mobile/hooks/use-workouts.ts`
- `packages/mobile/hooks/use-templates.ts`
- `packages/mobile/hooks/use-analytics.ts`
- `packages/mobile/hooks/use-user.ts`

### query-keys.ts

Port from `packages/web/src/lib/api/keys.ts`. Same structure:

```typescript
export const queryKeys = {
  workouts: {
    all: ["workouts"] as const,
    detail: (id: string) => ["workout", id] as const,
    previousExercise: (exerciseId: string) => ["workouts", "previous", exerciseId] as const,
  },
  exercises: {
    all: ["exercises"] as const,
    filtered: (filters: { search?: string; category?: string; muscle?: string }) =>
      ["exercises", filters.search ?? "", filters.category ?? "", filters.muscle ?? ""] as const,
  },
  templates: {
    all: ["workouts", "template"] as const,
    detail: (id: string) => ["workout", id] as const,
  },
  programs: {
    all: ["programs"] as const,
    detail: (id: string) => ["programs", id] as const,
  },
  coaching: {
    clients: ["coaching", "clients"] as const,
    invites: ["coaching", "invites"] as const,
  },
  analytics: {
    all: ["analytics"] as const,
  },
  user: {
    settings: ["user-settings"] as const,
  },
}
```

### optimistic.ts

Port from `packages/web/src/lib/api/hooks/optimistic.ts`:

```typescript
import { QueryClient, QueryKey } from "@tanstack/react-query"

export function optimistic<TData, TVariables>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  updater: (old: TData, variables: TVariables) => TData,
  options?: { invalidate?: QueryKey[] }
) {
  return {
    onMutate: async (variables: TVariables) => {
      await queryClient.cancelQueries({ queryKey })
      const previous = queryClient.getQueryData<TData>(queryKey)
      queryClient.setQueryData<TData>(queryKey, (old) =>
        !old ? old : updater(old, variables)
      )
      return { previous }
    },
    onError: (_err: unknown, _vars: TVariables, context: { previous?: TData } | undefined) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous)
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey })
      if (options?.invalidate) {
        for (const key of options.invalidate) {
          queryClient.invalidateQueries({ queryKey: key })
        }
      }
    },
  }
}
```

### Hooks

Each hook follows the same pattern:
1. Get queryClient and userId
2. Call core services via getServices()
3. Return query data + mutations with optimistic updates

**use-exercises.ts** - list with filters, create, remove
**use-workouts.ts** - list (non-template), create, plan
**use-templates.ts** - list (status=template), create, update, remove, startWorkout
**use-analytics.ts** - get analytics data
**use-user.ts** - get/update settings

The hooks need a `useUserId()` hook or context to get the current device user ID. Create a simple React context for this.

**Additional file:** `packages/mobile/lib/user-context.tsx`

```typescript
import { createContext, useContext } from "react"

const UserIdContext = createContext<string>("")

export const UserIdProvider = UserIdContext.Provider
export function useUserId() {
  const id = useContext(UserIdContext)
  if (!id) throw new Error("UserIdProvider not found")
  return id
}
```

Update `app/_layout.tsx` to store userId in context after init.

---

## Task 11: Exercise Library Screen

**Files to create/modify:**
- `packages/mobile/app/(tabs)/exercises.tsx` (replace placeholder)
- `packages/mobile/components/exercises/exercise-list-item.tsx`
- `packages/mobile/components/exercises/exercise-filters.tsx`
- `packages/mobile/components/exercises/create-exercise-modal.tsx`

### Screen Layout:
- Search input at top (TextInput with search icon)
- Filter button → toggles filter row (category pills, muscle group pills)
- FlatList of exercises
  - Each item: exercise name, equipment badge, primary muscles, custom badge
  - Swipe-to-delete for custom exercises
- FAB (floating action button) → opens create exercise modal

### Create Exercise Modal:
- Full-screen modal (react-native Modal or Expo Router modal)
- Fields: name, category picker, equipment picker, primary muscles multi-select, secondary muscles multi-select, instructions, bodyweight toggle
- Save button calls `exercises.create` mutation

### Data Flow:
- useExercises(filters) → queryKeys.exercises.filtered(filters)
- Create mutation → optimistic add to list, invalidate on settle
- Remove mutation → optimistic remove from list

---

## Task 12: Template List Screen

**Files to create/modify:**
- `packages/mobile/app/(tabs)/templates.tsx` (replace placeholder)
- `packages/mobile/components/templates/template-card.tsx`

### Screen Layout:
- FlatList of template cards
- Each card shows:
  - Template name
  - Exercise count + set summary
  - Last used date (if any)
  - "Start Workout" button (creates in_progress workout from template)
  - Edit and Delete actions (swipe or long-press menu)
- FAB → navigate to template create screen (Phase 3, just show placeholder)

### Data Flow:
- useTemplates() → queryKeys.templates.all
- startWorkout mutation → creates workout with sourceWorkoutId, navigates to live screen (placeholder for Phase 3)
- remove mutation → optimistic remove, confirmation dialog

---

## Task 13: Dashboard Enhancements

**Files to modify:**
- `packages/mobile/app/(tabs)/index.tsx` (enhance existing dashboard)

### Screen Layout:
- **Stat row** (horizontal scroll or 2x2 grid):
  - This Week (workout count)
  - Total Workouts
  - PRs achieved
  - Avg Duration
- **Quick Actions:**
  - "Start Workout" button (blank workout)
  - "From Template" button (navigate to templates)
- **Recent Workouts** (FlatList, last 5 completed):
  - Workout name + date
  - Exercise pills
  - Duration + volume summary
  - Tap → navigate to workout detail (placeholder)

### Data Flow:
- useWorkouts() for recent completed workouts
- useAnalytics() for stats (PRs, volume)
- Computed stats from workout list (this week count, total, avg duration)

---

## Commit Strategy

One commit per task:
1. `feat(mobile): add query infrastructure (keys, optimistic, hooks, user context)`
2. `feat(mobile): add exercise library screen with search, filters, and create`
3. `feat(mobile): add template list screen with start workout action`
4. `feat(mobile): enhance dashboard with stats, quick actions, and recent workouts`
