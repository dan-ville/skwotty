# Expo Mobile App Design

## Overview

Add a native mobile app to Skwotty using Expo (React Native), distributed via EAS Build to iOS App Store and Google Play. The web app remains as-is — two purpose-built UIs sharing one business logic core.

## Motivation

- App Store / Play Store distribution via EAS Build & Submit
- Truly native UI (not WebView) for better performance and feel
- Full native API access: push notifications, HealthKit/Health Connect, camera, haptics
- Superior developer experience: hot reload, Expo Go, OTA updates

## Architecture

### Package Structure

```
packages/
├── core/          # SHARED - business logic, services, DTOs, migrations, sync
├── web/           # WEB - Vite + React (unchanged)
├── mobile/        # NEW - Expo React Native app (replaces Capacitor)
├── sync-server/   # SHARED - multi-device sync backend (unchanged)
├── migration/     # Existing data migration utils
├── plugin-sdk/    # Existing plugin system
└── official-plugins/
```

### Key Decision: Separate UIs, Shared Core

- `@skwotty/web` and `@skwotty/mobile` are independent UI codebases
- Both import `@skwotty/core` for services, DTOs, migrations, validation
- Each UI is optimized for its platform — no compromises
- More maintenance, but best product quality on each platform

## Database & Data Layer

### DatabaseAdapter Interface

`@skwotty/core` defines a platform-agnostic SQLite interface:

```typescript
interface DatabaseAdapter {
  execute(sql: string, params?: any[]): Promise<void>;
  query<T>(sql: string, params?: any[]): Promise<T[]>;
  queryFirst<T>(sql: string, params?: any[]): Promise<T | null>;
  transaction<T>(fn: () => Promise<T>): Promise<T>;
}
```

**Web:** SQLocal (wa-sqlite + OPFS) implements this interface.
**Mobile:** `expo-sqlite` implements this interface.

Same migrations, same seed data, same services — different driver per platform.

### Sync (Day One)

- Existing `SyncClient` from `@skwotty/core` works on both platforms (HTTP + SQLite change tracking)
- `_sync_log` table tracks local changes for push to sync-server
- Last-write-wins conflict resolution (platform-agnostic)
- Media sync via R2 (Cloudflare) — same endpoints for both platforms

### No Prisma on Mobile

Prisma is only used in `sync-server`. Mobile and web apps use raw SQLite via `@skwotty/core` services.

## UI Technology

### NativeWind + gluestack-ui v3

- **NativeWind:** Tailwind CSS class names for React Native (leverages existing Tailwind knowledge)
- **gluestack-ui v3:** Unstyled, accessible component primitives (like Radix UI for React Native)
- **Dark-mode first:** Same custom dark theme adapted for NativeWind
- **Largest community:** NativeWind has ~403k weekly downloads

### Charts

Replace Recharts (web-only) with **Victory Native** or **react-native-chart-kit** for analytics screens.

## Expo App Structure

```
packages/mobile/
├── app/                    # Expo Router (file-based routing)
│   ├── _layout.tsx         # Root layout (DB init, auth, theme)
│   ├── (tabs)/             # Tab navigator
│   │   ├── _layout.tsx     # Bottom tab bar
│   │   ├── index.tsx       # Dashboard
│   │   ├── exercises.tsx   # Exercise library
│   │   ├── templates.tsx   # Workout templates
│   │   └── analytics.tsx   # Analytics & PRs
│   ├── workout/
│   │   ├── [id]/
│   │   │   ├── live.tsx    # Active workout session
│   │   │   ├── log.tsx     # Workout summary
│   │   │   └── edit.tsx    # Edit completed workout
│   ├── coaching/           # Coach/client features
│   ├── program/            # Assigned programs
│   ├── settings.tsx
│   └── account.tsx
├── components/
│   ├── ui/                 # Button, Card, Input, Modal, Toast
│   ├── workout/            # WorkoutBuilder, SetRow, ExercisePicker
│   ├── exercises/          # ExerciseCard, ExerciseList
│   ├── analytics/          # Charts (Victory Native)
│   └── layout/             # SafeAreaView wrappers, headers
├── lib/
│   ├── database.ts         # expo-sqlite DatabaseAdapter
│   ├── services.ts         # @skwotty/core service init
│   ├── sync.ts             # Sync client setup
│   ├── notifications.ts    # expo-notifications
│   └── health.ts           # HealthKit / Health Connect
├── hooks/                  # TanStack Query hooks
├── theme/                  # NativeWind dark theme
├── app.json                # Expo config
├── eas.json                # EAS Build config
└── package.json
```

### Navigation

- **Bottom tabs:** Dashboard, Exercises, Templates, Analytics
- **Stack navigation** within each tab for drill-down screens
- **Modal sheets** for exercise picker, template selection
- **Full-screen** live workout view with large touch targets
- **Swipe gestures** for back navigation

## Native Capabilities

### Push Notifications (`expo-notifications`)
- Workout reminders (scheduled local notifications)
- Rest timer alerts (background notification when timer ends)
- Coaching alerts (push via sync-server)
- PR celebrations (local notification on new record)

### Health/Fitness Integrations
- **Apple HealthKit** (`expo-health` or `react-native-health`): Write completed workouts; read body weight, heart rate
- **Google Health Connect** (`react-native-health-connect`): Same read/write as HealthKit
- Auto-sync on workout completion

### Camera & Media (`expo-camera`, `expo-image-picker`)
- Progress photos with date stamps
- Form check videos
- Local storage + R2 sync via sync-server

### Haptics (`expo-haptics`)
- Set completion: medium impact
- PR achievement: heavy impact + success pattern
- Timer alerts: notification pattern

### Additional
- **`expo-keep-awake`** — Screen stays on during active workout
- **`expo-secure-store`** — Credential storage
- **`expo-file-system`** — Media caching, data export

### EAS Distribution
- **EAS Build** — Cloud builds (no local Xcode/Android Studio)
- **EAS Submit** — Direct App Store / Play Store submission
- **EAS Update** — OTA JavaScript updates without store review

## Implementation Phases

### Phase 1: Foundation
- Abstract `@skwotty/core` database layer behind `DatabaseAdapter` interface
- Scaffold Expo app with Expo Router, NativeWind, gluestack-ui
- Wire up `expo-sqlite` adapter
- Run migrations + seed data on app launch
- Verify services work on mobile (CRUD test screen)

### Phase 2: Core Screens
- Dashboard (stats, recent workouts)
- Exercise library (browse, search, create custom)
- Workout templates (list, view, create/edit)
- Bottom tab navigation

### Phase 3: Live Workout
- Active workout screen with timer
- Add/remove exercises, complete sets
- Autosave on set completion
- Previous workout overlay for progressive overload
- RPE/RIR input, haptic feedback
- Keep-awake during workout
- Rest timer with background notification

### Phase 4: Analytics & History
- Workout history list and detail views
- PR tracking and display
- Charts (Victory Native): volume, PR timeline, frequency

### Phase 5: Sync & Multi-Device
- Wire sync client to sync-server
- Change tracking, media sync, conflict resolution
- Sync status indicator in UI

### Phase 6: Native Integrations
- Push notifications (reminders, rest timer, coaching)
- HealthKit / Health Connect
- Camera for progress photos
- Secure credential storage

### Phase 7: Coaching & Programs
- Coach/client relationship management
- Program assignment and viewing
- Coaching invites

### Phase 8: Polish & Distribution
- App icon, splash screen
- EAS Build configuration
- App Store / Play Store submission
- OTA update pipeline
- Performance profiling

## Tech Stack Summary

| Layer | Technology |
|-------|------------|
| Framework | Expo SDK (React Native) |
| Router | Expo Router (file-based) |
| State | TanStack Query v5 + React Context |
| Database | expo-sqlite via DatabaseAdapter |
| Styling | NativeWind (Tailwind for RN) |
| Components | gluestack-ui v3 |
| Validation | Zod (via @skwotty/core) |
| Charts | Victory Native |
| Icons | Lucide React Native |
| Notifications | expo-notifications |
| Health | expo-health / react-native-health-connect |
| Camera | expo-camera / expo-image-picker |
| Haptics | expo-haptics |
| Build | EAS Build |
| Distribution | EAS Submit + EAS Update |
