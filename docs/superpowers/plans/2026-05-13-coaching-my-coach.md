# Coaching — Client-Side My Coach Landing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development.

**Goal:** `/coaching/my-coach` — the client's landing page. Three states: (A) no coach + no pending invite — empty state; (B) pending invite(s) — accept/decline list; (C) active relationship — coach header, today's workout hero with Start button → starts a clone and drops into the live workout flow, this-week strip, recent activity list.

**Architecture:** New route under `_app/coaching/my-coach.tsx`. Data comes from the existing `GET /v1/coaching/my-coach` endpoint (built in Plan 1) plus the existing `useCoachingInvites().received` for invitee state. Start flow hits `POST /v1/coaching/program-workouts/:id/start` (Plan 1 endpoint, currently unwired) — returns a fresh `workouts` row with `status="in_progress"`, then navigates to `/workout/$id/live`. Updates `/coaching` index redirect to point active clients here (Plan 2 sent them to `/dashboard` as a placeholder).

**Tech Stack:** Same as Plans 2-4. New `Play`, `Sparkles`, `Calendar` icons; reuses `Dialog`, `Toast`, `RelativeTime`.

**Branch:** Continue on `feat/coaching-foundation`.

**Confirmed from inspection:**
- Plan 1's `/my-coach` endpoint returns `{ coach, coachClient, program, today, thisWeek, recentActivity }` (`coaching.ts` line 445-525).
- `today` is `null` if no program-workout matches today's day-of-week; otherwise a program-workout row augmented with `workoutType` and `exerciseCount`.
- `thisWeek` is an array of all program workouts whose `weekNumber` equals the current computed week, augmented same way.
- `recentActivity` is up to 5 most recent completed workouts (regardless of program link).
- `/workout/$id/live` route exists at `_app/workout.$id.live.tsx`.

---

## File Structure

**Web:**
- Modify: `src/lib/api/types.ts` — add `MyCoachTodayItem`, `MyCoachRecentItem`, `MyCoachResponse`; refine the `Services.coaching.getMyCoach` return type to be typed
- Modify: `src/lib/services.ts` — type `getMyCoach`; add `startProgramWorkout` on `programs`
- Modify: `src/lib/api/hooks/use-coaching-invites.ts` — already exports useCoachingInvites; no change
- Create: `src/lib/api/hooks/use-my-coach.ts` — query + startProgramWorkout mutation
- Modify: `src/lib/api/hooks/index.ts` + `src/lib/api/index.ts` — export `useMyCoach`
- Create: `src/components/coaching/client-side/coach-header.tsx`
- Create: `src/components/coaching/client-side/today-hero.tsx`
- Create: `src/components/coaching/client-side/week-strip.tsx`
- Create: `src/components/coaching/client-side/recent-activity-list.tsx`
- Create: `src/components/coaching/client-side/pending-invite-card.tsx`
- Create: `src/components/coaching/client-side/my-coach-states.tsx` (the state-A / state-B containers)
- Create: `src/routes/_app/coaching/my-coach.tsx`
- Modify: `src/routes/_app/coaching/index.tsx` — redirect active clients to `/coaching/my-coach` instead of `/dashboard`
- Modify: `CHANGELOG.md`

---

## Task 1: Types — MyCoachResponse + recent activity

**Files:**
- Modify: `packages/web/src/lib/api/types.ts`

- [ ] **Step 1: Append after `ProgramWorkoutsResponse`**

```typescript
export type MyCoachTodayItem = {
  id: string;
  programId: string;
  sourceWorkoutId: string | null;
  name: string;
  weekNumber: number;
  dayOfWeek: number;
  order: number;
  notes: string;
  workoutType: string;
  exerciseCount: number;
};

export type MyCoachRecentItem = {
  id: string;
  name: string;
  completedAt: string | null;
  programWorkoutId: string | null;
};

export type MyCoachResponse = {
  coach: { id: string; email: string; name: string | null };
  coachClient: CoachClientRow;
  program: ClientDetail["program"];
  today: MyCoachTodayItem | null;
  thisWeek: MyCoachTodayItem[];
  recentActivity: MyCoachRecentItem[];
};
```

- [ ] **Step 2: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/lib/api/types.ts
git commit -m "feat(web): add MyCoachResponse types"
```

---

## Task 2: Services — type getMyCoach + add startProgramWorkout

**Files:**
- Modify: `packages/web/src/lib/services.ts`

- [ ] **Step 1: Replace `getMyCoach` return type**

In `services.ts`, find the existing `getMyCoach` method on the `coaching` object. Replace its signature and body with:

```typescript
    async getMyCoach(): Promise<import("./api/types").MyCoachResponse | null> {
      try {
        return await apiFetch<import("./api/types").MyCoachResponse>("/v1/coaching/my-coach")
      } catch (e: any) {
        if (e?.status === 404) return null
        throw e
      }
    },
```

(The behavior is identical to before — just the return type is real now.)

- [ ] **Step 2: Add `startProgramWorkout` to the `programs` block**

Inside the `programs` object, after `expandProgram`, add:

```typescript
    async startProgramWorkout(id: string): Promise<{ workout: { id: string; status: string } }> {
      return apiFetch(`/v1/coaching/program-workouts/${id}/start`, { method: "POST" })
    },
```

- [ ] **Step 3: Typecheck**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add packages/web/src/lib/services.ts
git commit -m "feat(web): type getMyCoach + add startProgramWorkout"
```

---

## Task 3: useMyCoach hook

**Files:**
- Create: `packages/web/src/lib/api/hooks/use-my-coach.ts`
- Modify: `packages/web/src/lib/api/hooks/index.ts`
- Modify: `packages/web/src/lib/api/index.ts`

- [ ] **Step 1: Create the hook**

```typescript
// packages/web/src/lib/api/hooks/use-my-coach.ts
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { queryKeys } from "../keys"
import { api } from "../client"
import type { MyCoachResponse } from "../types"

export function useMyCoach() {
  const queryClient = useQueryClient()

  const query = useQuery<MyCoachResponse | null>({
    queryKey: queryKeys.coaching.myCoach,
    queryFn: () => api.coaching.getMyCoach(),
  })

  const startWorkout = useMutation<{ workout: { id: string; status: string } }, Error, string>({
    mutationFn: (programWorkoutId: string) => api.programs.startProgramWorkout(programWorkoutId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.coaching.myCoach })
      queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all })
    },
  })

  return {
    data: query.data ?? null,
    isLoading: query.isLoading,
    error: query.error,
    startWorkout,
  }
}
```

- [ ] **Step 2: Wire exports**

In `packages/web/src/lib/api/hooks/index.ts`, add:

```typescript
export { useMyCoach } from "./use-my-coach";
```

In `packages/web/src/lib/api/index.ts`, add `useMyCoach,` to the import block from `./hooks` (insert after `useProgramWorkouts`).

- [ ] **Step 3: Typecheck**

- [ ] **Step 4: Commit**

```bash
git add packages/web/src/lib/api/hooks/use-my-coach.ts packages/web/src/lib/api/hooks/index.ts packages/web/src/lib/api/index.ts
git commit -m "feat(web): add useMyCoach hook"
```

---

## Task 4: CoachHeader component

**Files:**
- Create: `packages/web/src/components/coaching/client-side/coach-header.tsx`

```typescript
import { MessageSquare } from "lucide-react"
import type { MyCoachResponse } from "@/lib/api/types"

function initials(name: string | null, email: string): string {
  const src = name?.trim() || email
  return src.split(/\s+|@/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toUpperCase()).join("")
}

export function CoachHeader({ coach }: { coach: MyCoachResponse["coach"] }) {
  return (
    <div className="flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/20 text-base font-semibold text-primary">
          {initials(coach.name, coach.email)}
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Your coach</p>
          <p className="font-semibold text-zinc-100">{coach.name ?? coach.email}</p>
        </div>
      </div>
      <button
        disabled
        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-400 opacity-50"
        title="Messaging coming soon"
      >
        <MessageSquare className="h-4 w-4" /> Message
      </button>
    </div>
  )
}
```

Commit:
```bash
git add packages/web/src/components/coaching/client-side/coach-header.tsx
git commit -m "feat(web): add CoachHeader for client landing"
```

---

## Task 5: TodayHero component

**Files:**
- Create: `packages/web/src/components/coaching/client-side/today-hero.tsx`

```typescript
import { useNavigate } from "@tanstack/react-router"
import { Play, Loader2, Calendar, Coffee, AlertTriangle, StickyNote } from "lucide-react"
import type { MyCoachResponse } from "@/lib/api/types"
import { useMyCoach } from "@/lib/api"
import { useToast } from "@/components/ui/toast"

const TYPE_ACCENT: Record<string, string> = {
  strength: "from-blue-600/30 to-blue-900/10 border-blue-700/40",
  cardio: "from-emerald-600/30 to-emerald-900/10 border-emerald-700/40",
  mobility: "from-purple-600/30 to-purple-900/10 border-purple-700/40",
  conditioning: "from-orange-600/30 to-orange-900/10 border-orange-700/40",
  other: "from-zinc-600/30 to-zinc-900/10 border-zinc-700/40",
}

const TYPE_BADGE: Record<string, string> = {
  strength: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  cardio: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  mobility: "bg-purple-500/15 text-purple-300 border-purple-500/30",
  conditioning: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  other: "bg-zinc-500/15 text-zinc-300 border-zinc-500/30",
}

export function TodayHero({ data }: { data: MyCoachResponse }) {
  const { startWorkout } = useMyCoach()
  const { toast } = useToast()
  const navigate = useNavigate()
  const today = data.today

  if (!today) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/50 p-6 text-center">
        <Coffee className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
        <p className="text-sm font-medium text-zinc-200">Rest day</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Nothing planned for today. Recover well.
        </p>
      </div>
    )
  }

  const accent = TYPE_ACCENT[today.workoutType] ?? TYPE_ACCENT.other
  const badge = TYPE_BADGE[today.workoutType] ?? TYPE_BADGE.other

  function handleStart() {
    startWorkout.mutate(today!.id, {
      onSuccess: ({ workout }) => {
        navigate({ to: "/workout/$id/live", params: { id: workout.id } })
      },
      onError: (e) => toast(`Could not start: ${e.message}`, "error"),
    })
  }

  return (
    <div className={`rounded-2xl border bg-gradient-to-br p-6 ${accent}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
            <Calendar className="h-3.5 w-3.5" /> Today · Week {today.weekNumber}
          </p>
          <h2 className="mt-1 text-2xl font-bold text-zinc-50">{today.name}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wide ${badge}`}>
              {today.workoutType}
            </span>
            <span className="text-xs text-muted-foreground">
              {today.exerciseCount} exercise{today.exerciseCount === 1 ? "" : "s"}
            </span>
          </div>
        </div>
        <button
          onClick={handleStart}
          disabled={startWorkout.isPending}
          className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-zinc-900 transition-colors hover:bg-zinc-100 disabled:opacity-60"
        >
          {startWorkout.isPending ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Play className="h-5 w-5 fill-zinc-900" />
          )}
          Start
        </button>
      </div>

      {today.notes ? (
        <div className="mt-4 rounded-lg border border-amber-700/40 bg-amber-950/30 p-3">
          <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-amber-300/80">
            <StickyNote className="h-3 w-3" /> Note from coach
          </p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-amber-100">{today.notes}</p>
        </div>
      ) : null}

      {startWorkout.error ? (
        <div className="mt-3 flex items-center gap-2 text-xs text-red-300">
          <AlertTriangle className="h-3 w-3" />
          <span>{startWorkout.error.message}</span>
        </div>
      ) : null}
    </div>
  )
}
```

Commit:
```bash
git add packages/web/src/components/coaching/client-side/today-hero.tsx
git commit -m "feat(web): add TodayHero with Start button"
```

---

## Task 6: WeekStrip component

**Files:**
- Create: `packages/web/src/components/coaching/client-side/week-strip.tsx`

```typescript
import type { MyCoachResponse } from "@/lib/api/types"

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

const TYPE_COLOR: Record<string, string> = {
  strength: "bg-blue-500",
  cardio: "bg-emerald-500",
  mobility: "bg-purple-500",
  conditioning: "bg-orange-500",
  other: "bg-zinc-500",
}

export function WeekStrip({ data }: { data: MyCoachResponse }) {
  const todayDow = new Date().getUTCDay()
  // Index this week's workouts by dayOfWeek
  const byDay = new Map<number, MyCoachResponse["thisWeek"][number]>()
  for (const w of data.thisWeek) {
    if (!byDay.has(w.dayOfWeek)) byDay.set(w.dayOfWeek, w)
  }

  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">This week</h3>
      <div className="grid grid-cols-7 gap-1.5">
        {DAYS.map((label, dow) => {
          const workout = byDay.get(dow)
          const isToday = dow === todayDow
          return (
            <div
              key={label}
              className={`rounded-lg border p-2 text-center ${
                isToday
                  ? "border-primary bg-primary/5"
                  : workout
                    ? "border-zinc-700 bg-zinc-900/60"
                    : "border-dashed border-zinc-800 bg-zinc-950/30"
              }`}
            >
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
              {workout ? (
                <>
                  <p className="mt-1 truncate text-[11px] font-medium text-zinc-100">{workout.name}</p>
                  <div className={`mx-auto mt-1 h-1.5 w-6 rounded-full ${TYPE_COLOR[workout.workoutType] ?? TYPE_COLOR.other}`} />
                </>
              ) : (
                <p className="mt-1 text-[10px] text-muted-foreground/60">—</p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
```

Commit:
```bash
git add packages/web/src/components/coaching/client-side/week-strip.tsx
git commit -m "feat(web): add WeekStrip"
```

---

## Task 7: RecentActivityList component

**Files:**
- Create: `packages/web/src/components/coaching/client-side/recent-activity-list.tsx`

```typescript
import { Link } from "@tanstack/react-router"
import { ChevronRight, Activity } from "lucide-react"
import type { MyCoachResponse } from "@/lib/api/types"
import { RelativeTime } from "../shared/relative-time"

export function RecentActivityList({ items }: { items: MyCoachResponse["recentActivity"] }) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Recent activity</h3>
      {items.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-zinc-800 py-8 text-center">
          <Activity className="mb-2 h-8 w-8 text-muted-foreground/30" />
          <p className="text-xs text-muted-foreground">No completed workouts yet.</p>
        </div>
      ) : (
        <ul className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900/40">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                to="/workout/$id"
                params={{ id: item.id }}
                className="group flex items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-zinc-100 group-hover:text-primary">{item.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    <RelativeTime value={item.completedAt} />
                    {item.programWorkoutId ? " · from your program" : ""}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
```

Commit:
```bash
git add packages/web/src/components/coaching/client-side/recent-activity-list.tsx
git commit -m "feat(web): add RecentActivityList"
```

---

## Task 8: PendingInviteCard (client side)

**Files:**
- Create: `packages/web/src/components/coaching/client-side/pending-invite-card.tsx`

```typescript
import { useNavigate } from "@tanstack/react-router"
import { Mail, Loader2 } from "lucide-react"
import type { Invite } from "@/lib/api/types"
import { useClaimInvite, usePublicInvite } from "@/lib/api"
import { useToast } from "@/components/ui/toast"

export function PendingInviteCard({ invite }: { invite: Invite }) {
  const lookup = usePublicInvite(invite.token)
  const claim = useClaimInvite()
  const { toast } = useToast()
  const navigate = useNavigate()

  function handleAccept() {
    claim.mutate(invite.token, {
      onSuccess: () => {
        toast("Coaching relationship accepted", "success")
        // useClaimInvite already invalidates coaching queries → my-coach refetches.
        navigate({ to: "/coaching/my-coach" })
      },
      onError: (e) => toast(`Could not accept: ${e.message}`, "error"),
    })
  }

  const coachName = lookup.data?.coach?.name ?? lookup.data?.coach?.email ?? "A coach"

  return (
    <div className="rounded-2xl border border-amber-500/40 bg-amber-500/5 p-4">
      <div className="flex items-start gap-3">
        <Mail className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
        <div className="flex-1">
          <p className="font-semibold text-zinc-100">{coachName} wants to coach you</p>
          {invite.message ? (
            <p className="mt-1 line-clamp-2 text-xs italic text-zinc-400">“{invite.message}”</p>
          ) : null}
        </div>
      </div>
      <div className="mt-3 flex justify-end">
        <button
          onClick={handleAccept}
          disabled={claim.isPending || lookup.isLoading}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          {claim.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Accept
        </button>
      </div>
    </div>
  )
}
```

Commit:
```bash
git add packages/web/src/components/coaching/client-side/pending-invite-card.tsx
git commit -m "feat(web): add client-side PendingInviteCard"
```

---

## Task 9: my-coach route

**Files:**
- Create: `packages/web/src/routes/_app/coaching/my-coach.tsx`

```typescript
import { createFileRoute, Link } from "@tanstack/react-router"
import { Users } from "lucide-react"
import { useMyCoach, useCoachingInvites } from "@/lib/api"
import { CoachHeader } from "@/components/coaching/client-side/coach-header"
import { TodayHero } from "@/components/coaching/client-side/today-hero"
import { WeekStrip } from "@/components/coaching/client-side/week-strip"
import { RecentActivityList } from "@/components/coaching/client-side/recent-activity-list"
import { PendingInviteCard } from "@/components/coaching/client-side/pending-invite-card"

export const Route = createFileRoute("/_app/coaching/my-coach")({
  component: MyCoachPage,
})

function MyCoachPage() {
  const myCoach = useMyCoach()
  const { received } = useCoachingInvites()

  if (myCoach.isLoading) {
    return (
      <div className="flex justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  const pendingInvites = received.filter((i) => i.claimedAt == null && new Date(i.expiresAt) > new Date())

  // State B: pending invite(s), no active coaching relationship
  if (!myCoach.data && pendingInvites.length > 0) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 p-4 md:p-6">
        <h1 className="text-2xl font-bold">Coaching invites</h1>
        <p className="text-sm text-muted-foreground">You've been invited to be coached.</p>
        <div className="space-y-3">
          {pendingInvites.map((inv) => (
            <PendingInviteCard key={inv.id} invite={inv} />
          ))}
        </div>
      </div>
    )
  }

  // State A: no coach, no pending invite
  if (!myCoach.data) {
    return (
      <div className="mx-auto max-w-xl p-6 text-center">
        <Users className="mx-auto mb-3 h-10 w-10 text-muted-foreground/30" />
        <h1 className="text-xl font-semibold">No coach yet</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Have a coach? They'll send you an invite link — open it to accept.
        </p>
        <Link
          to="/dashboard"
          className="mt-4 inline-flex items-center rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
        >
          Back to dashboard
        </Link>
      </div>
    )
  }

  // State C: active relationship
  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 md:p-6">
      <CoachHeader coach={myCoach.data.coach} />
      <TodayHero data={myCoach.data} />
      <WeekStrip data={myCoach.data} />
      <RecentActivityList items={myCoach.data.recentActivity} />
    </div>
  )
}
```

Then regenerate the route tree:

```bash
cd packages/web && pnpm dev
```

Wait for ready, `Ctrl+C`. Verify routeTree.gen.ts references `/_app/coaching/my-coach`:

```bash
grep -c "my-coach\|CoachingMyCoachRoute" packages/web/src/routeTree.gen.ts
```

- [ ] **Typecheck:**

```bash
cd packages/web && pnpm exec tsc --noEmit
```

- [ ] **Commit:**

```bash
git add packages/web/src/routes/_app/coaching/my-coach.tsx packages/web/src/routeTree.gen.ts
git commit -m "feat(web): add /coaching/my-coach client landing route"
```

---

## Task 10: Repoint /coaching index for clients

**Files:**
- Modify: `packages/web/src/routes/_app/coaching/index.tsx`

- [ ] **Step 1: Change the client redirect target**

Find the line:

```typescript
  if (isClient) return <Navigate to="/dashboard" />
```

Replace with:

```typescript
  if (isClient) return <Navigate to="/coaching/my-coach" />
```

- [ ] **Step 2: Typecheck**

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/routes/_app/coaching/index.tsx
git commit -m "feat(web): redirect active clients to /coaching/my-coach"
```

---

## Task 11: Smoke + CHANGELOG + push

- [ ] **Step 1: Full local check**

```bash
cd packages/web && pnpm exec tsc --noEmit && pnpm test && pnpm build
cd packages/api && pnpm exec tsc --noEmit && pnpm test
```

All clean.

- [ ] **Step 2: CHANGELOG**

In `[Unreleased]` → `### Added`, append:

```markdown
- `/coaching/my-coach` — client landing page with three states: empty (no coach), pending invites (accept/decline), or active relationship (coach header + today's hero with Start button + this-week strip + recent activity). Start launches the existing live-workout flow on a fresh clone of the program's source template.
- Updated `/coaching` redirect: active clients now land on `/coaching/my-coach` (Plan 2 sent them to `/dashboard` as a placeholder).
```

- [ ] **Step 3: Commit + push**

```bash
git add CHANGELOG.md
git commit -m "chore: log /coaching/my-coach client landing in CHANGELOG"
git push origin feat/coaching-foundation
```

---

## Done

The feature is now end-to-end usable in the UI:

1. Coach invites client (Plan 2).
2. Client accepts via public link (Plan 2).
3. Coach opens client detail (Plan 3) → adds program workouts (Plan 4-MVP) → manages exercises via the existing templates editor.
4. Client visits `/coaching/my-coach` → sees today's workout → taps Start → drops into the live workout flow with a fresh clone.
5. Coach reviews client's history with deviation summaries (Plan 3 History tab).

**Carry-forward (post-MVP polish):**
- Full calendar (Plan 4-polish): drawer-based builder with three views, drag-to-copy.
- Read-only program view for clients (link from `/coaching/my-coach`).
- Real messaging UI (currently a disabled button).
- Email integration (currently `console.log` stub).
- Inline exercise editing on program workouts (avoid bouncing to `/templates/$id/edit`).
