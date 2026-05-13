# Coaching — Program Builder MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Replace the ProgramTab placeholder with a minimal but usable program-workout list. Coach can: view existing program workouts grouped by week, add a new one (week/day/name/type form → bare program_workout → redirect to `/templates/$id/edit` to add exercises), delete one, and expand the program by N weeks.

**Architecture:** Lightweight list view inside the existing Program tab (no calendar grid, no drawer, no drag-to-copy — that's the polished Plan 4 deferred to later). Reuses the existing `/templates/$id/edit` route (driven by `WorkoutBuilder mode="template"`) to manage exercises on the program workout's source template — the coach owns the source workouts, so the existing editor works as-is.

**Tech Stack:** Same as Plan 2/3 — Vite + React 19, TanStack Router, TanStack Query.

**Branch:** Continue on `feat/coaching-foundation`.

**Confirmed from inspection:**
- `/templates/$id/edit` exists (`packages/web/src/routes/_app/templates.$id.edit.tsx`) — passes `workoutId` to `WorkoutBuilder mode="template"`.
- Source workouts for program workouts are owned by the coach (`coaching.ts` POST `/programs/:programId/workouts` writes `userId: userId` (the coach)), so the coach can edit them via the templates route.
- API endpoints already exist from Plan 1: `GET /programs/:id/workouts`, `POST /programs/:id/workouts`, `PUT /program-workouts/:id`, `DELETE /program-workouts/:id`, `POST /programs/:id/expand`.

---

## File Structure

**Web:**
- Modify: `src/lib/api/types.ts` — `ProgramWorkoutListItem`, `ProgramWorkoutsResponse`, `Program` (refine)
- Modify: `src/lib/services.ts` — five new methods on `programs` (replace stubs)
- Modify: `src/lib/api/keys.ts` — `programWorkouts(programId)` key
- Create: `src/lib/api/hooks/use-program-workouts.ts` — list + CRUD + expand
- Modify: `src/lib/api/hooks/index.ts` + `src/lib/api/index.ts` — export new hook
- Create: `src/components/coaching/program-workouts/add-program-workout-modal.tsx`
- Create: `src/components/coaching/program-workouts/program-workout-row.tsx`
- Create: `src/components/coaching/program-workouts/program-workouts-view.tsx`
- Modify: `src/components/coaching/tabs/program-tab.tsx` — render `ProgramWorkoutsView`
- Modify: `CHANGELOG.md`

---

## Task 1: Types — ProgramWorkoutListItem + ProgramWorkoutsResponse

**Files:**
- Modify: `packages/web/src/lib/api/types.ts`

- [ ] **Step 1: Append new types after `ClientHistoryResponse`**

```typescript
export type ProgramWorkoutListItem = {
  id: string;
  programId: string;
  sourceWorkoutId: string | null;
  name: string;
  weekNumber: number;
  dayOfWeek: number;
  order: number;
  notes: string;
  workoutType: string;
  exercises: { id: string; order: number; exercise: { id: string; name: string; primaryMuscles: string | null } | null; sets: { setNumber: number }[] }[];
};

export type ProgramWorkoutsResponse = { workouts: ProgramWorkoutListItem[] };
```

- [ ] **Step 2: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/lib/api/types.ts
git commit -m "feat(web): add program workout list types"
```

---

## Task 2: Services + query keys — program workouts CRUD

**Files:**
- Modify: `packages/web/src/lib/api/keys.ts`
- Modify: `packages/web/src/lib/services.ts`

- [ ] **Step 1: Add query keys**

In `packages/web/src/lib/api/keys.ts`, inside `coaching:`, add after `clientHistory`:

```typescript
    programWorkouts: (programId: string) => ["coaching", "programs", programId, "workouts"] as const,
```

- [ ] **Step 2: Replace the `programs` stub block in services.ts**

In `packages/web/src/lib/services.ts`, find the existing `const programs = {` block (it currently has stubs returning `[]` / `{}`). Replace the entire block with:

```typescript
  const programs = {
    async list() { return [] },
    async getById(_id: string) { return {} as any },
    async create(_input: any) { return {} as any },
    async update(_id: string, _input: any) { return {} as any },
    async remove(_id: string) {},
    async startWorkout(_programId: string, _programWorkoutId: string) { return {} as any },
    async listProgramWorkouts(programId: string): Promise<import("./api/types").ProgramWorkoutsResponse> {
      return apiFetch<import("./api/types").ProgramWorkoutsResponse>(`/v1/coaching/programs/${programId}/workouts`)
    },
    async createProgramWorkout(programId: string, input: {
      weekNumber: number
      dayOfWeek: number
      name: string
      workoutType: string
      notes?: string
    }): Promise<{ programWorkout: import("./api/types").ProgramWorkoutListItem }> {
      return apiFetch(`/v1/coaching/programs/${programId}/workouts`, {
        method: "POST",
        body: JSON.stringify({ ...input, notes: input.notes ?? "", exercises: [] }),
      })
    },
    async updateProgramWorkout(id: string, patch: {
      name?: string
      weekNumber?: number
      dayOfWeek?: number
      workoutType?: string
      notes?: string
    }): Promise<{ programWorkout: import("./api/types").ProgramWorkoutListItem }> {
      return apiFetch(`/v1/coaching/program-workouts/${id}`, {
        method: "PUT",
        body: JSON.stringify(patch),
      })
    },
    async deleteProgramWorkout(id: string): Promise<void> {
      await apiFetch<void>(`/v1/coaching/program-workouts/${id}`, { method: "DELETE" })
    },
    async expandProgram(programId: string, additionalWeeks: number): Promise<{ program: { id: string; weeks: number } }> {
      return apiFetch(`/v1/coaching/programs/${programId}/expand`, {
        method: "POST",
        body: JSON.stringify({ additionalWeeks }),
      })
    },
  }
```

(The stub methods at top stay — nothing else in the app consumes them yet, but Plan 5 might. Leave them.)

- [ ] **Step 3: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add packages/web/src/lib/api/keys.ts packages/web/src/lib/services.ts
git commit -m "feat(web): wire program-workouts services (list/create/update/delete/expand)"
```

---

## Task 3: useProgramWorkouts hook

**Files:**
- Create: `packages/web/src/lib/api/hooks/use-program-workouts.ts`
- Modify: `packages/web/src/lib/api/hooks/index.ts`
- Modify: `packages/web/src/lib/api/index.ts`

- [ ] **Step 1: Create the hook**

```typescript
// packages/web/src/lib/api/hooks/use-program-workouts.ts
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { queryKeys } from "../keys"
import { api } from "../client"
import type { ProgramWorkoutsResponse } from "../types"

export function useProgramWorkouts(programId: string | undefined) {
  const queryClient = useQueryClient()

  const query = useQuery<ProgramWorkoutsResponse>({
    queryKey: programId ? queryKeys.coaching.programWorkouts(programId) : ["coaching", "programs", "none", "workouts"],
    queryFn: () => api.programs.listProgramWorkouts(programId!),
    enabled: !!programId,
  })

  function invalidate() {
    if (!programId) return
    queryClient.invalidateQueries({ queryKey: queryKeys.coaching.programWorkouts(programId) })
    queryClient.invalidateQueries({ queryKey: queryKeys.coaching.clientDetail(programId) })
  }

  const create = useMutation({
    mutationFn: (input: { weekNumber: number; dayOfWeek: number; name: string; workoutType: string; notes?: string }) =>
      api.programs.createProgramWorkout(programId!, input),
    onSuccess: invalidate,
  })

  const update = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: { name?: string; weekNumber?: number; dayOfWeek?: number; workoutType?: string; notes?: string } }) =>
      api.programs.updateProgramWorkout(id, patch),
    onSuccess: invalidate,
  })

  const remove = useMutation({
    mutationFn: (id: string) => api.programs.deleteProgramWorkout(id),
    onSuccess: invalidate,
  })

  const expand = useMutation({
    mutationFn: (additionalWeeks: number) => api.programs.expandProgram(programId!, additionalWeeks),
    onSuccess: invalidate,
  })

  return {
    data: query.data?.workouts ?? [],
    isLoading: query.isLoading,
    error: query.error,
    create,
    update,
    remove,
    expand,
  }
}
```

- [ ] **Step 2: Wire exports**

In `packages/web/src/lib/api/hooks/index.ts`, add a new export line:

```typescript
export { useProgramWorkouts } from "./use-program-workouts";
```

In `packages/web/src/lib/api/index.ts`, add `useProgramWorkouts,` to the import block from `./hooks` (after `useClientHistory`).

- [ ] **Step 3: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add packages/web/src/lib/api/hooks/use-program-workouts.ts packages/web/src/lib/api/hooks/index.ts packages/web/src/lib/api/index.ts
git commit -m "feat(web): add useProgramWorkouts hook"
```

---

## Task 4: AddProgramWorkoutModal

**Files:**
- Create: `packages/web/src/components/coaching/program-workouts/add-program-workout-modal.tsx`

- [ ] **Step 1: Write the component**

```typescript
import { useState } from "react"
import { useNavigate } from "@tanstack/react-router"
import { Dialog } from "@/components/ui/dialog"
import { useProgramWorkouts } from "@/lib/api"
import { useToast } from "@/components/ui/toast"
import { Loader2 } from "lucide-react"

const WORKOUT_TYPES = ["strength", "cardio", "mobility", "conditioning", "other"] as const
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

export function AddProgramWorkoutModal({
  open,
  onClose,
  programId,
  defaultWeek,
  maxWeek,
}: {
  open: boolean
  onClose: () => void
  programId: string
  defaultWeek: number
  maxWeek: number
}) {
  const { create } = useProgramWorkouts(programId)
  const { toast } = useToast()
  const navigate = useNavigate()
  const [name, setName] = useState("")
  const [weekNumber, setWeekNumber] = useState(defaultWeek)
  const [dayOfWeek, setDayOfWeek] = useState(1)
  const [workoutType, setWorkoutType] = useState<string>("strength")

  function reset() {
    setName("")
    setWeekNumber(defaultWeek)
    setDayOfWeek(1)
    setWorkoutType("strength")
  }

  function handleClose() {
    reset()
    onClose()
  }

  function submit(thenEditExercises: boolean) {
    if (!name.trim()) {
      toast("Name required", "error")
      return
    }
    create.mutate(
      { name: name.trim(), weekNumber, dayOfWeek, workoutType },
      {
        onSuccess: ({ programWorkout }) => {
          toast(`Added: ${programWorkout.name}`, "success")
          handleClose()
          if (thenEditExercises && programWorkout.sourceWorkoutId) {
            navigate({ to: "/templates/$id/edit", params: { id: programWorkout.sourceWorkoutId } })
          }
        },
        onError: (e) => toast(`Could not add: ${e.message}`, "error"),
      },
    )
  }

  return (
    <Dialog open={open} onClose={handleClose} title="Add program workout">
      <div className="space-y-4">
        <div>
          <label htmlFor="pw-name" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Workout name
          </label>
          <input
            id="pw-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Upper A"
            className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-primary focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="pw-week" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Week
            </label>
            <input
              id="pw-week"
              type="number"
              min={1}
              max={52}
              value={weekNumber}
              onChange={(e) => setWeekNumber(Math.max(1, Math.min(52, parseInt(e.target.value) || 1)))}
              className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-primary focus:outline-none"
            />
            <p className="mt-1 text-[10px] text-muted-foreground">Program currently has {maxWeek} weeks</p>
          </div>
          <div>
            <label htmlFor="pw-day" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Day
            </label>
            <select
              id="pw-day"
              value={dayOfWeek}
              onChange={(e) => setDayOfWeek(parseInt(e.target.value))}
              className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-primary focus:outline-none"
            >
              {DAYS.map((d, i) => (
                <option key={d} value={i}>{d}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="pw-type" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Workout type
          </label>
          <select
            id="pw-type"
            value={workoutType}
            onChange={(e) => setWorkoutType(e.target.value)}
            className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-primary focus:outline-none"
          >
            {WORKOUT_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-zinc-800 pt-4">
        <button
          onClick={handleClose}
          className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
        >
          Cancel
        </button>
        <button
          onClick={() => submit(false)}
          disabled={create.isPending || !name.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-50"
        >
          Create blank
        </button>
        <button
          onClick={() => submit(true)}
          disabled={create.isPending || !name.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Create &amp; add exercises
        </button>
      </div>
    </Dialog>
  )
}
```

- [ ] **Step 2: Typecheck**

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/components/coaching/program-workouts/add-program-workout-modal.tsx
git commit -m "feat(web): add AddProgramWorkoutModal"
```

---

## Task 5: ProgramWorkoutRow

**Files:**
- Create: `packages/web/src/components/coaching/program-workouts/program-workout-row.tsx`

- [ ] **Step 1: Write the component**

```typescript
import { Link } from "@tanstack/react-router"
import { Edit2, Trash2 } from "lucide-react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import { useProgramWorkouts } from "@/lib/api"
import { useToast } from "@/components/ui/toast"

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

const TYPE_COLORS: Record<string, string> = {
  strength: "border-blue-500/40 bg-blue-500/10 text-blue-300",
  cardio: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  mobility: "border-purple-500/40 bg-purple-500/10 text-purple-300",
  conditioning: "border-orange-500/40 bg-orange-500/10 text-orange-300",
  other: "border-zinc-500/40 bg-zinc-500/10 text-zinc-300",
}

export function ProgramWorkoutRow({
  workout,
  programId,
}: {
  workout: ProgramWorkoutListItem
  programId: string
}) {
  const { remove } = useProgramWorkouts(programId)
  const { toast } = useToast()
  const typeClass = TYPE_COLORS[workout.workoutType] ?? TYPE_COLORS.other
  const exerciseCount = workout.exercises?.length ?? 0

  function handleDelete() {
    if (!confirm(`Delete "${workout.name}" from week ${workout.weekNumber}?`)) return
    remove.mutate(workout.id, {
      onSuccess: () => toast("Workout deleted", "success"),
      onError: (e) => toast(`Could not delete: ${e.message}`, "error"),
    })
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-900/50 p-3">
      <div className="flex items-center gap-3 min-w-0">
        <span className={`inline-flex h-7 w-12 items-center justify-center rounded-md border text-[11px] font-medium ${typeClass}`}>
          {DAYS[workout.dayOfWeek]}
        </span>
        <div className="min-w-0">
          <p className="truncate font-medium text-zinc-100">{workout.name}</p>
          <p className="text-xs text-muted-foreground">
            {workout.workoutType} · {exerciseCount} exercise{exerciseCount === 1 ? "" : "s"}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-1">
        {workout.sourceWorkoutId ? (
          <Link
            to="/templates/$id/edit"
            params={{ id: workout.sourceWorkoutId }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
            aria-label="Edit exercises"
          >
            <Edit2 className="h-3.5 w-3.5" />
          </Link>
        ) : null}
        <button
          onClick={handleDelete}
          disabled={remove.isPending}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-red-900/50 bg-red-950/30 text-red-300 hover:bg-red-950/60 disabled:opacity-50"
          aria-label="Delete workout"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Typecheck**

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/components/coaching/program-workouts/program-workout-row.tsx
git commit -m "feat(web): add ProgramWorkoutRow"
```

---

## Task 6: ProgramWorkoutsView (orchestrator)

**Files:**
- Create: `packages/web/src/components/coaching/program-workouts/program-workouts-view.tsx`

- [ ] **Step 1: Write the component**

```typescript
import { useState } from "react"
import { Plus, CalendarPlus } from "lucide-react"
import type { ClientDetail, ProgramWorkoutListItem } from "@/lib/api/types"
import { useProgramWorkouts } from "@/lib/api"
import { useToast } from "@/components/ui/toast"
import { AddProgramWorkoutModal } from "./add-program-workout-modal"
import { ProgramWorkoutRow } from "./program-workout-row"

export function ProgramWorkoutsView({ detail }: { detail: ClientDetail }) {
  const { toast } = useToast()
  const program = detail.program

  if (!program) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-800 p-6 text-center text-sm text-muted-foreground">
        No active program for this client.
      </div>
    )
  }

  return <ProgramWorkoutsViewInner program={program} toast={toast} />
}

function ProgramWorkoutsViewInner({
  program,
  toast,
}: {
  program: NonNullable<ClientDetail["program"]>
  toast: (msg: string, type?: "success" | "error" | "info") => void
}) {
  const pw = useProgramWorkouts(program.id)
  const [addOpen, setAddOpen] = useState(false)
  const [defaultWeek, setDefaultWeek] = useState(1)

  const weeks = Math.max(program.weeks, 1)
  const byWeek = new Map<number, ProgramWorkoutListItem[]>()
  for (const w of pw.data) {
    const arr = byWeek.get(w.weekNumber) ?? []
    arr.push(w)
    byWeek.set(w.weekNumber, arr)
  }
  // sort each week by day then order
  for (const arr of byWeek.values()) {
    arr.sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.order - b.order)
  }

  function handleExpand() {
    pw.expand.mutate(1, {
      onSuccess: () => toast("Added next week", "success"),
      onError: (e) => toast(`Could not expand: ${e.message}`, "error"),
    })
  }

  function openAddForWeek(week: number) {
    setDefaultWeek(week)
    setAddOpen(true)
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-zinc-100">{program.name}</h3>
          <p className="text-xs text-muted-foreground">
            {weeks} week{weeks === 1 ? "" : "s"} · {pw.data.length} workout{pw.data.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleExpand}
            disabled={pw.expand.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
          >
            <CalendarPlus className="h-4 w-4" /> + week
          </button>
          <button
            onClick={() => openAddForWeek(Math.max(weeks, 1))}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" /> Add workout
          </button>
        </div>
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
        <div className="space-y-5">
          {Array.from({ length: weeks }, (_, i) => i + 1).map((weekNum) => {
            const items = byWeek.get(weekNum) ?? []
            return (
              <section key={weekNum}>
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Week {weekNum}
                  </h4>
                  <button
                    onClick={() => openAddForWeek(weekNum)}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    + Add to week {weekNum}
                  </button>
                </div>
                {items.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-zinc-800 px-3 py-4 text-center text-xs text-muted-foreground">
                    No workouts yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {items.map((item) => (
                      <ProgramWorkoutRow key={item.id} workout={item} programId={program.id} />
                    ))}
                  </div>
                )}
              </section>
            )
          })}
        </div>
      )}

      <AddProgramWorkoutModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        programId={program.id}
        defaultWeek={defaultWeek}
        maxWeek={weeks}
      />
    </div>
  )
}
```

- [ ] **Step 2: Typecheck**

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/components/coaching/program-workouts/program-workouts-view.tsx
git commit -m "feat(web): add ProgramWorkoutsView orchestrator"
```

---

## Task 7: Wire ProgramTab to ProgramWorkoutsView

**Files:**
- Modify: `packages/web/src/components/coaching/tabs/program-tab.tsx`

- [ ] **Step 1: Replace the placeholder**

```typescript
import type { ClientDetail } from "@/lib/api/types"
import { ProgramWorkoutsView } from "../program-workouts/program-workouts-view"

export function ProgramTab({ detail }: { detail: ClientDetail }) {
  return <ProgramWorkoutsView detail={detail} />
}
```

- [ ] **Step 2: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/components/coaching/tabs/program-tab.tsx
git commit -m "feat(web): wire ProgramTab to real program workouts view"
```

---

## Task 8: Smoke + CHANGELOG + push

**Files:**
- Modify: `CHANGELOG.md`

- [ ] **Step 1: Full local check**

```bash
cd packages/web && pnpm exec tsc --noEmit && pnpm test && pnpm build
```
Expected: all clean, 89 tests pass, build succeeds.

- [ ] **Step 2: Update CHANGELOG**

In `CHANGELOG.md`'s `[Unreleased]` block, under `### Added`, append:

```markdown
- Program builder (MVP) inside the client detail Program tab: list of program workouts grouped by week, "+ Add workout" form (week/day/name/type), "+ week" to expand the program, delete workout, and "Edit exercises →" link to `/templates/$id/edit` for the underlying source workout.
```

- [ ] **Step 3: Commit + push**

```bash
git add CHANGELOG.md
git commit -m "chore: log program builder MVP in CHANGELOG"
git push origin feat/coaching-foundation
```

The push updates PR #1.

---

## Done

Coach can now build a real program for the client: add workouts by week + day, name + type, then use the existing template editor to add exercises with sets. Plan 5 (`/coaching/my-coach`) will let the client see and start them.

**Carry-forward (post-MVP polish):**
- Full calendar grid + drawer + drag-to-copy (deferred Plan 4-polish).
- Inline exercise editing (avoid bouncing to `/templates/$id/edit`).
- Filter coach's template list so program-workout-source templates don't clutter the standalone templates page.
- "Copy week to next week" bulk action.
