# Skwotty Mobile App — Agent Reference Guide

> This document is a comprehensive reference for AI agents continuing development on the Skwotty Expo mobile app. It covers architecture, file inventory, patterns, known issues, and next steps.

## Table of Contents

1. [Project Overview](#project-overview)
2. [Architecture](#architecture)
3. [File Inventory](#file-inventory)
4. [Key Patterns](#key-patterns)
5. [Implementation History](#implementation-history)
6. [Known Issues & Limitations](#known-issues--limitations)
7. [Continuing Development](#continuing-development)

---

## Project Overview

Skwotty is a full-stack exercise tracker. The mobile app is an **Expo React Native** app that shares business logic with the web app via the `@skwotty/core` package. It's a **local-first** app — all data lives in an on-device SQLite database with optional cloud sync.

### Monorepo Structure

```
skwotty/
├── packages/core/       # Shared business logic, DTOs, services, sync
├── packages/web/        # Next.js web app
├── packages/mobile/     # Expo React Native app (this doc)
└── packages/sync/       # Cloudflare Workers sync server
```

### Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Expo SDK 52, React Native 0.76 |
| Navigation | Expo Router 4 (file-based routing) |
| Styling | NativeWind 4 (Tailwind CSS for RN) |
| Database | expo-sqlite 15 via AsyncDatabase interface |
| State | TanStack Query 5 |
| Charts | Victory Native 41 |
| Icons | lucide-react-native |
| Auth/Storage | expo-secure-store |
| Notifications | expo-notifications |
| Photos | expo-image-picker + expo-file-system |
| Build/Deploy | EAS Build + EAS Submit + EAS Update |

---

## Architecture

### Data Flow

```
User Action → React Component → TanStack Query Hook → Service Layer → SQLite
                                       ↓
                              Optimistic Update (cache)
                                       ↓
                              Sync Change Recorded (_sync_log)
                                       ↓
                              SyncClient pushes to server (if connected)
```

### Provider Stack (app/_layout.tsx)

```tsx
<QueryClientProvider>
  <UserIdProvider>      {/* Device user ID from SecureStore */}
    <SyncProvider>      {/* Optional cloud sync client */}
      <Stack />         {/* Expo Router navigation */}
    </SyncProvider>
  </UserIdProvider>
</QueryClientProvider>
```

### Core Package Integration

The mobile app does NOT reimplement business logic. Instead:

1. `@skwotty/core` defines an `AsyncDatabase` interface
2. `packages/mobile/lib/database.ts` implements it using `expo-sqlite`
3. `packages/mobile/lib/services.ts` creates service instances from core factories
4. Services are consumed by TanStack Query hooks in `packages/mobile/hooks/`

```typescript
// lib/database.ts — Adapter
import * as SQLite from "expo-sqlite"
const db = SQLite.openDatabaseSync("skwotty.db")
// Wraps db.getAllAsync / db.runAsync into AsyncDatabase interface

// lib/services.ts — Service factory
import { createWorkoutService, createExerciseService, ... } from "@skwotty/core"
export function getServices(db: AsyncDatabase) {
  return {
    workouts: createWorkoutService(db),
    exercises: createExerciseService(db),
    // ... all 7 services
  }
}
```

### Database

- **Engine**: expo-sqlite (SQLite on device)
- **Schema**: 13 tables defined in `@skwotty/core` migrations
- **User ID**: Generated UUID per device, stored in SecureStore
- **Key tables**: users, exercises, workouts, workout_exercises, workout_sets, personal_records, programs, program_workouts, coaching_invites, coach_clients, media, _sync_log

Templates are stored as workouts with `status="template"` — there is no separate templates table.

### Sync System

Sync is opt-in. When a user connects to a sync server:

1. `SyncClient` (from `@skwotty/core`) creates a `_sync_log` table
2. Service mutation wrappers call `maybeRecordSyncChange()` after each write
3. Every 60 seconds, the client pushes unsynced rows to the server
4. Then pulls remote changes and applies them via `INSERT OR REPLACE`
5. Conflict resolution: last-write-wins with column name validation

---

## File Inventory

### App Routes (`app/`)

| File | Screen | Description |
|------|--------|-------------|
| `_layout.tsx` | Root | DB init, providers, error fallback |
| `+not-found.tsx` | 404 | Not-found fallback with "Go Home" button |
| `(tabs)/_layout.tsx` | Tab Bar | 5 tabs: Dashboard, Exercises, Templates, Analytics, Settings |
| `(tabs)/+error.tsx` | Error | Tab-level error boundary |
| `(tabs)/index.tsx` | Dashboard | Stats cards, quick actions, recent workouts |
| `(tabs)/exercises.tsx` | Exercises | List, search, filter, create custom |
| `(tabs)/templates.tsx` | Templates | List, start workout, delete |
| `(tabs)/analytics.tsx` | Analytics | Volume chart, frequency, muscle dist, PRs |
| `(tabs)/settings.tsx` | Settings | Sync, reminders, photos, health, coaching, programs |
| `workout/[id]/live.tsx` | Live Workout | Timer, exercise cards, sets, rest timer |
| `workout/[id]/index.tsx` | Workout Detail | Read-only summary of completed workout |
| `workout/history.tsx` | History | Paginated workout history list |
| `photos.tsx` | Photos | Progress photo gallery + capture FAB |
| `coaching.tsx` | Coaching | Client management, invites |
| `programs/index.tsx` | Programs | Program list |
| `programs/[id].tsx` | Program Detail | Weekly calendar with workout cards |

### Hooks (`hooks/`)

| File | Hook | Purpose |
|------|------|---------|
| `use-workouts.ts` | `useWorkouts` | List workouts, create mutation |
| `use-workout.ts` | `useWorkout` | Single workout + all sub-resource mutations |
| `use-exercises.ts` | `useExercises` | List/filter, create, delete |
| `use-templates.ts` | `useTemplates` | List, start from template, delete |
| `use-programs.ts` | `usePrograms` | List programs |
| `use-program.ts` | `useProgram` | Single program detail + start workout |
| `use-previous-exercise.ts` | `usePreviousExercise` | Previous session data for overlay |
| `use-analytics.ts` | `useAnalytics` | Dashboard analytics data |
| `use-user.ts` | `useUser` | User settings |
| `use-coaching.ts` | `useCoaching` | Clients, invites, invite/accept/decline |
| `use-progress-photos.ts` | `useProgressPhotos` | Photo list, add, remove |
| `use-timer.ts` | `useTimer` | Workout elapsed timer |
| `use-rest-timer.ts` | `useRestTimer` | Rest interval timer with notifications |

### Library (`lib/`)

| File | Purpose |
|------|---------|
| `database.ts` | expo-sqlite AsyncDatabase adapter + DB initialization |
| `services.ts` | Service factory with sync change recording wrappers |
| `device-user.ts` | Device UUID generation and SecureStore persistence |
| `user-context.tsx` | React context providing device user ID |
| `sync-context.tsx` | SyncClient lifecycle, state, connect/disconnect |
| `sync-account.ts` | Sync server auth (login/signup/logout via SecureStore) |
| `sync-storage.ts` | SyncStorage interface implemented via SecureStore |
| `sync-recorder.ts` | `maybeRecordSyncChange()` — safe no-op when sync not initialized |
| `query-keys.ts` | TanStack Query key factory |
| `optimistic.ts` | Generic optimistic update helper (onMutate/onError/onSettled) |
| `format.ts` | Duration formatting utility |
| `notifications.ts` | Expo Notifications config, rest timer alerts, weekly reminders |
| `health.ts` | HealthKit/Health Connect stub (returns `isAvailable: false`) |
| `photo-storage.ts` | Local file storage for progress photos |
| `reminder-settings.ts` | Workout reminder preferences in SecureStore |

### Components (`components/`)

| Directory | Components | Purpose |
|-----------|-----------|---------|
| `ui/` | ErrorFallback, LoadingScreen, EmptyState | Reusable UI primitives |
| `workout/` | LiveExerciseCard, LiveSetRow, RestTimerBanner, ExercisePickerModal, WorkoutHistoryCard | Live workout UI |
| `exercises/` | ExerciseListItem, ExerciseFilters, CreateExerciseModal | Exercise management |
| `templates/` | TemplateCard | Template display |
| `programs/` | ProgramCard, ProgramWeek, ProgramWorkoutCard | Program UI |
| `photos/` | PhotoGallery, PhotoCaptureModal | Progress photos |
| `coaching/` | ClientCard, InviteCard, InviteClientModal | Coaching management |
| `sync/` | SyncLoginModal | Sync server auth UI |

### Config Files

| File | Purpose |
|------|---------|
| `app.json` | Expo config (name, bundle IDs, plugins, splash, OTA updates) |
| `eas.json` | EAS Build profiles (dev/preview/prod channels) |
| `package.json` | Dependencies, scripts (uses `cross-env` for Windows compat) |
| `tsconfig.json` | TypeScript strict mode, `@/*` path alias |
| `tailwind.config.ts` | NativeWind dark theme colors |
| `babel.config.js` | Babel presets for React Native |
| `metro.config.js` | Metro bundler configuration |
| `global.css` | Tailwind directives |

---

## Key Patterns

### Hook Pattern

Every hook follows the same structure:

```typescript
export function useWorkouts() {
  const db = useDatabase()       // From context or module
  const userId = useUserId()     // From UserIdContext
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: queryKeys.workouts.list(),
    queryFn: () => getServices(db).workouts.list(userId, {}),
  })

  const create = useMutation({
    mutationFn: (input) => getServices(db).workouts.create(userId, input),
    ...optimistic(queryClient, queryKeys.workouts.list(), (old, vars) => [...old, vars]),
  })

  return { ...query, create }
}
```

### Optimistic Update Helper

```typescript
// lib/optimistic.ts
optimistic(queryClient, queryKey, updater)
// Returns { onMutate, onError, onSettled } that:
// 1. Cancels in-flight queries
// 2. Snapshots previous data
// 3. Applies updater optimistically
// 4. Rolls back on error
// 5. Invalidates on settle
```

### Sync Change Recording

```typescript
// lib/services.ts — wraps core service mutations
async createWorkout(userId, input) {
  const result = await coreService.workouts.create(userId, input)
  await maybeRecordSyncChange(db, "workouts", result.id, "INSERT", result)
  return result
}
```

`maybeRecordSyncChange` is a safe no-op when the `_sync_log` table doesn't exist (sync not initialized).

### NativeWind Styling

Dark-mode first with these theme colors:

```typescript
// tailwind.config.ts
colors: {
  background: "#09090b",   // Near black
  foreground: "#fafafa",   // Near white
  card: "#18181b",         // Dark gray
  border: "#27272a",       // Medium gray
  primary: "#3b82f6",      // Blue
  destructive: "#ef4444",  // Red
  muted: "#a1a1aa",        // Light gray
  secondary: "#27272a",    // Same as border
}
```

### Navigation

Expo Router file-based routing. Key navigation patterns:

```typescript
// Navigate to live workout
router.push(`/workout/${id}/live`)

// Navigate to workout detail
router.push(`/workout/${id}`)

// Navigate back
router.back()
```

---

## Implementation History

### Phase 1: Foundation (8 commits)
- Created `AsyncDatabase` interface in core for platform-agnostic SQLite
- Converted all 7 core services from sync-only to async
- Replaced web's reimplemented services with core services
- Scaffolded Expo app with dependencies, database adapter, tab navigation, dashboard

### Phase 2: Core Screens (5 commits)
- Query infrastructure (keys, optimistic helper, hooks)
- Exercise library screen with search/filter/create
- Template list screen with start-workout action
- Enhanced dashboard with stats and quick actions

### Phase 3: Live Workout (5 commits)
- `useWorkout` hook with all sub-resource mutations
- Timer and rest timer hooks with haptic feedback
- Live workout screen (exercise cards, set rows, rest timer)
- Exercise picker modal, finish/cancel flows
- Full navigation wiring

### Phase 4: Analytics & History (2 commits)
- Analytics dashboard with Victory Native charts
- Workout history list and detail screens

### Phase 5: Sync & Multi-Device (5 commits)
- Ported SyncClient to core with parameterized queries
- Sync account management via SecureStore
- SyncProvider context wired into app layout
- Settings screen with sync connect/disconnect
- Service mutations wrapped with change tracking

### Phase 6: Native Integrations (4 commits)
- Notification service for rest timer background alerts
- Workout reminder scheduling (day/time picker)
- Progress photo capture and gallery
- HealthKit/Health Connect stub

### Phase 7: Coaching & Programs (3 commits)
- Coaching hooks, client management, invite flow
- Program list screen with status badges
- Program detail with weekly calendar view

### Phase 8: Polish & Distribution (4 commits)
- Error boundaries and not-found screen
- App asset config and splash screen
- EAS build channels and OTA update config
- Reusable LoadingScreen and EmptyState components

**Total: 36 commits across 8 phases.**

---

## Known Issues & Limitations

### Node.js Compatibility
- **Node 24 type stripping**: Expo breaks on Node 24 because some Expo packages ship `.ts` source files. The `cross-env NODE_OPTIONS=--no-experimental-strip-types` workaround is set in `package.json` scripts, but some config plugins (like `expo-haptics`) still fail.
- **`expo-haptics` plugin error**: Removed from `app.json` plugins array — it's runtime-only, not a config plugin. If you see similar errors for other packages, check if they actually have config plugins before adding them.

### Native Features Requiring Dev Build
These features are stubbed or limited without a native EAS dev build:
- **Health integration** (`lib/health.ts`): Returns `isAvailable: false`. Needs `react-native-health` (iOS) or `react-native-health-connect` (Android) native modules.
- **Notifications**: Work in Expo Go for basic scheduling but full background behavior requires a dev build.
- **Camera**: `expo-image-picker` works in Expo Go but `expo-camera` direct access needs a dev build.

### Missing Assets
- No app icon (1024x1024 PNG needed)
- No splash screen image
- Store screenshots not yet created
- See `assets/ASSETS.md` for requirements

### EAS Configuration Incomplete
- `app.json` has placeholder `YOUR_PROJECT_ID` — run `eas init` to get real ID
- `eas.json` has empty Apple/Google credentials — fill before submitting
- Need: `appleId`, `ascAppId`, `appleTeamId` (iOS) and `serviceAccountKeyPath` (Android)

### Sync Server Dependency
- Coaching and Programs features depend on sync server for multi-user functionality
- Local-only mode has no coaching (no way to invite clients without a server)
- Sync server lives at `packages/sync/` (Cloudflare Workers + D1)

### Peer Dependency Warnings
- `react-dom@19` vs `react@18.3` mismatch (web dependency leaking into mobile)
- `@shopify/react-native-skia` wants React 19 and RN 0.78+ (Victory Native dep)
- These are warnings only; the app compiles and runs

---

## Continuing Development

### How to Run

```bash
cd packages/mobile

# Start Expo dev server (includes Node 24 workaround)
npm start

# Or target specific platform
npm run ios
npm run android
npm run web
```

### Recommended Next Steps

#### 1. Testing
- No tests exist yet. Priority areas:
  - Core service tests (in `packages/core/` — Vitest is configured)
  - Hook tests with `@testing-library/react-native`
  - E2E tests with Maestro or Detox

#### 2. Real Device Testing
```bash
# Install EAS CLI and init
npm install -g eas-cli
eas login
eas init  # Gets projectId

# Create dev build for physical device
eas build --profile development --platform ios
# or
eas build --profile development --platform android
```

#### 3. Health Integration (Replace Stub)
```bash
# Install native health modules
npx expo install react-native-health          # iOS
npx expo install react-native-health-connect  # Android
```
Then implement the `HealthService` interface in `lib/health.ts`.

#### 4. App Store Submission
1. Create branded icon (1024x1024) and splash image
2. Add to `assets/` and reference in `app.json`
3. Fill in EAS credentials in `eas.json`
4. Run `eas build --profile production`
5. Run `eas submit`

#### 5. Feature Ideas
- **Offline queue**: Queue mutations when offline, replay when connected
- **Push notifications**: Server-triggered notifications for coaching updates
- **Workout sharing**: Deep links to share workouts between users
- **Widget**: iOS/Android home screen widget showing today's program
- **Apple Watch**: Companion app for set logging

### Adding a New Screen

1. Create route file in `app/` (e.g., `app/new-screen.tsx`)
2. Create hook in `hooks/` if it needs data
3. Add service wrapper in `lib/services.ts` if new mutations need sync tracking
4. Add query key in `lib/query-keys.ts`
5. Use `LoadingScreen` and `EmptyState` for loading/empty states
6. Follow NativeWind dark theme colors

### Adding a New Service

If `@skwotty/core` gets a new service:

1. Add the factory call in `lib/services.ts`
2. Wrap mutations with `maybeRecordSyncChange` if they should sync
3. Create a hook in `hooks/` following the existing pattern
4. Add query keys in `lib/query-keys.ts`

### Code Style

- TypeScript strict mode everywhere
- Functional components with hooks (no class components)
- NativeWind `className` for styling (not `StyleSheet.create`)
- `font-mono` for numeric values (weights, reps, timers)
- Large touch targets (min 44px) for gym use
- Modals are inline components with fixed overlay and `bg-black/60` backdrop
- Destructive actions use `Alert.alert()` confirmation
