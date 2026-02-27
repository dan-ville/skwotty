# Expo Mobile App Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a native Expo React Native mobile app to the Skwotty monorepo, sharing business logic from `@skwotty/core`, with sync from day one.

**Architecture:** Monorepo with shared `@skwotty/core` (services, DTOs, migrations) consumed by both `@skwotty/web` (Vite) and `@skwotty/mobile` (Expo). Core services get refactored to async-first so both platforms use the same business logic. Each UI is purpose-built for its platform.

**Tech Stack:** Expo SDK 53+, Expo Router, NativeWind v4, gluestack-ui v3, expo-sqlite, TanStack Query v5, Victory Native, Zod v4

**Design doc:** `docs/plans/2026-02-27-expo-mobile-app-design.md`

---

## Phase 1: Foundation (Core Adapter + Bare Expo App)

The core package currently has a sync `SqliteDatabase` interface, but both web (SQLocal) and mobile (expo-sqlite) need async. The web app works around this by reimplementing all services (~650 lines in `packages/web/src/lib/services.ts`). We fix this properly: make core async-first, then both platforms share the same service code.

---

### Task 1: Define AsyncDatabase Interface in Core

**Files:**
- Create: `packages/core/src/db/async-database.ts`
- Modify: `packages/core/src/index.ts` (add export)

**Step 1: Create the async database interface**

```typescript
// packages/core/src/db/async-database.ts

/**
 * Platform-agnostic async SQLite interface.
 * Implemented by SQLocal (web) and expo-sqlite (mobile).
 */
export interface AsyncDatabase {
  /** Execute SQL that returns no rows (INSERT, UPDATE, DELETE, CREATE) */
  execute(sql: string, params?: unknown[]): Promise<void>

  /** Execute SQL that returns multiple rows */
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>

  /** Execute SQL that returns a single row or null */
  queryFirst<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>

  /** Execute multiple statements in a transaction */
  transaction<T>(fn: (db: AsyncDatabase) => Promise<T>): Promise<T>
}
```

**Step 2: Export from core index**

Add to `packages/core/src/index.ts`:
```typescript
export type { AsyncDatabase } from "./db/async-database"
```

**Step 3: Commit**

```bash
git add packages/core/src/db/async-database.ts packages/core/src/index.ts
git commit -m "feat(core): add AsyncDatabase interface for platform-agnostic SQLite"
```

---

### Task 2: Create Async Migration Runner

The existing `runMigrations()` uses the sync `SqliteDatabase`. Create an async version.

**Files:**
- Modify: `packages/core/src/db/migrations.ts` (add `runMigrationsAsync`)
- Modify: `packages/core/src/index.ts` (export new function)

**Step 1: Read the existing migration runner**

Read `packages/core/src/db/migrations.ts` to understand the current `runMigrations` function and `migrations` array.

**Step 2: Add async migration runner**

Add to the bottom of `packages/core/src/db/migrations.ts`:

```typescript
import type { AsyncDatabase } from "./async-database"

export async function runMigrationsAsync(db: AsyncDatabase): Promise<void> {
  await db.execute(`CREATE TABLE IF NOT EXISTS _schema_version (
    version INTEGER PRIMARY KEY,
    description TEXT NOT NULL,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`)

  const applied = await db.query<{ version: number }>(
    "SELECT version FROM _schema_version ORDER BY version"
  )
  const appliedVersions = new Set(applied.map((r) => r.version))

  for (const migration of migrations) {
    if (appliedVersions.has(migration.version)) continue

    const statements = migration.up
      .split(";")
      .map((s) => s.trim())
      .filter((s) => s.length > 0)

    for (const stmt of statements) {
      await db.execute(stmt)
    }

    await db.execute(
      "INSERT INTO _schema_version (version, description) VALUES (?, ?)",
      [migration.version, migration.description]
    )
  }
}
```

**Step 3: Export from index**

Add to `packages/core/src/index.ts`:
```typescript
export { runMigrationsAsync } from "./db/migrations"
```

**Step 4: Commit**

```bash
git add packages/core/src/db/migrations.ts packages/core/src/index.ts
git commit -m "feat(core): add async migration runner for AsyncDatabase"
```

---

### Task 3: Create Async Database Initializer

Mirror `initLocalDatabase` but using `AsyncDatabase`.

**Files:**
- Create: `packages/core/src/db/async-local-database.ts`
- Modify: `packages/core/src/index.ts`

**Step 1: Read the existing local-database.ts**

Read `packages/core/src/db/local-database.ts` to understand `initLocalDatabase`.

**Step 2: Create async version**

```typescript
// packages/core/src/db/async-local-database.ts
import type { AsyncDatabase } from "./async-database"
import { runMigrationsAsync } from "./migrations"
import { DEFAULT_EXERCISES } from "./seed-exercises"

export interface AsyncLocalDatabaseOptions {
  deviceUserId?: string
  skipSeed?: boolean
}

export async function initAsyncLocalDatabase(
  db: AsyncDatabase,
  options: AsyncLocalDatabaseOptions = {}
): Promise<void> {
  // Enable foreign keys
  await db.execute("PRAGMA foreign_keys = ON")

  // Run migrations
  await runMigrationsAsync(db)

  // Create device user if needed
  if (options.deviceUserId) {
    const existing = await db.queryFirst(
      "SELECT id FROM users WHERE id = ?",
      [options.deviceUserId]
    )
    if (!existing) {
      await db.execute(
        "INSERT INTO users (id, name, unit_system) VALUES (?, ?, ?)",
        [options.deviceUserId, "Local User", "imperial"]
      )
    }
  }

  // Seed default exercises
  if (!options.skipSeed) {
    const count = await db.queryFirst<{ count: number }>(
      "SELECT COUNT(*) as count FROM exercises WHERE is_custom = 0"
    )
    if (!count || count.count === 0) {
      for (const exercise of DEFAULT_EXERCISES) {
        await db.execute(
          `INSERT OR IGNORE INTO exercises (id, name, category, equipment, muscle_group, is_custom, user_id)
           VALUES (?, ?, ?, ?, ?, 0, NULL)`,
          [exercise.id, exercise.name, exercise.category, exercise.equipment, exercise.muscleGroup]
        )
      }
    }
  }
}
```

**Step 3: Export from index**

```typescript
export { initAsyncLocalDatabase } from "./db/async-local-database"
export type { AsyncLocalDatabaseOptions } from "./db/async-local-database"
```

**Step 4: Commit**

```bash
git add packages/core/src/db/async-local-database.ts packages/core/src/index.ts
git commit -m "feat(core): add async local database initializer"
```

---

### Task 4: Convert Core Services to Async

The core services currently accept `db: any` with sync method calls. Convert each service factory to accept `AsyncDatabase` and use async methods. This is the largest task — do one service at a time.

**Files:**
- Modify: `packages/core/src/services/exercise.service.ts`
- Modify: `packages/core/src/services/workout.service.ts`
- Modify: `packages/core/src/services/template.service.ts`
- Modify: `packages/core/src/services/user.service.ts`
- Modify: `packages/core/src/services/analytics.service.ts`
- Modify: `packages/core/src/services/coaching.service.ts`
- Modify: `packages/core/src/services/program.service.ts`

**Step 1: Read each service file to understand current patterns**

Read all service files in `packages/core/src/services/`.

**Step 2: For each service, change the factory signature and internal calls**

Pattern change:
```typescript
// BEFORE
export function createExerciseService(db: any) {
  return {
    list: (userId: string) => {
      return db.all("SELECT * FROM exercises WHERE ...", [userId])
    }
  }
}

// AFTER
import type { AsyncDatabase } from "../db/async-database"

export function createExerciseService(db: AsyncDatabase) {
  return {
    list: async (userId: string) => {
      return db.query("SELECT * FROM exercises WHERE ...", [userId])
    }
  }
}
```

Method mapping:
- `db.all(sql, params)` → `await db.query(sql, params)`
- `db.get(sql, params)` → `await db.queryFirst(sql, params)`
- `db.run(sql, params)` → `await db.execute(sql, params)`
- `db.exec(sql)` → `await db.execute(sql)`

**Step 3: Update existing sync tests to use an async adapter**

Create a test helper in `packages/core/src/db/__tests__/test-helpers.ts`:

```typescript
import Database from "better-sqlite3"
import type { AsyncDatabase } from "../async-database"

export function createTestDatabase(): AsyncDatabase {
  const sqlite = new Database(":memory:")
  return {
    execute: async (sql, params) => { sqlite.prepare(sql).run(...(params || [])) },
    query: async (sql, params) => sqlite.prepare(sql).all(...(params || [])) as any[],
    queryFirst: async (sql, params) => (sqlite.prepare(sql).get(...(params || [])) as any) ?? null,
    transaction: async (fn) => {
      sqlite.exec("BEGIN")
      try {
        const result = await fn({
          execute: async (sql, params) => { sqlite.prepare(sql).run(...(params || [])) },
          query: async (sql, params) => sqlite.prepare(sql).all(...(params || [])) as any[],
          queryFirst: async (sql, params) => (sqlite.prepare(sql).get(...(params || [])) as any) ?? null,
          transaction: async () => { throw new Error("Nested transactions not supported in tests") },
        })
        sqlite.exec("COMMIT")
        return result
      } catch (e) {
        sqlite.exec("ROLLBACK")
        throw e
      }
    },
  }
}
```

**Step 4: Run existing tests to verify nothing is broken**

```bash
cd packages/core && pnpm test
```

Expected: All tests pass with async service implementations.

**Step 5: Commit**

```bash
git add packages/core/src/services/ packages/core/src/db/__tests__/
git commit -m "refactor(core): convert all services to AsyncDatabase interface"
```

---

### Task 5: Update Web App to Use Async Core Services

After making core services async, the web app's `packages/web/src/lib/services.ts` (650 lines of reimplemented logic) can be replaced with core services + an SQLocal adapter.

**Files:**
- Create: `packages/web/src/lib/sqlocal-adapter.ts`
- Modify: `packages/web/src/lib/services.ts` (replace with core service wiring)
- Modify: `packages/web/src/lib/api/client/index.ts` (update proxy)

**Step 1: Create SQLocal AsyncDatabase adapter**

```typescript
// packages/web/src/lib/sqlocal-adapter.ts
import type { SQLocal } from "sqlocal"
import type { AsyncDatabase } from "@skwotty/core"

export function createSQLocalAdapter(sq: SQLocal): AsyncDatabase {
  return {
    execute: async (sql, params) => {
      await sq.sql(sql, params)
    },
    query: async <T>(sql: string, params?: unknown[]): Promise<T[]> => {
      const rows = await sq.sql(sql, params)
      return rows as T[]
    },
    queryFirst: async <T>(sql: string, params?: unknown[]): Promise<T | null> => {
      const rows = await sq.sql(sql, params)
      return (rows[0] as T) ?? null
    },
    transaction: async <T>(fn: (db: AsyncDatabase) => Promise<T>): Promise<T> => {
      // SQLocal handles transactions via its own mechanism
      await sq.sql("BEGIN")
      try {
        const result = await fn(createSQLocalAdapter(sq))
        await sq.sql("COMMIT")
        return result
      } catch (e) {
        await sq.sql("ROLLBACK")
        throw e
      }
    },
  }
}
```

**Step 2: Replace services.ts with core service wiring**

Read the current `packages/web/src/lib/services.ts` to understand the full API surface, then replace with:

```typescript
// packages/web/src/lib/services.ts
import { getSQLocal } from "./database"
import { createSQLocalAdapter } from "./sqlocal-adapter"
import {
  createWorkoutService,
  createExerciseService,
  createTemplateService,
  createUserService,
  createAnalyticsService,
  createCoachingService,
  createProgramService,
} from "@skwotty/core"
import { getDeviceUserId } from "./device-user"

export function createLocalServices() {
  const sq = getSQLocal()!
  const db = createSQLocalAdapter(sq)
  const userId = getDeviceUserId()

  return {
    exercises: createExerciseService(db),
    workouts: createWorkoutService(db),
    templates: createTemplateService(db),
    user: createUserService(db),
    analytics: createAnalyticsService(db),
    coaching: createCoachingService(db),
    programs: createProgramService(db),
  }
}

export type LocalServices = ReturnType<typeof createLocalServices>
```

**Step 3: Test the web app still works**

```bash
cd packages/web && pnpm dev
```

Manually verify: dashboard loads, exercise list shows, can create/start a workout.

**Step 4: Commit**

```bash
git add packages/web/src/lib/sqlocal-adapter.ts packages/web/src/lib/services.ts
git commit -m "refactor(web): replace reimplemented services with core AsyncDatabase services"
```

---

### Task 6: Scaffold Expo App

**Files:**
- Create: `packages/mobile/` (full Expo scaffold, replacing Capacitor)

**Step 1: Remove old Capacitor mobile package**

```bash
rm -rf packages/mobile
```

**Step 2: Create new Expo app**

```bash
cd packages && npx create-expo-app@latest mobile --template blank-typescript
```

**Step 3: Install core dependencies**

```bash
cd packages/mobile
npx expo install expo-router expo-sqlite expo-haptics expo-notifications expo-camera expo-image-picker expo-keep-awake expo-secure-store expo-file-system expo-constants
npm install @tanstack/react-query @tanstack/react-query-devtools nativewind tailwindcss react-native-reanimated react-native-gesture-handler react-native-safe-area-context react-native-screens
npm install @gluestack-ui/themed @gluestack-style/react
npm install lucide-react-native react-native-svg
npm install victory-native
```

**Step 4: Add workspace dependency on core**

In `packages/mobile/package.json`, add:
```json
{
  "dependencies": {
    "@skwotty/core": "workspace:*"
  }
}
```

Run `pnpm install` from the repo root.

**Step 5: Configure app.json**

```json
{
  "expo": {
    "name": "Skwotty",
    "slug": "skwotty",
    "version": "1.0.0",
    "orientation": "portrait",
    "icon": "./assets/icon.png",
    "scheme": "skwotty",
    "userInterfaceStyle": "dark",
    "splash": {
      "backgroundColor": "#09090b"
    },
    "ios": {
      "supportsTablet": false,
      "bundleIdentifier": "com.skwotty.app",
      "infoPlist": {
        "NSHealthShareUsageDescription": "Skwotty reads your body weight for analytics",
        "NSHealthUpdateUsageDescription": "Skwotty writes completed workouts to HealthKit"
      }
    },
    "android": {
      "adaptiveIcon": {
        "backgroundColor": "#09090b"
      },
      "package": "com.skwotty.app"
    },
    "plugins": [
      "expo-router",
      "expo-sqlite",
      "expo-camera",
      "expo-haptics",
      "expo-notifications",
      "expo-secure-store"
    ]
  }
}
```

**Step 6: Configure NativeWind**

Create `packages/mobile/tailwind.config.ts`:
```typescript
import type { Config } from "tailwindcss"

export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        background: "#09090b",
        foreground: "#fafafa",
        card: "#18181b",
        "card-foreground": "#fafafa",
        primary: "#3b82f6",
        "primary-foreground": "#fafafa",
        secondary: "#27272a",
        "secondary-foreground": "#fafafa",
        muted: "#27272a",
        "muted-foreground": "#a1a1aa",
        destructive: "#ef4444",
        border: "#27272a",
      },
    },
  },
  plugins: [],
} satisfies Config
```

Create `packages/mobile/global.css`:
```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

**Step 7: Commit**

```bash
cd /path/to/repo/root
git add packages/mobile/
git commit -m "feat(mobile): scaffold Expo app with NativeWind, gluestack, and core deps"
```

---

### Task 7: Create expo-sqlite AsyncDatabase Adapter

**Files:**
- Create: `packages/mobile/lib/database.ts`

**Step 1: Create the adapter**

```typescript
// packages/mobile/lib/database.ts
import * as SQLite from "expo-sqlite"
import type { AsyncDatabase } from "@skwotty/core"
import { initAsyncLocalDatabase } from "@skwotty/core"

let db: SQLite.SQLiteDatabase | null = null
let asyncDb: AsyncDatabase | null = null

function createExpoSQLiteAdapter(sqliteDb: SQLite.SQLiteDatabase): AsyncDatabase {
  return {
    execute: async (sql, params) => {
      await sqliteDb.runAsync(sql, ...(params || []))
    },
    query: async <T>(sql: string, params?: unknown[]): Promise<T[]> => {
      const result = await sqliteDb.getAllAsync(sql, ...(params || []))
      return result as T[]
    },
    queryFirst: async <T>(sql: string, params?: unknown[]): Promise<T | null> => {
      const result = await sqliteDb.getFirstAsync(sql, ...(params || []))
      return (result as T) ?? null
    },
    transaction: async <T>(fn: (db: AsyncDatabase) => Promise<T>): Promise<T> => {
      return await sqliteDb.withTransactionAsync(async () => {
        return await fn(createExpoSQLiteAdapter(sqliteDb))
      })
    },
  }
}

export async function initDatabase(deviceUserId: string): Promise<AsyncDatabase> {
  if (asyncDb) return asyncDb

  db = await SQLite.openDatabaseAsync("skwotty.db")
  asyncDb = createExpoSQLiteAdapter(db)

  await initAsyncLocalDatabase(asyncDb, { deviceUserId })

  return asyncDb
}

export function getDatabase(): AsyncDatabase {
  if (!asyncDb) throw new Error("Database not initialized. Call initDatabase() first.")
  return asyncDb
}
```

**Step 2: Commit**

```bash
git add packages/mobile/lib/database.ts
git commit -m "feat(mobile): create expo-sqlite AsyncDatabase adapter"
```

---

### Task 8: Create Service Layer and Device User

**Files:**
- Create: `packages/mobile/lib/services.ts`
- Create: `packages/mobile/lib/device-user.ts`

**Step 1: Create device user utility**

```typescript
// packages/mobile/lib/device-user.ts
import * as SecureStore from "expo-secure-store"
import * as Crypto from "expo-crypto"

const DEVICE_USER_KEY = "skwotty-device-user-id"

export async function getOrCreateDeviceUserId(): Promise<string> {
  let userId = await SecureStore.getItemAsync(DEVICE_USER_KEY)
  if (!userId) {
    userId = Crypto.randomUUID()
    await SecureStore.setItemAsync(DEVICE_USER_KEY, userId)
  }
  return userId
}
```

**Step 2: Create services module**

```typescript
// packages/mobile/lib/services.ts
import { getDatabase } from "./database"
import {
  createWorkoutService,
  createExerciseService,
  createTemplateService,
  createUserService,
  createAnalyticsService,
  createCoachingService,
  createProgramService,
} from "@skwotty/core"

export function createServices() {
  const db = getDatabase()

  return {
    exercises: createExerciseService(db),
    workouts: createWorkoutService(db),
    templates: createTemplateService(db),
    user: createUserService(db),
    analytics: createAnalyticsService(db),
    coaching: createCoachingService(db),
    programs: createProgramService(db),
  }
}

let _services: ReturnType<typeof createServices> | null = null

export function getServices() {
  if (!_services) _services = createServices()
  return _services
}

export type Services = ReturnType<typeof createServices>
```

**Step 3: Commit**

```bash
git add packages/mobile/lib/services.ts packages/mobile/lib/device-user.ts
git commit -m "feat(mobile): add service layer and device user management"
```

---

### Task 9: Create Root Layout with DB Initialization

**Files:**
- Create: `packages/mobile/app/_layout.tsx`
- Create: `packages/mobile/app/(tabs)/_layout.tsx`
- Create: `packages/mobile/app/(tabs)/index.tsx`

**Step 1: Root layout (DB init + providers)**

```tsx
// packages/mobile/app/_layout.tsx
import "../global.css"
import { useEffect, useState } from "react"
import { View, Text, ActivityIndicator } from "react-native"
import { Slot } from "expo-router"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { initDatabase } from "../lib/database"
import { getOrCreateDeviceUserId } from "../lib/device-user"

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000 },
  },
})

export default function RootLayout() {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function init() {
      try {
        const userId = await getOrCreateDeviceUserId()
        await initDatabase(userId)
        setReady(true)
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to initialize database")
      }
    }
    init()
  }, [])

  if (error) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <Text className="text-destructive text-lg">Error: {error}</Text>
      </View>
    )
  }

  if (!ready) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" color="#3b82f6" />
        <Text className="text-muted-foreground mt-4">Loading Skwotty...</Text>
      </View>
    )
  }

  return (
    <QueryClientProvider client={queryClient}>
      <Slot />
    </QueryClientProvider>
  )
}
```

**Step 2: Tab layout**

```tsx
// packages/mobile/app/(tabs)/_layout.tsx
import { Tabs } from "expo-router"
import { Dumbbell, LayoutDashboard, ClipboardList, BarChart3 } from "lucide-react-native"

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: "#3b82f6",
        tabBarInactiveTintColor: "#a1a1aa",
        tabBarStyle: {
          backgroundColor: "#18181b",
          borderTopColor: "#27272a",
        },
        headerStyle: { backgroundColor: "#09090b" },
        headerTintColor: "#fafafa",
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Dashboard",
          tabBarIcon: ({ color, size }) => <LayoutDashboard color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="exercises"
        options={{
          title: "Exercises",
          tabBarIcon: ({ color, size }) => <Dumbbell color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="templates"
        options={{
          title: "Templates",
          tabBarIcon: ({ color, size }) => <ClipboardList color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="analytics"
        options={{
          title: "Analytics",
          tabBarIcon: ({ color, size }) => <BarChart3 color={color} size={size} />,
        }}
      />
    </Tabs>
  )
}
```

**Step 3: Dashboard placeholder (verifies everything works)**

```tsx
// packages/mobile/app/(tabs)/index.tsx
import { View, Text, ScrollView } from "react-native"
import { useQuery } from "@tanstack/react-query"
import { getServices } from "../../lib/services"
import { getOrCreateDeviceUserId } from "../../lib/device-user"

export default function Dashboard() {
  const { data: workouts, isLoading } = useQuery({
    queryKey: ["workouts", "list"],
    queryFn: async () => {
      const userId = await getOrCreateDeviceUserId()
      return getServices().workouts.list(userId)
    },
  })

  const { data: exercises } = useQuery({
    queryKey: ["exercises", "list"],
    queryFn: async () => {
      const userId = await getOrCreateDeviceUserId()
      return getServices().exercises.list(userId)
    },
  })

  return (
    <ScrollView className="flex-1 bg-background p-4">
      <Text className="text-foreground text-2xl font-bold mb-4">Skwotty</Text>

      <View className="bg-card rounded-xl border border-border p-4 mb-4">
        <Text className="text-muted-foreground text-sm">Exercises</Text>
        <Text className="text-foreground text-3xl font-mono">
          {isLoading ? "..." : exercises?.length ?? 0}
        </Text>
      </View>

      <View className="bg-card rounded-xl border border-border p-4 mb-4">
        <Text className="text-muted-foreground text-sm">Workouts</Text>
        <Text className="text-foreground text-3xl font-mono">
          {isLoading ? "..." : workouts?.length ?? 0}
        </Text>
      </View>

      <View className="bg-card rounded-xl border border-border p-4">
        <Text className="text-foreground text-lg font-semibold mb-2">Status</Text>
        <Text className="text-green-400">
          Database initialized. Core services connected.
        </Text>
      </View>
    </ScrollView>
  )
}
```

**Step 4: Run the app**

```bash
cd packages/mobile && npx expo start
```

Open in Expo Go or iOS Simulator. Expected: Dashboard shows exercise count (55 from seed), 0 workouts, green "Database initialized" status.

**Step 5: Commit**

```bash
git add packages/mobile/app/
git commit -m "feat(mobile): add root layout with DB init, tab navigation, and dashboard"
```

---

### Task 10: Add EAS Build Configuration

**Files:**
- Create: `packages/mobile/eas.json`

**Step 1: Install EAS CLI**

```bash
npm install -g eas-cli
```

**Step 2: Create eas.json**

```json
{
  "cli": {
    "version": ">= 13.0.0"
  },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal",
      "ios": {
        "simulator": true
      }
    },
    "preview": {
      "distribution": "internal"
    },
    "production": {}
  },
  "submit": {
    "production": {
      "ios": {
        "appleId": "",
        "ascAppId": "",
        "appleTeamId": ""
      },
      "android": {
        "serviceAccountKeyPath": ""
      }
    }
  }
}
```

**Step 3: Add scripts to package.json**

Add to `packages/mobile/package.json` scripts:
```json
{
  "scripts": {
    "start": "expo start",
    "android": "expo start --android",
    "ios": "expo start --ios",
    "build:dev": "eas build --profile development",
    "build:preview": "eas build --profile preview",
    "build:prod": "eas build --profile production",
    "submit:ios": "eas submit -p ios",
    "submit:android": "eas submit -p android",
    "update": "eas update"
  }
}
```

**Step 4: Commit**

```bash
git add packages/mobile/eas.json packages/mobile/package.json
git commit -m "feat(mobile): add EAS build and submit configuration"
```

---

## Phase 1 Verification Checklist

Before moving to Phase 2, verify:
- [ ] `@skwotty/core` exports `AsyncDatabase` interface
- [ ] `@skwotty/core` services use `AsyncDatabase` (all async)
- [ ] `packages/core` tests pass with async adapter
- [ ] `packages/web` still works with SQLocal adapter wrapping core services
- [ ] `packages/mobile` Expo app launches
- [ ] Dashboard shows 55 seeded exercises
- [ ] Database persists across app restarts
- [ ] EAS config is in place

---

## Phase 2: Core Screens (High-Level)

> Detailed plan should be written when Phase 1 is complete.

### Task 11: Exercise Library Screen
- Exercise list with search/filter (category, equipment, muscle group)
- Exercise detail modal
- Create custom exercise form
- Reuse core constants for filter options

### Task 12: Template List Screen
- List all templates with exercise count preview
- Create new template flow
- Edit template (add/remove/reorder exercises, configure sets)
- Delete template with confirmation

### Task 13: Dashboard Enhancements
- Recent workouts list with status indicators
- Quick-start workout button (from template or blank)
- Personal records summary
- Weekly volume chart (Victory Native)

### Task 14: Query Key System + Optimistic Updates
- Port `queryKeys` factory from web
- Port `optimistic()` helper from web
- Create hooks: `useWorkouts`, `useExercises`, `useTemplates`

---

## Phase 3: Live Workout (High-Level)

> Detailed plan should be written when Phase 2 is complete.

### Task 15: Workout Creation
- Start blank workout or from template
- Navigate to live workout screen

### Task 16: Live Workout Screen
- Exercise list with drag-to-reorder (@dnd-kit or react-native equivalent)
- Set rows: weight, reps, RPE/RIR inputs with large touch targets
- Complete set button with haptic feedback
- Add exercise picker (modal sheet)
- Previous workout overlay

### Task 17: Rest Timer
- Configurable rest timer (per exercise or global)
- Background notification when timer ends (expo-notifications)
- Haptic alert

### Task 18: Workout Completion
- Complete workout flow
- PR detection and celebration (haptics + notification)
- Duration calculation
- Navigate to summary view

---

## Phase 4: Analytics & History (High-Level)

### Task 19: Workout History
- Scrollable list of completed workouts
- Workout detail/summary screen
- Edit completed workout

### Task 20: Analytics Dashboard
- Volume over time chart (Victory Native)
- PR timeline
- Training frequency
- Muscle group distribution

---

## Phase 5: Sync & Multi-Device (High-Level)

### Task 21: Sync Client Integration
- Wire existing `SyncClient` from core
- Sync settings screen (server URL, enable/disable)
- Background sync on workout completion

### Task 22: Media Sync
- Photo upload to R2 via sync-server
- Photo download/cache with expo-file-system

### Task 23: Sync Status UI
- Sync indicator in header
- Last synced timestamp
- Manual sync trigger
- Conflict indicators

---

## Phase 6: Native Integrations (High-Level)

### Task 24: Push Notifications
- Workout reminder scheduling
- Rest timer background notifications
- Notification permissions flow

### Task 25: HealthKit / Health Connect
- Write completed workouts (duration, estimated calories)
- Read body weight for analytics
- Permissions request flow

### Task 26: Camera & Media
- Progress photo capture with expo-camera
- Photo gallery with date stamps
- Attach photos to workouts

---

## Phase 7: Coaching & Programs (High-Level)

### Task 27: Coaching System
- Coach/client invite flow
- Client list for coaches
- Coaching dashboard

### Task 28: Programs
- Program list and detail views
- Assigned program calendar
- Start workout from program

---

## Phase 8: Polish & Distribution (High-Level)

### Task 29: App Polish
- App icon and splash screen
- Loading states and error boundaries
- Animations (react-native-reanimated)
- Performance profiling

### Task 30: Store Submission
- EAS Build production profile
- App Store screenshots and metadata
- Play Store listing
- EAS Submit configuration
- OTA update pipeline with EAS Update
