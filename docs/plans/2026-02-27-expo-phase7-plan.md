# Expo Phase 7: Coaching & Programs

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add coaching relationship management and training program features to the mobile app. Coaches can manage clients and assign multi-week programs; clients can view assigned programs and start workouts from them.

**Architecture:** Core services (`createCoachingService`, `createProgramService`) are already built and exposed via `getServices()`. Query keys exist. Follow the same hook + screen pattern established in Phases 2-4. Note: mobile coaching invites are limited since there's no email sending — invites work via the sync server when connected.

---

## Task 30: Coaching Hooks + Client Management Screen

**Files:**
- Create `packages/mobile/hooks/use-coaching.ts`
- Create `packages/mobile/app/coaching.tsx`
- Create `packages/mobile/components/coaching/client-card.tsx`
- Create `packages/mobile/components/coaching/invite-card.tsx`
- Create `packages/mobile/components/coaching/invite-client-modal.tsx`
- Update `packages/mobile/app/(tabs)/settings.tsx` (add Coaching navigation row)

### use-coaching.ts

```typescript
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { useUserId } from "../lib/user-context"
import { getServices } from "../lib/services"
import { queryKeys } from "../lib/query-keys"

export function useCoaching() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  const { coaching } = getServices()

  const clients = useQuery({
    queryKey: queryKeys.coaching.clients,
    queryFn: () => coaching.listClients(userId),
  })

  const invites = useQuery({
    queryKey: queryKeys.coaching.invites,
    queryFn: () => coaching.listInvites(userId),
  })

  const invite = useMutation({
    mutationFn: (email: string) => coaching.inviteClient(userId, { email }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.coaching.clients })
      queryClient.invalidateQueries({ queryKey: queryKeys.coaching.invites })
    },
  })

  const accept = useMutation({
    mutationFn: (inviteId: string) => coaching.acceptInvite(userId, inviteId),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.coaching.clients })
      queryClient.invalidateQueries({ queryKey: queryKeys.coaching.invites })
    },
  })

  const decline = useMutation({
    mutationFn: (inviteId: string) => coaching.declineInvite(userId, inviteId),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.coaching.invites })
    },
  })

  return {
    clients: clients.data ?? [],
    invites: invites.data ?? { sent: [], received: [] },
    isLoading: clients.isLoading || invites.isLoading,
    invite,
    accept,
    decline,
  }
}
```

### coaching.tsx (stack screen, not a tab)

Layout:
```
[Stack.Screen title="Coaching"]

[Section: Received Invites] (if any pending received)
  [InviteCard per invite — Accept / Decline buttons]

[Section: My Clients]
  if no clients:
    [Empty state: "No clients yet"]
  else:
    [ClientCard per client — name, email, accepted date]

[Section: Sent Invites] (if any)
  [InviteCard per sent invite — status badge]

[FAB: Invite Client] → opens InviteClientModal
```

### client-card.tsx

Simple card showing:
- Client name
- Client email
- "Accepted" badge with date
- Tap → could navigate to client's program list (future enhancement)

### invite-card.tsx

Card showing:
- Person name/email
- Status badge (pending/accepted/declined)
- For received: Accept and Decline buttons
- For sent: status only

### invite-client-modal.tsx

Modal with:
- Email input
- "Send Invite" button
- Loading/error state
- Note: "Invites are sent when connected to sync server"

### settings.tsx update

Add a "Coaching" row in settings (between Health and About):
```tsx
<Pressable onPress={() => router.push("/coaching")} ...>
  <Users icon />
  <Text>Coaching</Text>
  <Text>Manage clients and invites</Text>
</Pressable>
```

---

## Task 31: Program Hooks + List Screen

**Files:**
- Create `packages/mobile/hooks/use-programs.ts`
- Create `packages/mobile/hooks/use-program.ts`
- Create `packages/mobile/app/programs/index.tsx`
- Create `packages/mobile/components/programs/program-card.tsx`
- Update `packages/mobile/app/(tabs)/settings.tsx` (add Programs navigation row)

### use-programs.ts

```typescript
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { useUserId } from "../lib/user-context"
import { getServices } from "../lib/services"
import { queryKeys } from "../lib/query-keys"

export function usePrograms() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  const { programs } = getServices()

  const query = useQuery({
    queryKey: queryKeys.programs.all,
    queryFn: () => programs.list(userId),
  })

  const create = useMutation({
    mutationFn: (input: any) => programs.create(userId, input),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.programs.all })
    },
  })

  const remove = useMutation({
    mutationFn: (id: string) => programs.delete(userId, id),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.programs.all })
    },
  })

  return {
    data: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    create,
    remove,
  }
}
```

### use-program.ts

```typescript
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { useUserId } from "../lib/user-context"
import { getServices } from "../lib/services"
import { queryKeys } from "../lib/query-keys"

export function useProgram(id: string) {
  const userId = useUserId()
  const queryClient = useQueryClient()
  const { programs } = getServices()

  const query = useQuery({
    queryKey: queryKeys.programs.detail(id),
    queryFn: () => programs.getById(userId, id),
  })

  const update = useMutation({
    mutationFn: (input: any) => programs.update(userId, id, input),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.programs.detail(id) })
      queryClient.invalidateQueries({ queryKey: queryKeys.programs.all })
    },
  })

  const startWorkout = useMutation({
    mutationFn: (programWorkoutId: string) =>
      programs.startWorkout(userId, id, { programWorkoutId }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.programs.detail(id) })
      queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all })
    },
  })

  return {
    data: query.data,
    isLoading: query.isLoading,
    error: query.error,
    update,
    startWorkout,
  }
}
```

### programs/index.tsx

Program list screen:
```
[Stack.Screen title="Programs"]

[FlatList of programs]
  [ProgramCard per program]
    - Program name
    - Status badge (draft/active/completed)
    - Duration: "4 weeks"
    - Client name (if assigned)
    - Workout count
    - Tap → navigate to program detail

[Empty state if no programs]
```

### program-card.tsx

Card showing:
- Program name (bold)
- Status badge with color (draft=gray, active=green, completed=blue)
- "X weeks · Y workouts" subtitle
- Client name if assigned
- Start date

### settings.tsx update

Add a "Programs" row below Coaching:
```tsx
<Pressable onPress={() => router.push("/programs")} ...>
  <Calendar icon />
  <Text>Programs</Text>
  <Text>Training programs and schedules</Text>
</Pressable>
```

---

## Task 32: Program Detail + Calendar View

**Files:**
- Create `packages/mobile/app/programs/[id].tsx`
- Create `packages/mobile/components/programs/program-week.tsx`
- Create `packages/mobile/components/programs/program-workout-card.tsx`

### programs/[id].tsx

Program detail screen with weekly view:

```
[Stack.Screen title=program.name]

[Header Card]
  - Program name, description
  - Status badge
  - Coach / Client info
  - Date range: "Mar 1 - Mar 28"

[Week tabs or scroll: Week 1 | Week 2 | Week 3 | Week 4]

[Selected week content]
  [ProgramWeek component]
    Days of the week with assigned workouts:
    [Mon] Chest & Triceps → [Start] button
    [Tue] Rest day (empty)
    [Wed] Back & Biceps → [Start] button
    ...

    Each workout shows:
    - Workout name
    - Source template exercises (preview)
    - "Start Workout" button → startWorkout mutation → navigate to /workout/[id]/live
    - If already completed this cycle: "Completed ✓" badge
```

### program-week.tsx

Renders a single week's workouts grouped by day:

```typescript
interface Props {
  weekNumber: number
  workouts: ProgramWorkout[]
  onStartWorkout: (programWorkoutId: string) => void
}
```

Days of the week as rows (Mon-Sun). For each day, show the assigned workout(s) or "Rest" if empty.

### program-workout-card.tsx

Single workout within a program week:
- Workout name
- Exercise list preview (first 3 exercise names)
- "Start Workout" Pressable → calls onStartWorkout
- If linked completed workout exists: green "Completed" badge instead of Start button

---

## Commit Strategy

1. `feat(mobile): add coaching hooks, client management, and invite flow`
2. `feat(mobile): add program hooks and program list screen`
3. `feat(mobile): add program detail screen with weekly calendar view`
