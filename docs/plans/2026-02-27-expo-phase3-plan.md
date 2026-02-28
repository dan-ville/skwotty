# Expo Phase 3: Live Workout

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build the live workout tracking screen — the core feature of the app.

**Architecture:** Full-screen workout view with exercise cards, inline set editing, autosave on every change, rest timer, previous workout overlay, and workout completion with PR detection.

---

## Task 15: useWorkout Hook + usePreviousExercise

Single workout detail hook with all mutations.

**Files:**
- `packages/mobile/hooks/use-workout.ts`
- `packages/mobile/hooks/use-previous-exercise.ts`
- Update `packages/mobile/hooks/index.ts`

### use-workout.ts

Fetches a single workout by ID and provides mutations for all sub-resources:

```typescript
export function useWorkout(id: string, options?: {
  onComplete?: () => void
  onError?: (action: string, err: Error) => void
}) {
  // Query: services.workouts.getById(userId, id)
  // Key: queryKeys.workouts.detail(id)

  // Mutations (all with optimistic updates):
  // - updateSet({ exerciseId, setId, data })
  // - addSet({ exerciseId })
  // - deleteSet({ exerciseId, setId })
  // - addExercise({ exerciseId })
  // - removeExercise(exerciseId)
  // - reorderExercises(exerciseIds[])
  // - updateExerciseSettings({ exerciseId, data })
  // - complete() → status: "completed"
  // - cancel() → deletes workout

  return { data, isLoading, error, ...mutations }
}
```

### use-previous-exercise.ts

```typescript
export function usePreviousExercise(exerciseId: string) {
  // Query: services.workouts.getPreviousSets(userId, { exerciseId })
  // Key: queryKeys.workouts.previousExercise(exerciseId)
  return { data: previousSets[], isLoading }
}
```

---

## Task 16: Timer Hooks

**Files:**
- `packages/mobile/hooks/use-timer.ts`
- `packages/mobile/hooks/use-rest-timer.ts`

### use-timer.ts

Elapsed workout timer:
```typescript
export function useTimer(isRunning: boolean, initialSeconds: number = 0) {
  // Increments every 1000ms when isRunning
  return { seconds }
}
```

### use-rest-timer.ts

Countdown rest timer:
```typescript
export function useRestTimer(defaultSeconds: number = 90) {
  // Countdown from restSeconds to 0
  // Auto-stops when reaches 0
  // startRest(seconds?) initiates
  // skipRest() stops immediately
  return { restSeconds, isResting, startRest, skipRest }
}
```

---

## Task 17: Live Workout Screen + Exercise Card

**Files:**
- `packages/mobile/app/workout/[id]/live.tsx`
- `packages/mobile/components/workout/live-exercise-card.tsx`
- `packages/mobile/components/workout/live-set-row.tsx`
- `packages/mobile/components/workout/rest-timer-banner.tsx`
- `packages/mobile/components/workout/exercise-picker-modal.tsx`

### Screen Layout

```
[Sticky Header]
  [Back] [Workout Name] [Timer: 00:45:30] [Finish]

[Rest Timer Banner] (visible when resting)
  [icon] Rest  01:30  [Skip]

[ScrollView / FlatList]
  [LiveExerciseCard per exercise]
    [Exercise name + equipment]
    [Column headers: Set | Prev | Weight | Reps | ✓]
    [LiveSetRow per set]
      [Set# | PrevButton | Weight input | Reps input | Complete checkbox]
    [+ Add Set button]
    [Exercise settings: rest time, notes]

[Bottom Action Bar]
  [Add Exercise] [Cancel Workout]
```

### LiveExerciseCard

- Exercise header: name, equipment, completion count (e.g., "2/3 sets")
- Collapsible body
- Set rows with inline editing
- Previous set data as tappable fill button
- Add Set button at bottom
- Remove exercise (long press or trash icon)

### LiveSetRow

- Set number label
- Previous data button (tappable, fills weight/reps from previous workout)
- Weight TextInput (numeric, onBlur → updateSet mutation)
- Reps TextInput (numeric, onBlur → updateSet mutation)
- Complete checkbox (Pressable, toggles completed, triggers rest timer)
- Row highlights green when completed
- Haptic feedback on complete (expo-haptics medium impact)

### Rest Timer Banner

- Sticky/fixed above content when active
- Shows countdown MM:SS
- Skip button
- Haptic notification pattern when timer ends

### Exercise Picker Modal

- Full-screen modal with exercise list
- Search bar
- Category filter
- Select exercise → calls addExercise mutation
- Also allow creating new exercise inline

---

## Task 18: Workout Completion + Finish Modal

**Files:**
- `packages/mobile/components/workout/finish-workout-modal.tsx`
- `packages/mobile/components/workout/cancel-workout-modal.tsx`

### Finish Workout Modal

- Trophy icon
- Workout summary: duration, total sets completed, total volume
- "Finish Workout" button → complete mutation → navigate back to dashboard
- Cancel button to keep going

### Cancel Workout Modal

- Warning icon
- "This will permanently delete this workout"
- "Keep Going" / "Cancel Workout" buttons

### Navigation after completion

- On complete → navigate to dashboard (or workout detail when Phase 4 is done)
- On cancel → navigate to dashboard
- Haptic success pattern on PR achievement

---

## Task 19: Wire Up Navigation

**Files:**
- Update `packages/mobile/app/(tabs)/index.tsx` (dashboard Start Workout → navigates to live)
- Update `packages/mobile/components/templates/template-card.tsx` (Start from template → navigates to live)
- Create `packages/mobile/app/workout/[id]/live.tsx` route (if not already)

Navigation flow:
1. Dashboard "Start Workout" → create workout → navigate to `/workout/[id]/live`
2. Template "Start Workout" → create from template → navigate to `/workout/[id]/live`
3. Live workout "Finish" → complete → navigate back
4. Live workout "Cancel" → delete → navigate back

---

## Commit Strategy

1. `feat(mobile): add useWorkout hook with all mutations and usePreviousExercise`
2. `feat(mobile): add timer and rest timer hooks`
3. `feat(mobile): add live workout screen with exercise cards and set tracking`
4. `feat(mobile): add workout completion and cancel modals with navigation`
