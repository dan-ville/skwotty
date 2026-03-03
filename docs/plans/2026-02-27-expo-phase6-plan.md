# Expo Phase 6: Native Integrations

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add native mobile capabilities — local notifications for rest timer and workout reminders, progress photo capture, and HealthKit/Health Connect integration for workout logging.

**Architecture:** Each feature is self-contained with a lib module + hook + UI component. All native packages are already installed in package.json and configured in app.json plugins.

---

## Task 26: Notification Service + Rest Timer Background Alerts

Set up expo-notifications infrastructure and enhance the rest timer to fire a local notification when time is up (even if the user switches away from the app).

**Files:**
- Create `packages/mobile/lib/notifications.ts`
- Update `packages/mobile/hooks/use-rest-timer.ts`
- Update `packages/mobile/app/_layout.tsx`

### notifications.ts

Centralized notification setup and helpers:

```typescript
import * as Notifications from "expo-notifications"
import { Platform } from "react-native"

/** Configure notification behavior — show alerts even when app is foreground */
export function configureNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  })
}

/** Request notification permissions. Returns true if granted. */
export async function requestNotificationPermissions(): Promise<boolean> {
  const { status: existing } = await Notifications.getPermissionsAsync()
  if (existing === "granted") return true

  const { status } = await Notifications.requestPermissionsAsync()
  return status === "granted"
}

/** Schedule a local notification after `seconds` delay. Returns notification ID. */
export async function scheduleRestTimerNotification(seconds: number): Promise<string> {
  return await Notifications.scheduleNotificationAsync({
    content: {
      title: "Rest Complete",
      body: "Time to start your next set!",
      sound: "default",
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds,
    },
  })
}

/** Cancel a specific scheduled notification */
export async function cancelNotification(id: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(id)
}

/** Schedule a workout reminder at a specific time */
export async function scheduleWorkoutReminder(opts: {
  hour: number
  minute: number
  weekdays: number[] // 1=Sun, 2=Mon, ..., 7=Sat
}): Promise<string[]> {
  const ids: string[] = []
  for (const weekday of opts.weekdays) {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: "Time to Train",
        body: "Your scheduled workout is waiting!",
        sound: "default",
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday,
        hour: opts.hour,
        minute: opts.minute,
      },
    })
    ids.push(id)
  }
  return ids
}

/** Cancel all scheduled notifications */
export async function cancelAllNotifications(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync()
}
```

### use-rest-timer.ts updates

Add notification scheduling when rest starts, cancel when skipped:
- On `startRest()`: call `scheduleRestTimerNotification(duration)` and store the notification ID
- On `skipRest()`: call `cancelNotification(id)` to cancel the pending notification
- On timer end (natural): notification fires automatically (already scheduled)
- Import notification helpers from `../lib/notifications`

### _layout.tsx update

Call `configureNotifications()` inside the init function, before setting `ready(true)`. Also call `requestNotificationPermissions()` (fire-and-forget, don't block on it).

---

## Task 27: Workout Reminders in Settings

Add workout reminder configuration to the Settings screen — pick days and time.

**Files:**
- Create `packages/mobile/lib/reminder-settings.ts`
- Update `packages/mobile/app/(tabs)/settings.tsx`

### reminder-settings.ts

Persists reminder config in SecureStore:

```typescript
import * as SecureStore from "expo-secure-store"

const REMINDER_KEY = "skwotty-reminder-settings"

export interface ReminderSettings {
  enabled: boolean
  hour: number    // 0-23
  minute: number  // 0-59
  weekdays: number[] // 1=Sun, 2=Mon, ..., 7=Sat
}

const DEFAULT_SETTINGS: ReminderSettings = {
  enabled: false,
  hour: 18,
  minute: 0,
  weekdays: [2, 3, 4, 5, 6], // Mon-Fri
}

export async function getReminderSettings(): Promise<ReminderSettings> {
  const json = await SecureStore.getItemAsync(REMINDER_KEY)
  return json ? JSON.parse(json) : DEFAULT_SETTINGS
}

export async function saveReminderSettings(settings: ReminderSettings): Promise<void> {
  await SecureStore.setItemAsync(REMINDER_KEY, JSON.stringify(settings))
}
```

### settings.tsx updates

Add a "Reminders" section between Sync and About:

```
[Section: Reminders]
  [Toggle: Enable Workout Reminders]
  if enabled:
    [Time picker row: "Reminder Time" → shows hour:minute, tappable]
    [Day selector: row of 7 day buttons (S M T W T F S), toggleable]
```

When reminder settings change:
1. Cancel all existing notifications
2. If enabled, schedule new weekly notifications for each selected weekday at the chosen time
3. Save settings to SecureStore

Use a simple time display (e.g. "6:00 PM") that opens a modal or inline picker when tapped. For simplicity, use two TextInputs (hour/minute) or a Pressable that cycles through common times.

---

## Task 28: Progress Photos

Camera capture and photo gallery for tracking physique progress.

**Files:**
- Create `packages/mobile/lib/photo-storage.ts`
- Create `packages/mobile/hooks/use-progress-photos.ts`
- Create `packages/mobile/components/photos/photo-capture-modal.tsx`
- Create `packages/mobile/components/photos/photo-gallery.tsx`
- Create `packages/mobile/app/(tabs)/photos.tsx` (or add as a section in settings/dashboard)

### photo-storage.ts

Uses expo-file-system to store photos locally:

```typescript
import * as FileSystem from "expo-file-system"

const PHOTO_DIR = `${FileSystem.documentDirectory}progress-photos/`

export interface ProgressPhoto {
  id: string
  uri: string
  date: string // ISO timestamp
  note?: string
}

const PHOTO_INDEX_FILE = `${PHOTO_DIR}index.json`

export async function ensurePhotoDir(): Promise<void> {
  const info = await FileSystem.getInfoAsync(PHOTO_DIR)
  if (!info.exists) await FileSystem.makeDirectoryAsync(PHOTO_DIR, { intermediates: true })
}

export async function getPhotoIndex(): Promise<ProgressPhoto[]> {
  await ensurePhotoDir()
  const info = await FileSystem.getInfoAsync(PHOTO_INDEX_FILE)
  if (!info.exists) return []
  const json = await FileSystem.readAsStringAsync(PHOTO_INDEX_FILE)
  return JSON.parse(json)
}

async function savePhotoIndex(photos: ProgressPhoto[]): Promise<void> {
  await FileSystem.writeAsStringAsync(PHOTO_INDEX_FILE, JSON.stringify(photos))
}

export async function saveProgressPhoto(tempUri: string, note?: string): Promise<ProgressPhoto> {
  await ensurePhotoDir()
  const id = Date.now().toString()
  const ext = tempUri.includes(".png") ? "png" : "jpg"
  const permanentUri = `${PHOTO_DIR}${id}.${ext}`
  await FileSystem.copyAsync({ from: tempUri, to: permanentUri })

  const photo: ProgressPhoto = {
    id,
    uri: permanentUri,
    date: new Date().toISOString(),
    note,
  }

  const photos = await getPhotoIndex()
  photos.unshift(photo)
  await savePhotoIndex(photos)
  return photo
}

export async function deleteProgressPhoto(id: string): Promise<void> {
  const photos = await getPhotoIndex()
  const photo = photos.find(p => p.id === id)
  if (photo) {
    await FileSystem.deleteAsync(photo.uri, { idempotent: true })
    await savePhotoIndex(photos.filter(p => p.id !== id))
  }
}
```

### use-progress-photos.ts

TanStack Query hook for photos:

```typescript
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { getPhotoIndex, saveProgressPhoto, deleteProgressPhoto } from "../lib/photo-storage"

export function useProgressPhotos() {
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: ["progress-photos"],
    queryFn: getPhotoIndex,
  })

  const addPhoto = useMutation({
    mutationFn: ({ uri, note }: { uri: string; note?: string }) =>
      saveProgressPhoto(uri, note),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["progress-photos"] }),
  })

  const removePhoto = useMutation({
    mutationFn: (id: string) => deleteProgressPhoto(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["progress-photos"] }),
  })

  return { photos: query.data ?? [], isLoading: query.isLoading, addPhoto, removePhoto }
}
```

### photo-capture-modal.tsx

Uses expo-image-picker (camera or gallery):

```typescript
import * as ImagePicker from "expo-image-picker"
```

- "Take Photo" button → `ImagePicker.launchCameraAsync({ quality: 0.8, allowsEditing: true })`
- "Choose from Library" button → `ImagePicker.launchImageLibraryAsync({ quality: 0.8, allowsEditing: true })`
- On success: show preview with optional note input, then save

### photo-gallery.tsx

Grid display of progress photos:
- FlatList with numColumns={3}
- Each cell: Image with date overlay
- Tap: full-screen preview with note and delete option
- Sort by date (newest first)

### photos.tsx tab (or section)

Decision: Add a simple "Photos" screen accessible from settings or as a floating action. Since the tab bar already has 5 tabs, add it as a stack route rather than a tab:

- Create `packages/mobile/app/photos.tsx` (not in tabs)
- Add a "Progress Photos" row in Settings that navigates to this screen
- The screen shows the photo gallery with an add button

---

## Task 29: HealthKit / Health Connect Integration

Write completed workouts to Apple Health (iOS) and Health Connect (Android).

**Files:**
- Create `packages/mobile/lib/health.ts`
- Update `packages/mobile/app/(tabs)/settings.tsx` (health toggle)

### health.ts

Note: expo doesn't have a built-in HealthKit module. We need `react-native-health` (iOS) or `react-native-health-connect` (Android). Since these require native modules and EAS Build, this task creates the abstraction layer and stubs, with actual native integration deferred to when we have a dev build.

For now, create a platform-checked abstraction:

```typescript
import { Platform } from "react-native"

export interface HealthService {
  isAvailable(): Promise<boolean>
  requestPermissions(): Promise<boolean>
  writeWorkout(data: {
    startDate: Date
    endDate: Date
    durationMinutes: number
    caloriesEstimate?: number
    exerciseType: string
  }): Promise<void>
}

/**
 * Stub health service — actual HealthKit/Health Connect integration
 * requires native modules (react-native-health / react-native-health-connect)
 * which need EAS Build. This stub allows the UI to be built now.
 */
export function createHealthService(): HealthService {
  return {
    async isAvailable() {
      // Will check for HealthKit (iOS) or Health Connect (Android)
      return false // Stub: not available until native modules installed
    },
    async requestPermissions() {
      return false
    },
    async writeWorkout(_data) {
      console.log("Health integration not yet available — needs native build")
    },
  }
}

export const healthService = createHealthService()
```

### settings.tsx update

Add a "Health" section:

```
[Section: Health]
  [HealthKit / Health Connect status]
  if available:
    [Toggle: Write workouts to Health]
    [Status: "Connected" or "Not connected"]
  else:
    [Info: "Health integration requires a development build"]
```

This section uses `healthService.isAvailable()` on mount and shows appropriate UI.

---

## Commit Strategy

1. `feat(mobile): add notification service and rest timer background alerts`
2. `feat(mobile): add workout reminder scheduling in settings`
3. `feat(mobile): add progress photo capture and gallery`
4. `feat(mobile): add health integration stub and settings UI`
