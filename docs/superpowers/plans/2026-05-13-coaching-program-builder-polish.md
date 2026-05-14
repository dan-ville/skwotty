# Coaching — Program Builder Polish (Week View + Drawer) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the existing week-grouped list view with a real Week-view calendar (horizontal row of 7 day cards) and a slide-in workout-builder drawer with Build / Notes / History tabs. Notes autosave to `program_workouts.notes`; History shows the client's prior completions with deviation summaries. Block, Month, and drag-to-copy are explicitly deferred.

**Architecture:** New component tree under `packages/web/src/components/coaching/program-calendar/` (week view + day cards) and `packages/web/src/components/coaching/workout-builder-drawer/` (slide-in panel + 3 tabs). All new code lives behind the existing `ProgramTab` — only `ProgramTab` itself is rewired. The list-view components (`ProgramWorkoutsView`, `ProgramWorkoutRow`, `AddProgramWorkoutModal`) are deleted. Drawer state lives in `ProgramCalendar` (the orchestrator); each tab is a pure presentation component.

**Tech Stack:** React 19 + TanStack Router + TanStack Query + Tailwind. No new dependencies — the drawer is a hand-rolled fixed-positioned panel (matches existing patterns in the codebase). Tests via Vitest + Testing Library for pure helpers.

**Companion spec:** `docs/superpowers/specs/2026-05-11-coaching-ui-design.md` (lines 173–220 cover the Program tab calendar + drawer; this plan implements the Week-view subset only).

**Build behavior preserved:** The drawer's Build tab shows exercises read-only with a link to `/templates/$id/edit` (same destination as today's `ProgramWorkoutRow`). Inline editing inside the drawer is a separate Plan 6 follow-up.

---

## File Structure

### Create
- `packages/web/src/lib/coaching/workout-type-color.ts` — pure helper: type → tailwind classes
- `packages/web/src/lib/coaching/__tests__/workout-type-color.test.ts`
- `packages/web/src/lib/coaching/week-date-range.ts` — pure helper: (startDate, weekNumber) → 7 Date|null entries
- `packages/web/src/lib/coaching/__tests__/week-date-range.test.ts`
- `packages/web/src/lib/coaching/current-week-number.ts` — pure helper: (startDate, totalWeeks, today) → 1..totalWeeks
- `packages/web/src/lib/coaching/__tests__/current-week-number.test.ts`
- `packages/web/src/components/coaching/shared/workout-type-badge.tsx` — reusable badge
- `packages/web/src/lib/api/hooks/use-program-workout-history.ts` — TanStack hook
- `packages/web/src/components/coaching/program-calendar/day-card.tsx`
- `packages/web/src/components/coaching/program-calendar/week-view.tsx`
- `packages/web/src/components/coaching/program-calendar/index.tsx` — orchestrator
- `packages/web/src/components/coaching/workout-builder-drawer/index.tsx` — shell + tabs router
- `packages/web/src/components/coaching/workout-builder-drawer/build-tab.tsx`
- `packages/web/src/components/coaching/workout-builder-drawer/notes-tab.tsx`
- `packages/web/src/components/coaching/workout-builder-drawer/history-tab.tsx`

### Modify
- `packages/web/src/lib/api/types.ts` — add `ProgramWorkoutHistoryItem`, `ProgramWorkoutHistoryResponse`
- `packages/web/src/lib/services.ts` — add `programs.getProgramWorkoutHistory(id)`
- `packages/web/src/lib/api/keys.ts` — add `programWorkoutHistory(id)` query key
- `packages/web/src/lib/api/hooks/index.ts` — export new hook
- `packages/web/src/lib/api/index.ts` — re-export new hook
- `packages/web/src/components/coaching/tabs/program-tab.tsx` — render `ProgramCalendar` instead of `ProgramWorkoutsView`
- `CHANGELOG.md`

### Delete
- `packages/web/src/components/coaching/program-workouts/program-workouts-view.tsx`
- `packages/web/src/components/coaching/program-workouts/program-workout-row.tsx`
- `packages/web/src/components/coaching/program-workouts/add-program-workout-modal.tsx`
- (Resulting empty directory `packages/web/src/components/coaching/program-workouts/` is removed)

### Conventions to follow (existing patterns from Plans 2–5)
- Pure helpers live in `packages/web/src/lib/coaching/`, tests in `__tests__/` alongside.
- Components import from `@/lib/api`, `@/lib/coaching/...`, `@/components/ui/...`.
- TanStack Query keys live in `queryKeys.coaching.*`.
- Mutations use `useToast()` for success/error feedback.
- Dark theme: `bg-zinc-900/950`, borders `border-zinc-800`, text `text-zinc-100/300`, accents `text-primary`.

---

## Task 1: Pure helper — `workoutTypeColor`

**Files:**
- Create: `packages/web/src/lib/coaching/workout-type-color.ts`
- Test: `packages/web/src/lib/coaching/__tests__/workout-type-color.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
// packages/web/src/lib/coaching/__tests__/workout-type-color.test.ts
import { describe, it, expect } from "vitest"
import { workoutTypeColor } from "../workout-type-color"

describe("workoutTypeColor", () => {
  it("returns blue classes for strength", () => {
    const c = workoutTypeColor("strength")
    expect(c.bar).toContain("blue")
    expect(c.badge).toContain("blue")
  })

  it("returns emerald classes for cardio", () => {
    const c = workoutTypeColor("cardio")
    expect(c.bar).toContain("emerald")
    expect(c.badge).toContain("emerald")
  })

  it("returns purple classes for mobility", () => {
    const c = workoutTypeColor("mobility")
    expect(c.bar).toContain("purple")
  })

  it("returns orange classes for conditioning", () => {
    const c = workoutTypeColor("conditioning")
    expect(c.bar).toContain("orange")
  })

  it("returns zinc classes for other", () => {
    const c = workoutTypeColor("other")
    expect(c.bar).toContain("zinc")
  })

  it("falls back to other for unknown types", () => {
    const c = workoutTypeColor("nonsense")
    expect(c).toEqual(workoutTypeColor("other"))
  })

  it("returns a label for each type", () => {
    expect(workoutTypeColor("strength").label).toBe("Strength")
    expect(workoutTypeColor("cardio").label).toBe("Cardio")
    expect(workoutTypeColor("mobility").label).toBe("Mobility")
    expect(workoutTypeColor("conditioning").label).toBe("Conditioning")
    expect(workoutTypeColor("other").label).toBe("Other")
  })
})
```

- [ ] **Step 2: Run tests, expect them to fail**

```bash
cd packages/web && pnpm exec vitest run src/lib/coaching/__tests__/workout-type-color.test.ts
```

Expected: FAIL — module not found.

- [ ] **Step 3: Implement the helper**

```typescript
// packages/web/src/lib/coaching/workout-type-color.ts
export type WorkoutTypeColor = {
  bar: string    // left-bar accent (used by day-card)
  badge: string  // pill/badge styling
  label: string  // display label
}

const COLORS: Record<string, WorkoutTypeColor> = {
  strength: {
    bar: "bg-blue-500",
    badge: "border-blue-500/40 bg-blue-500/10 text-blue-300",
    label: "Strength",
  },
  cardio: {
    bar: "bg-emerald-500",
    badge: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    label: "Cardio",
  },
  mobility: {
    bar: "bg-purple-500",
    badge: "border-purple-500/40 bg-purple-500/10 text-purple-300",
    label: "Mobility",
  },
  conditioning: {
    bar: "bg-orange-500",
    badge: "border-orange-500/40 bg-orange-500/10 text-orange-300",
    label: "Conditioning",
  },
  other: {
    bar: "bg-zinc-500",
    badge: "border-zinc-500/40 bg-zinc-500/10 text-zinc-300",
    label: "Other",
  },
}

export function workoutTypeColor(type: string): WorkoutTypeColor {
  return COLORS[type] ?? COLORS.other
}
```

- [ ] **Step 4: Run tests, expect them to pass**

```bash
cd packages/web && pnpm exec vitest run src/lib/coaching/__tests__/workout-type-color.test.ts
```

Expected: 7 tests pass.

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/lib/coaching/workout-type-color.ts packages/web/src/lib/coaching/__tests__/workout-type-color.test.ts
git commit -m "feat(web): add workoutTypeColor helper"
```

---

## Task 2: Pure helper — `weekDateRange`

Given the program's `startDate` (or null) and a 1-indexed `weekNumber`, return 7 `Date | null` entries — index 0 = Sunday, index 6 = Saturday. If `startDate` is null, all 7 are null. Anchored to the Sunday on or before `startDate`.

**Files:**
- Create: `packages/web/src/lib/coaching/week-date-range.ts`
- Test: `packages/web/src/lib/coaching/__tests__/week-date-range.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
// packages/web/src/lib/coaching/__tests__/week-date-range.test.ts
import { describe, it, expect } from "vitest"
import { weekDateRange } from "../week-date-range"

describe("weekDateRange", () => {
  it("returns 7 nulls when startDate is null", () => {
    const result = weekDateRange(null, 1)
    expect(result).toHaveLength(7)
    expect(result.every((d) => d === null)).toBe(true)
  })

  it("returns 7 dates Sun..Sat anchored to the Sunday on or before startDate", () => {
    // 2026-05-13 is a Wednesday — anchor Sunday is 2026-05-10
    const result = weekDateRange("2026-05-13", 1)
    expect(result).toHaveLength(7)
    expect(result[0]?.toISOString().slice(0, 10)).toBe("2026-05-10")
    expect(result[3]?.toISOString().slice(0, 10)).toBe("2026-05-13")
    expect(result[6]?.toISOString().slice(0, 10)).toBe("2026-05-16")
  })

  it("week 2 is +7 days from week 1", () => {
    const result = weekDateRange("2026-05-13", 2)
    expect(result[0]?.toISOString().slice(0, 10)).toBe("2026-05-17")
    expect(result[6]?.toISOString().slice(0, 10)).toBe("2026-05-23")
  })

  it("handles startDate that is itself a Sunday", () => {
    const result = weekDateRange("2026-05-10", 1)
    expect(result[0]?.toISOString().slice(0, 10)).toBe("2026-05-10")
  })

  it("week 3 anchors correctly across a month boundary", () => {
    const result = weekDateRange("2026-05-10", 4)
    expect(result[0]?.toISOString().slice(0, 10)).toBe("2026-05-31")
  })
})
```

- [ ] **Step 2: Run tests, expect failure**

```bash
cd packages/web && pnpm exec vitest run src/lib/coaching/__tests__/week-date-range.test.ts
```

- [ ] **Step 3: Implement**

```typescript
// packages/web/src/lib/coaching/week-date-range.ts
export function weekDateRange(
  startDate: string | null,
  weekNumber: number,
): (Date | null)[] {
  if (!startDate) return Array.from({ length: 7 }, () => null)

  const parsed = new Date(`${startDate}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return Array.from({ length: 7 }, () => null)

  // Anchor to the Sunday on or before startDate (UTC)
  const dayOfWeek = parsed.getUTCDay() // 0 = Sun
  const sundayOfWeek1 = new Date(parsed)
  sundayOfWeek1.setUTCDate(parsed.getUTCDate() - dayOfWeek)

  const weekStart = new Date(sundayOfWeek1)
  weekStart.setUTCDate(sundayOfWeek1.getUTCDate() + (weekNumber - 1) * 7)

  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart)
    d.setUTCDate(weekStart.getUTCDate() + i)
    return d
  })
}
```

- [ ] **Step 4: Run tests, expect pass**

```bash
cd packages/web && pnpm exec vitest run src/lib/coaching/__tests__/week-date-range.test.ts
```

Expected: 5 tests pass.

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/lib/coaching/week-date-range.ts packages/web/src/lib/coaching/__tests__/week-date-range.test.ts
git commit -m "feat(web): add weekDateRange helper for program calendar"
```

---

## Task 3: Pure helper — `currentWeekNumber`

Given the program's `startDate`, the total `weeks`, and a reference `today`, return the 1-indexed week the calendar should open to.

**Files:**
- Create: `packages/web/src/lib/coaching/current-week-number.ts`
- Test: `packages/web/src/lib/coaching/__tests__/current-week-number.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
// packages/web/src/lib/coaching/__tests__/current-week-number.test.ts
import { describe, it, expect } from "vitest"
import { currentWeekNumber } from "../current-week-number"

describe("currentWeekNumber", () => {
  it("returns 1 when startDate is null", () => {
    expect(currentWeekNumber(null, 4, new Date("2026-05-13"))).toBe(1)
  })

  it("returns 1 when today is the startDate week", () => {
    expect(currentWeekNumber("2026-05-10", 4, new Date("2026-05-13T12:00:00Z"))).toBe(1)
  })

  it("returns the right week mid-program", () => {
    expect(currentWeekNumber("2026-05-10", 8, new Date("2026-06-01T12:00:00Z"))).toBe(4)
  })

  it("clamps to 1 if today is before startDate", () => {
    expect(currentWeekNumber("2026-05-10", 4, new Date("2026-04-01T12:00:00Z"))).toBe(1)
  })

  it("clamps to totalWeeks if today is past the program end", () => {
    expect(currentWeekNumber("2026-05-10", 4, new Date("2026-08-01T12:00:00Z"))).toBe(4)
  })

  it("returns 1 if totalWeeks is 0", () => {
    expect(currentWeekNumber("2026-05-10", 0, new Date("2026-05-13"))).toBe(1)
  })
})
```

- [ ] **Step 2: Run tests, expect failure**

```bash
cd packages/web && pnpm exec vitest run src/lib/coaching/__tests__/current-week-number.test.ts
```

- [ ] **Step 3: Implement**

```typescript
// packages/web/src/lib/coaching/current-week-number.ts
export function currentWeekNumber(
  startDate: string | null,
  totalWeeks: number,
  today: Date = new Date(),
): number {
  if (!startDate) return 1
  if (totalWeeks < 1) return 1

  const parsed = new Date(`${startDate}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return 1

  const sundayOfWeek1 = new Date(parsed)
  sundayOfWeek1.setUTCDate(parsed.getUTCDate() - parsed.getUTCDay())

  const msPerWeek = 7 * 24 * 60 * 60 * 1000
  const diffMs = today.getTime() - sundayOfWeek1.getTime()
  const week = Math.floor(diffMs / msPerWeek) + 1
  if (week < 1) return 1
  if (week > totalWeeks) return totalWeeks
  return week
}
```

- [ ] **Step 4: Run tests, expect pass**

```bash
cd packages/web && pnpm exec vitest run src/lib/coaching/__tests__/current-week-number.test.ts
```

Expected: 6 tests pass.

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/lib/coaching/current-week-number.ts packages/web/src/lib/coaching/__tests__/current-week-number.test.ts
git commit -m "feat(web): add currentWeekNumber helper for program calendar"
```

---

## Task 4: Shared `WorkoutTypeBadge` component

A small pill-style badge that uses `workoutTypeColor`. Reusable across day cards, drawer header, and (later) client-side TodayHero.

**Files:**
- Create: `packages/web/src/components/coaching/shared/workout-type-badge.tsx`

- [ ] **Step 1: Implement**

```tsx
// packages/web/src/components/coaching/shared/workout-type-badge.tsx
import { workoutTypeColor } from "@/lib/coaching/workout-type-color"

export function WorkoutTypeBadge({ type, className = "" }: { type: string; className?: string }) {
  const c = workoutTypeColor(type)
  return (
    <span
      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide ${c.badge} ${className}`}
    >
      {c.label}
    </span>
  )
}
```

- [ ] **Step 2: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/components/coaching/shared/workout-type-badge.tsx
git commit -m "feat(web): add WorkoutTypeBadge shared component"
```

---

## Task 5: Program-workout history — types

The drawer's History tab calls `GET /v1/coaching/program-workouts/:id/history`. Define the response shape so the hook is typed.

**Files:**
- Modify: `packages/web/src/lib/api/types.ts`

- [ ] **Step 1: Append the new types**

Find the existing `DeviationSummary` type (already used by `formatDeviationSummary` and `ClientHistoryResponse`). Append after the existing `ClientHistoryResponse`:

```typescript
export type ProgramWorkoutHistoryItem = {
  workoutId: string
  completedAt: string | null
  status: string
  deviation: DeviationSummary
}

export type ProgramWorkoutHistoryResponse = { history: ProgramWorkoutHistoryItem[] }
```

- [ ] **Step 2: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/lib/api/types.ts
git commit -m "feat(web): add ProgramWorkoutHistory types"
```

---

## Task 6: Program-workout history — service + query key + hook

**Files:**
- Modify: `packages/web/src/lib/services.ts`
- Modify: `packages/web/src/lib/api/keys.ts`
- Create: `packages/web/src/lib/api/hooks/use-program-workout-history.ts`
- Modify: `packages/web/src/lib/api/hooks/index.ts`
- Modify: `packages/web/src/lib/api/index.ts`

- [ ] **Step 1: Add the query key**

In `packages/web/src/lib/api/keys.ts`, inside `coaching:`, add after `programWorkouts`:

```typescript
    programWorkoutHistory: (programWorkoutId: string) =>
      ["coaching", "program-workouts", programWorkoutId, "history"] as const,
```

- [ ] **Step 2: Add the service method**

In `packages/web/src/lib/services.ts`, find the existing `programs` block (which already has `listProgramWorkouts`, `createProgramWorkout`, etc.). Add a new method to it:

```typescript
    async getProgramWorkoutHistory(programWorkoutId: string): Promise<ProgramWorkoutHistoryResponse> {
      const res = await apiFetch<ProgramWorkoutHistoryResponse>(`/v1/coaching/program-workouts/${programWorkoutId}/history`)
      return res
    },
```

Ensure `ProgramWorkoutHistoryResponse` is imported at the top of `services.ts`:

```typescript
import type {
  // ... existing imports
  ProgramWorkoutHistoryResponse,
} from "./api/types"
```

(If the file already barrel-imports all types from `./api/types`, no additional import is needed — verify by reading the top of the file first.)

- [ ] **Step 3: Create the hook**

```typescript
// packages/web/src/lib/api/hooks/use-program-workout-history.ts
import { useQuery } from "@tanstack/react-query"
import { queryKeys } from "../keys"
import { api } from "../client"
import type { ProgramWorkoutHistoryResponse } from "../types"

export function useProgramWorkoutHistory(programWorkoutId: string | undefined) {
  return useQuery<ProgramWorkoutHistoryResponse>({
    queryKey: programWorkoutId
      ? queryKeys.coaching.programWorkoutHistory(programWorkoutId)
      : ["coaching", "program-workouts", "none", "history"],
    queryFn: () => api.programs.getProgramWorkoutHistory(programWorkoutId!),
    enabled: !!programWorkoutId,
  })
}
```

- [ ] **Step 4: Export the hook**

In `packages/web/src/lib/api/hooks/index.ts`, append after the existing `useApiKeys` export:

```typescript
export { useProgramWorkoutHistory } from "./use-program-workout-history";
```

In `packages/web/src/lib/api/index.ts`, add `useProgramWorkoutHistory` to the existing named-import list (verified to list hooks individually, not via `export *`):

```typescript
export {
  useWorkout,
  useWorkouts,
  useExercises,
  useTemplates,
  usePrograms,
  useProgram,
  useCoachingClients,
  useCoachingClient,
  useClientHistory,
  useProgramWorkouts,
  useProgramWorkoutHistory,  // NEW
  useMyCoach,
  useCoachingInvites,
  usePublicInvite,
  useClaimInvite,
  useCoachingRoles,
  useAnalytics,
  useUser,
  usePreviousExercise,
  useApiKeys,
} from "./hooks";
```

- [ ] **Step 5: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add packages/web/src/lib/services.ts packages/web/src/lib/api/keys.ts packages/web/src/lib/api/hooks/use-program-workout-history.ts packages/web/src/lib/api/hooks/index.ts packages/web/src/lib/api/index.ts
git commit -m "feat(web): wire useProgramWorkoutHistory hook"
```

---

## Task 7: `DayCard` component

A single day card in the Week view. Shows:
- Date label if available (`Mon · May 26`) or just weekday name
- Workout name (or "Rest" if empty)
- Color-coded left bar based on `workoutType`
- Top 2 exercises preview (`+N more` if more)
- Sets count
- Empty state: dashed border + `+ Add workout`

**Files:**
- Create: `packages/web/src/components/coaching/program-calendar/day-card.tsx`

- [ ] **Step 1: Implement**

```tsx
// packages/web/src/components/coaching/program-calendar/day-card.tsx
import { Plus } from "lucide-react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import { workoutTypeColor } from "@/lib/coaching/workout-type-color"

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

function formatDateLabel(date: Date | null, dayOfWeek: number): string {
  if (!date) return WEEKDAY_SHORT[dayOfWeek]
  const month = date.toLocaleString("en-US", { month: "short", timeZone: "UTC" })
  const day = date.getUTCDate()
  return `${WEEKDAY_SHORT[dayOfWeek]} · ${month} ${day}`
}

export function DayCard({
  dayOfWeek,
  date,
  workout,
  onOpen,
  onAdd,
}: {
  dayOfWeek: number
  date: Date | null
  workout: ProgramWorkoutListItem | null
  onOpen: (workout: ProgramWorkoutListItem) => void
  onAdd: () => void
}) {
  if (!workout) {
    return (
      <button
        onClick={onAdd}
        className="group flex h-32 w-full flex-col items-start justify-between rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 p-3 text-left transition hover:border-zinc-700 hover:bg-zinc-900/60"
      >
        <span className="text-xs font-medium text-muted-foreground">
          {formatDateLabel(date, dayOfWeek)}
        </span>
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground group-hover:text-zinc-300">
          <Plus className="h-3.5 w-3.5" />
          Add workout
        </span>
      </button>
    )
  }

  const colors = workoutTypeColor(workout.workoutType)
  const exercises = workout.exercises ?? []
  const top = exercises.slice(0, 2)
  const overflow = Math.max(0, exercises.length - top.length)
  const setCount = exercises.reduce((sum, e) => sum + (e.sets?.length ?? 0), 0)

  return (
    <button
      onClick={() => onOpen(workout)}
      className="relative flex h-32 w-full flex-col items-stretch overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/80 p-3 text-left transition hover:border-zinc-700 hover:bg-zinc-900"
    >
      <div className={`absolute left-0 top-0 h-full w-1 ${colors.bar}`} aria-hidden />
      <div className="ml-1 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {formatDateLabel(date, dayOfWeek)}
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold text-zinc-100">{workout.name}</p>
        </div>
      </div>
      <div className="ml-1 mt-2 flex-1 space-y-0.5 overflow-hidden text-[11px] text-muted-foreground">
        {top.map((ex) => (
          <p key={ex.id} className="truncate">{ex.exercise?.name ?? "Unnamed exercise"}</p>
        ))}
        {overflow > 0 ? <p className="text-zinc-500">+{overflow} more</p> : null}
        {exercises.length === 0 ? <p className="italic text-zinc-500">No exercises yet</p> : null}
      </div>
      <p className="ml-1 mt-1 text-[10px] uppercase tracking-wide text-zinc-500">
        {colors.label} · {setCount} set{setCount === 1 ? "" : "s"}
      </p>
    </button>
  )
}
```

- [ ] **Step 2: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/components/coaching/program-calendar/day-card.tsx
git commit -m "feat(web): add DayCard for program calendar"
```

---

## Task 8: `WeekView` component

A row of 7 `DayCard`s with a week header (Week N of M, prev/next arrows, jump-to selector).

**Files:**
- Create: `packages/web/src/components/coaching/program-calendar/week-view.tsx`

- [ ] **Step 1: Implement**

```tsx
// packages/web/src/components/coaching/program-calendar/week-view.tsx
import { ChevronLeft, ChevronRight } from "lucide-react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import { weekDateRange } from "@/lib/coaching/week-date-range"
import { DayCard } from "./day-card"

export function WeekView({
  weekNumber,
  totalWeeks,
  startDate,
  workouts,
  onChangeWeek,
  onOpenWorkout,
  onAddWorkout,
}: {
  weekNumber: number
  totalWeeks: number
  startDate: string | null
  workouts: ProgramWorkoutListItem[]
  onChangeWeek: (week: number) => void
  onOpenWorkout: (workout: ProgramWorkoutListItem) => void
  onAddWorkout: (dayOfWeek: number) => void
}) {
  const dates = weekDateRange(startDate, weekNumber)
  // Sort by dayOfWeek so the first-found workout per day wins (multiple-per-day is allowed but rare; later ones are dropped in this view)
  const byDay = new Map<number, ProgramWorkoutListItem>()
  for (const w of [...workouts].sort((a, b) => a.order - b.order)) {
    if (!byDay.has(w.dayOfWeek)) byDay.set(w.dayOfWeek, w)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => onChangeWeek(Math.max(1, weekNumber - 1))}
            disabled={weekNumber <= 1}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
            aria-label="Previous week"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <select
            value={weekNumber}
            onChange={(e) => onChangeWeek(Number(e.target.value))}
            className="h-8 rounded-md border border-zinc-700 bg-zinc-900 px-2 text-sm text-zinc-200 focus:outline-none focus:ring-1 focus:ring-primary"
          >
            {Array.from({ length: totalWeeks }, (_, i) => i + 1).map((w) => (
              <option key={w} value={w}>
                Week {w} of {totalWeeks}
              </option>
            ))}
          </select>
          <button
            onClick={() => onChangeWeek(Math.min(totalWeeks, weekNumber + 1))}
            disabled={weekNumber >= totalWeeks}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
            aria-label="Next week"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-7">
        {Array.from({ length: 7 }, (_, dayOfWeek) => (
          <DayCard
            key={dayOfWeek}
            dayOfWeek={dayOfWeek}
            date={dates[dayOfWeek]}
            workout={byDay.get(dayOfWeek) ?? null}
            onOpen={onOpenWorkout}
            onAdd={() => onAddWorkout(dayOfWeek)}
          />
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/components/coaching/program-calendar/week-view.tsx
git commit -m "feat(web): add WeekView for program calendar"
```

---

## Task 9: Drawer shell with tabs

A right-anchored slide-in panel, full-width on mobile, 420px on desktop. Three tabs: Build (default), Notes, History. Closes on Esc and on outside click. Header shows the workout name + day label + workout-type badge + close button.

**Files:**
- Create: `packages/web/src/components/coaching/workout-builder-drawer/index.tsx`

- [ ] **Step 1: Implement the shell (tabs render as placeholders for now)**

```tsx
// packages/web/src/components/coaching/workout-builder-drawer/index.tsx
import { useEffect, useState } from "react"
import { X } from "lucide-react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import { WorkoutTypeBadge } from "../shared/workout-type-badge"
import { BuildTab } from "./build-tab"
import { NotesTab } from "./notes-tab"
import { HistoryTab } from "./history-tab"

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

type Tab = "build" | "notes" | "history"

export function WorkoutBuilderDrawer({
  workout,
  programId,
  onClose,
}: {
  workout: ProgramWorkoutListItem | null
  programId: string
  onClose: () => void
}) {
  const [tab, setTab] = useState<Tab>("build")

  useEffect(() => {
    if (!workout) return
    setTab("build")
  }, [workout?.id])

  useEffect(() => {
    if (!workout) return
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [workout, onClose])

  if (!workout) return null

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden
      />
      <aside
        role="dialog"
        aria-label={`Edit ${workout.name}`}
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-zinc-800 bg-zinc-950 shadow-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-zinc-800 p-4">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {WEEKDAY[workout.dayOfWeek]} · Week {workout.weekNumber}
            </p>
            <h2 className="mt-1 truncate text-lg font-semibold text-zinc-100">{workout.name}</h2>
            <div className="mt-1.5">
              <WorkoutTypeBadge type={workout.workoutType} />
            </div>
          </div>
          <button
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
            aria-label="Close drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <nav className="flex border-b border-zinc-800" role="tablist">
          {(["build", "notes", "history"] as Tab[]).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`flex-1 px-3 py-2.5 text-sm font-medium transition ${
                tab === t
                  ? "border-b-2 border-primary text-zinc-100"
                  : "border-b-2 border-transparent text-muted-foreground hover:text-zinc-200"
              }`}
            >
              {t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </nav>

        <div className="flex-1 overflow-y-auto">
          {tab === "build" ? <BuildTab workout={workout} programId={programId} /> : null}
          {tab === "notes" ? <NotesTab workout={workout} programId={programId} /> : null}
          {tab === "history" ? <HistoryTab workout={workout} /> : null}
        </div>
      </aside>
    </>
  )
}
```

- [ ] **Step 2: Implement Build tab (placeholder for now — fully built in Task 10)**

```tsx
// packages/web/src/components/coaching/workout-builder-drawer/build-tab.tsx
import type { ProgramWorkoutListItem } from "@/lib/api/types"

export function BuildTab({ workout, programId: _programId }: { workout: ProgramWorkoutListItem; programId: string }) {
  return (
    <div className="p-4 text-sm text-muted-foreground">Build tab — placeholder ({workout.name})</div>
  )
}
```

- [ ] **Step 3: Implement Notes tab (placeholder — built in Task 11)**

```tsx
// packages/web/src/components/coaching/workout-builder-drawer/notes-tab.tsx
import type { ProgramWorkoutListItem } from "@/lib/api/types"

export function NotesTab({ workout, programId: _programId }: { workout: ProgramWorkoutListItem; programId: string }) {
  return (
    <div className="p-4 text-sm text-muted-foreground">Notes tab — placeholder ({workout.name})</div>
  )
}
```

- [ ] **Step 4: Implement History tab (placeholder — built in Task 12)**

```tsx
// packages/web/src/components/coaching/workout-builder-drawer/history-tab.tsx
import type { ProgramWorkoutListItem } from "@/lib/api/types"

export function HistoryTab({ workout }: { workout: ProgramWorkoutListItem }) {
  return (
    <div className="p-4 text-sm text-muted-foreground">History tab — placeholder ({workout.name})</div>
  )
}
```

- [ ] **Step 5: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add packages/web/src/components/coaching/workout-builder-drawer/
git commit -m "feat(web): add WorkoutBuilderDrawer shell with tab routing"
```

---

## Task 10: Build tab — read-only exercises + edit link + delete action

Replaces the placeholder with a real Build tab. Shows the workout's exercises read-only, with set counts per exercise. Primary action: "Edit exercises →" link to `/templates/$id/edit` (same destination as `ProgramWorkoutRow` today). Secondary action: "Delete workout" (with confirm), which closes the drawer on success.

**Files:**
- Modify: `packages/web/src/components/coaching/workout-builder-drawer/build-tab.tsx`
- Modify: `packages/web/src/components/coaching/workout-builder-drawer/index.tsx` — pass `onClose` into BuildTab

- [ ] **Step 1: Update Build tab signature**

In `packages/web/src/components/coaching/workout-builder-drawer/index.tsx`, change the BuildTab usage to pass `onClose`:

```tsx
{tab === "build" ? <BuildTab workout={workout} programId={programId} onClose={onClose} /> : null}
```

- [ ] **Step 2: Implement the Build tab**

```tsx
// packages/web/src/components/coaching/workout-builder-drawer/build-tab.tsx
import { Link } from "@tanstack/react-router"
import { Edit2, Trash2 } from "lucide-react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import { useProgramWorkouts } from "@/lib/api"
import { useToast } from "@/components/ui/toast"

export function BuildTab({
  workout,
  programId,
  onClose,
}: {
  workout: ProgramWorkoutListItem
  programId: string
  onClose: () => void
}) {
  const { remove } = useProgramWorkouts(programId)
  const { toast } = useToast()
  const exercises = workout.exercises ?? []

  function handleDelete() {
    if (!confirm(`Delete "${workout.name}"? This cannot be undone.`)) return
    remove.mutate(workout.id, {
      onSuccess: () => {
        toast("Workout deleted", "success")
        onClose()
      },
      onError: (e) => toast(`Could not delete: ${e.message}`, "error"),
    })
  }

  return (
    <div className="p-4 space-y-4">
      {exercises.length === 0 ? (
        <p className="rounded-lg border border-dashed border-zinc-800 px-3 py-6 text-center text-sm text-muted-foreground">
          No exercises yet. Use the editor to add some.
        </p>
      ) : (
        <ul className="space-y-2">
          {exercises.map((ex, i) => (
            <li
              key={ex.id}
              className="flex items-start justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-900/60 p-3"
            >
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">#{i + 1}</p>
                <p className="truncate text-sm font-medium text-zinc-100">
                  {ex.exercise?.name ?? "Unnamed exercise"}
                </p>
                {ex.exercise?.primaryMuscles ? (
                  <p className="text-[11px] text-zinc-500">{ex.exercise.primaryMuscles}</p>
                ) : null}
              </div>
              <span className="shrink-0 text-xs text-muted-foreground">
                {ex.sets?.length ?? 0} set{(ex.sets?.length ?? 0) === 1 ? "" : "s"}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-col gap-2 border-t border-zinc-800 pt-4">
        {workout.sourceWorkoutId ? (
          <Link
            to="/templates/$id/edit"
            params={{ id: workout.sourceWorkoutId }}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Edit2 className="h-3.5 w-3.5" />
            Edit exercises
          </Link>
        ) : null}
        <button
          onClick={handleDelete}
          disabled={remove.isPending}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-900/50 bg-red-950/30 px-3 py-2 text-sm font-medium text-red-300 hover:bg-red-950/60 disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete workout
        </button>
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add packages/web/src/components/coaching/workout-builder-drawer/build-tab.tsx packages/web/src/components/coaching/workout-builder-drawer/index.tsx
git commit -m "feat(web): wire BuildTab to existing edit + delete actions"
```

---

## Task 11: Notes tab — autosave textarea

A textarea bound to `program_workouts.notes`. Saves on blur and after a 1-second debounce while typing. Shows a small "Saved" / "Saving…" indicator.

**Files:**
- Modify: `packages/web/src/components/coaching/workout-builder-drawer/notes-tab.tsx`

- [ ] **Step 1: Implement**

```tsx
// packages/web/src/components/coaching/workout-builder-drawer/notes-tab.tsx
import { useEffect, useRef, useState } from "react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import { useProgramWorkouts } from "@/lib/api"

type SaveState = "idle" | "saving" | "saved" | "error"

export function NotesTab({
  workout,
  programId,
}: {
  workout: ProgramWorkoutListItem
  programId: string
}) {
  const { update } = useProgramWorkouts(programId)
  const [value, setValue] = useState(workout.notes ?? "")
  const [saveState, setSaveState] = useState<SaveState>("idle")
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastSavedRef = useRef<string>(workout.notes ?? "")

  // Reset when the workout changes (drawer opens for a different day)
  useEffect(() => {
    setValue(workout.notes ?? "")
    lastSavedRef.current = workout.notes ?? ""
    setSaveState("idle")
  }, [workout.id])

  function save(next: string) {
    if (next === lastSavedRef.current) return
    setSaveState("saving")
    update.mutate(
      { id: workout.id, patch: { notes: next } },
      {
        onSuccess: () => {
          lastSavedRef.current = next
          setSaveState("saved")
        },
        onError: () => setSaveState("error"),
      },
    )
  }

  function onChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const next = e.target.value
    setValue(next)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => save(next), 1000)
  }

  function onBlur() {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current)
      debounceRef.current = null
    }
    save(value)
  }

  const indicator =
    saveState === "saving" ? "Saving…" :
    saveState === "saved"  ? "Saved" :
    saveState === "error"  ? "Could not save" :
    ""

  return (
    <div className="flex h-full flex-col p-4">
      <div className="mb-2 flex items-center justify-between">
        <label htmlFor="notes-textarea" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Coach notes (shown to client)
        </label>
        <span
          className={`text-[11px] ${
            saveState === "error" ? "text-red-400" : "text-muted-foreground"
          }`}
        >
          {indicator}
        </span>
      </div>
      <textarea
        id="notes-textarea"
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        placeholder="Add a note for this workout. The client sees it on their hero card."
        className="min-h-[200px] flex-1 resize-none rounded-lg border border-zinc-800 bg-zinc-900 p-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-primary focus:outline-none"
      />
    </div>
  )
}
```

- [ ] **Step 2: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/components/coaching/workout-builder-drawer/notes-tab.tsx
git commit -m "feat(web): wire NotesTab with autosave"
```

---

## Task 12: History tab — completions with deviation summaries

Calls `useProgramWorkoutHistory(workout.id)`. Lists each clone with date, status, and the formatted deviation summary (using the existing `formatDeviationSummary` helper). Each row links to `/workout/$id` for the full detail view.

**Files:**
- Modify: `packages/web/src/components/coaching/workout-builder-drawer/history-tab.tsx`

- [ ] **Step 1: Implement**

```tsx
// packages/web/src/components/coaching/workout-builder-drawer/history-tab.tsx
import { Link } from "@tanstack/react-router"
import { CheckCircle2, Circle, Clock } from "lucide-react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import { useProgramWorkoutHistory } from "@/lib/api"
import { formatDeviationSummary } from "@/lib/coaching/deviation-summary"
import { formatRelativeTime } from "@/lib/coaching/relative-time"

export function HistoryTab({ workout }: { workout: ProgramWorkoutListItem }) {
  const query = useProgramWorkoutHistory(workout.id)

  if (query.isLoading) {
    return (
      <div className="flex justify-center p-8">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  if (query.error) {
    return (
      <p className="m-4 rounded-lg border border-red-900/50 bg-red-950/30 p-3 text-sm text-red-300">
        Could not load history: {query.error.message}
      </p>
    )
  }

  const history = query.data?.history ?? []
  if (history.length === 0) {
    return (
      <p className="m-4 rounded-lg border border-dashed border-zinc-800 px-3 py-6 text-center text-sm text-muted-foreground">
        No completions yet. This will populate once your client starts the workout.
      </p>
    )
  }

  return (
    <ul className="divide-y divide-zinc-800">
      {history.map((entry) => {
        const summary = formatDeviationSummary(entry.deviation)
        const completed = entry.status === "completed"
        const Icon = completed ? CheckCircle2 : entry.completedAt ? Circle : Clock
        return (
          <li key={entry.workoutId}>
            <Link
              to="/workout/$id"
              params={{ id: entry.workoutId }}
              className="flex items-start gap-3 p-4 hover:bg-zinc-900/60"
            >
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${completed ? "text-emerald-400" : "text-zinc-500"}`} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-zinc-100">
                  {entry.completedAt
                    ? formatRelativeTime(entry.completedAt)
                    : entry.status === "in_progress"
                      ? "In progress"
                      : "Not started"}
                </p>
                {summary ? (
                  <p className="text-xs text-muted-foreground">{summary}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">Followed the plan exactly</p>
                )}
              </div>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
```

- [ ] **Step 2: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/components/coaching/workout-builder-drawer/history-tab.tsx
git commit -m "feat(web): wire HistoryTab with deviation summaries"
```

---

## Task 13: `ProgramCalendar` orchestrator

Owns the week-number state and the drawer-open state. Renders `WeekView` and `WorkoutBuilderDrawer`. Handles "Add workout" by creating a bare `program_workouts` row first (so the drawer has a real ID to bind to), then opening the drawer on the new row.

**Files:**
- Create: `packages/web/src/components/coaching/program-calendar/index.tsx`

- [ ] **Step 1: Implement**

```tsx
// packages/web/src/components/coaching/program-calendar/index.tsx
import { useMemo, useState } from "react"
import { CalendarPlus } from "lucide-react"
import type { ClientDetail, ProgramWorkoutListItem } from "@/lib/api/types"
import { useProgramWorkouts } from "@/lib/api"
import { useToast } from "@/components/ui/toast"
import { currentWeekNumber } from "@/lib/coaching/current-week-number"
import { WeekView } from "./week-view"
import { WorkoutBuilderDrawer } from "../workout-builder-drawer"

export function ProgramCalendar({ detail }: { detail: ClientDetail }) {
  const program = detail.program

  if (!program) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-800 p-6 text-center text-sm text-muted-foreground">
        No active program for this client.
      </div>
    )
  }

  return <ProgramCalendarInner program={program} />
}

function ProgramCalendarInner({
  program,
}: {
  program: NonNullable<ClientDetail["program"]>
}) {
  const { toast } = useToast()
  const pw = useProgramWorkouts(program.id)
  const totalWeeks = Math.max(program.weeks, 1)

  const defaultWeek = useMemo(
    () => currentWeekNumber(program.startDate ?? null, totalWeeks, new Date()),
    [program.startDate, totalWeeks],
  )
  const [weekNumber, setWeekNumber] = useState(defaultWeek)
  const [openWorkoutId, setOpenWorkoutId] = useState<string | null>(null)

  const visibleWorkouts = pw.data.filter((w) => w.weekNumber === weekNumber)
  const openWorkout: ProgramWorkoutListItem | null =
    openWorkoutId ? pw.data.find((w) => w.id === openWorkoutId) ?? null : null

  function handleAdd(dayOfWeek: number) {
    pw.create.mutate(
      {
        weekNumber,
        dayOfWeek,
        name: "Untitled workout",
        workoutType: "strength",
        notes: "",
      },
      {
        onSuccess: ({ programWorkout }) => {
          // Server returns { programWorkout: { id, name, sourceWorkoutId, ... } }
          // (same shape consumed by the deleted AddProgramWorkoutModal).
          setOpenWorkoutId(programWorkout.id)
        },
        onError: (e) => toast(`Could not add workout: ${e.message}`, "error"),
      },
    )
  }

  function handleExpand() {
    pw.expand.mutate(1, {
      onSuccess: () => {
        toast("Added next week", "success")
        setWeekNumber(totalWeeks + 1)
      },
      onError: (e) => toast(`Could not expand: ${e.message}`, "error"),
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-zinc-100">{program.name}</h3>
          <p className="text-xs text-muted-foreground">
            {totalWeeks} week{totalWeeks === 1 ? "" : "s"} · {pw.data.length} workout
            {pw.data.length === 1 ? "" : "s"}
          </p>
        </div>
        <button
          onClick={handleExpand}
          disabled={pw.expand.isPending}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
        >
          <CalendarPlus className="h-4 w-4" /> + week
        </button>
      </div>

      {pw.isLoading ? (
        <div className="flex justify-center py-12">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : pw.error ? (
        <div className="rounded-lg border border-red-900/50 bg-red-950/30 p-4 text-sm text-red-300">
          Could not load workouts: {pw.error.message}
        </div>
      ) : (
        <WeekView
          weekNumber={weekNumber}
          totalWeeks={totalWeeks}
          startDate={program.startDate ?? null}
          workouts={visibleWorkouts}
          onChangeWeek={setWeekNumber}
          onOpenWorkout={(w) => setOpenWorkoutId(w.id)}
          onAddWorkout={handleAdd}
        />
      )}

      <WorkoutBuilderDrawer
        workout={openWorkout}
        programId={program.id}
        onClose={() => setOpenWorkoutId(null)}
      />
    </div>
  )
}
```

- [ ] **Step 2: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

Expected: no errors. The `{ programWorkout }` destructure in `onSuccess` matches the existing response shape used by the (deleted) `add-program-workout-modal.tsx`, so the types should line up via TanStack Query's inferred mutation type.

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/components/coaching/program-calendar/index.tsx
git commit -m "feat(web): add ProgramCalendar orchestrator"
```

---

## Task 14: Swap `ProgramTab` to render the new calendar

**Files:**
- Modify: `packages/web/src/components/coaching/tabs/program-tab.tsx`

- [ ] **Step 1: Replace the import + render**

```tsx
// packages/web/src/components/coaching/tabs/program-tab.tsx
import type { ClientDetail } from "@/lib/api/types"
import { ProgramCalendar } from "../program-calendar"

export function ProgramTab({ detail }: { detail: ClientDetail }) {
  return <ProgramCalendar detail={detail} />
}
```

- [ ] **Step 2: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/components/coaching/tabs/program-tab.tsx
git commit -m "feat(web): point ProgramTab at the new calendar"
```

---

## Task 15: Delete the old list-view components

**Files:**
- Delete: `packages/web/src/components/coaching/program-workouts/program-workouts-view.tsx`
- Delete: `packages/web/src/components/coaching/program-workouts/program-workout-row.tsx`
- Delete: `packages/web/src/components/coaching/program-workouts/add-program-workout-modal.tsx`

- [ ] **Step 1: Verify nothing else references them**

```bash
cd packages/web && pnpm exec grep -rn "program-workouts-view\|program-workout-row\|add-program-workout-modal\|ProgramWorkoutsView\|ProgramWorkoutRow\|AddProgramWorkoutModal" src/
```

Expected output: zero matches (after Task 14, `ProgramTab` no longer imports these). If any matches appear, stop and inspect — there may be a residual reference to update before deleting.

- [ ] **Step 2: Delete the files**

```bash
cd packages/web && git rm src/components/coaching/program-workouts/program-workouts-view.tsx src/components/coaching/program-workouts/program-workout-row.tsx src/components/coaching/program-workouts/add-program-workout-modal.tsx
```

- [ ] **Step 3: Remove the now-empty directory**

```bash
cd packages/web && rmdir src/components/coaching/program-workouts 2>/dev/null || true
```

(On Windows: `rmdir` errors if non-empty — the `|| true` keeps the step idempotent. The directory will be empty after Step 2.)

- [ ] **Step 4: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git commit -m "chore(web): remove obsolete program-workouts list components"
```

---

## Task 16: Smoke test in the dev server

**Files:** (no edits)

- [ ] **Step 1: Start the dev server**

```bash
cd packages/web && pnpm dev
```

Expected: Vite reports `Local: http://localhost:5173/`.

- [ ] **Step 2: Sign in as a coach and navigate**

In a browser:
1. Sign in as your test coach account.
2. Open `/coaching/clients/[any-active-client-id]`.
3. The Program tab should now render the new Week-view calendar (7 day cards in a row on desktop; column-stacked on mobile).

- [ ] **Step 3: Verify each interaction**

- [ ] Week navigation: click "next" / "prev" / use the week selector. The day grid updates.
- [ ] Click an empty day → the modal-less "Add" flow creates a workout and the drawer opens on it.
- [ ] In the drawer, switch to Notes → type a note → wait 1s → "Saved" indicator. Refresh the page; the note persists.
- [ ] Click "Edit exercises" → routes to `/templates/$id/edit`. Add an exercise + sets, save, navigate back to `/coaching/clients/[id]` → the day card preview shows the exercise.
- [ ] Click the day card again → drawer opens → History tab. With no completed clones, it shows the empty state.
- [ ] (If a completed clone exists for this program workout) → History tab shows the entry with deviation summary.
- [ ] Build tab → Delete workout → confirm → drawer closes, the day card returns to empty state.
- [ ] "+ week" button at the top adds a new week and jumps to it.

- [ ] **Step 4: Stop the dev server, run all tests**

```bash
cd packages/web && pnpm test
```

Expected: all suites pass, including the 3 new helper-test files (`workout-type-color`, `week-date-range`, `current-week-number`) adding ~18 new test cases.

- [ ] **Step 5: Update CHANGELOG**

Append to the top of `CHANGELOG.md` (under the appropriate version heading; follow the existing format):

```markdown
- **feat(web)**: Coaching program builder now uses a Week-view calendar with a slide-in workout-builder drawer (Build / Notes / History tabs). Replaces the previous week-grouped list view. Notes autosave to `program_workouts.notes`; History shows the client's prior completions with deviation summaries. Block, Month, and drag-to-copy are deferred to follow-ups.
```

- [ ] **Step 6: Commit**

```bash
git add CHANGELOG.md
git commit -m "chore: log program builder calendar polish in CHANGELOG"
```

---

## Self-review notes

- **Spec coverage:** Week view (✓ Task 8), drawer shell with three tabs (✓ Task 9), Build tab with exercise list + edit link (✓ Task 10), Notes tab with autosave (✓ Task 11), History tab with deviation summaries (✓ Task 12). Block view, Month view, drag-to-copy, Alt-drag, in-place exercise editing, "Save as template" / "Copy prev" / "+ Template" quick actions — all explicitly deferred per scope cut.
- **Type consistency:** `ProgramWorkoutHistoryItem` defined in Task 5 is consumed by `useProgramWorkoutHistory` in Task 6 and HistoryTab in Task 12 — names match. `WorkoutTypeColor.bar/badge/label` defined in Task 1 used in DayCard (Task 7), WorkoutTypeBadge (Task 4) — consistent.
- **Status doc note about `dayOfWeek` math drift:** The KPI loader handles this server-side; this plan only renders client-side. The week-view dates come from `weekDateRange` which is anchored to the Sunday on or before `startDate`. As long as program workouts store `dayOfWeek` as 0=Sun..6=Sat (which they do), the rendering is correct independent of the KPI bug. Fixing the KPI math is out of scope for this plan.
- **Empty-program edge case:** `program.weeks` defaults to 1 when zero (`Math.max(program.weeks, 1)`). `currentWeekNumber` clamps to 1 when totalWeeks is 0. The user can always add at least one workout to week 1.
- **Create-then-open flow:** Adding a workout to an empty day creates a placeholder `{ name: "Untitled workout", workoutType: "strength" }` and opens the drawer on it. The coach renames inline (deferred to the Plan 6 follow-up — currently they edit name + type by going to `/templates/$id/edit`, since `update` mutation is wired but no UI yet binds `name` / `workoutType`). **Tradeoff:** ships a working flow today without inline name editing; the next iteration adds inline editing of header fields.

---

**Plan complete and saved to `docs/superpowers/plans/2026-05-13-coaching-program-builder-polish.md`.**
