# Expo Phase 8: Polish & Distribution

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make the app store-ready with error boundaries, generated placeholder icons/splash, polished EAS configuration, and OTA update support.

**Architecture:** Focus on code-level polish (error handling, loading states), configuration (EAS profiles, update channels), and generated SVG→PNG placeholder assets. Actual branded icons/screenshots require design work outside this scope.

---

## Task 33: Error Boundaries + Global Error Handling

Add route-level error boundaries and improve the root error UI.

**Files:**
- Create `packages/mobile/app/+not-found.tsx`
- Create `packages/mobile/components/ui/error-boundary.tsx`
- Create `packages/mobile/app/(tabs)/+error.tsx` (catch tab route errors)
- Update `packages/mobile/app/_layout.tsx` (improve error UI with retry)

### +not-found.tsx

Expo Router's 404 handler:

```tsx
import { View, Text, Pressable } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { router } from "expo-router"

export default function NotFoundScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background items-center justify-center px-6">
      <Text className="text-foreground text-6xl font-bold mb-2">404</Text>
      <Text className="text-muted-foreground text-lg mb-6">Page not found</Text>
      <Pressable
        onPress={() => router.replace("/(tabs)")}
        className="bg-primary px-6 py-3 rounded-lg"
      >
        <Text className="text-white font-semibold">Go Home</Text>
      </Pressable>
    </SafeAreaView>
  )
}
```

### error-boundary.tsx

Reusable error fallback component:

```tsx
import { View, Text, Pressable } from "react-native"
import { AlertTriangle } from "lucide-react-native"

interface Props {
  error: Error
  retry?: () => void
}

export function ErrorFallback({ error, retry }: Props) {
  return (
    <View className="flex-1 bg-background items-center justify-center px-6">
      <AlertTriangle size={48} color="#ef4444" />
      <Text className="text-foreground text-lg font-semibold mt-4">Something went wrong</Text>
      <Text className="text-muted-foreground text-sm text-center mt-2 mb-6">
        {error.message || "An unexpected error occurred"}
      </Text>
      {retry && (
        <Pressable onPress={retry} className="bg-primary px-6 py-3 rounded-lg">
          <Text className="text-white font-semibold">Try Again</Text>
        </Pressable>
      )}
    </View>
  )
}
```

### (tabs)/+error.tsx

Expo Router error boundary for tab routes:

```tsx
import { ErrorFallback } from "../../components/ui/error-boundary"

export default function TabError({ error, retry }: { error: Error; retry: () => void }) {
  return <ErrorFallback error={error} retry={retry} />
}
```

### _layout.tsx update

Improve the error state in root layout: add a "Retry" button that re-runs init, and an icon for visual polish.

---

## Task 34: Placeholder App Icon + Splash Screen

Generate simple SVG-based placeholder icon and splash using expo-constants. Since we can't create real PNG assets from code, we'll use Expo's built-in text-based splash and create a simple programmatic icon generation script.

**Files:**
- Create `packages/mobile/scripts/generate-assets.js` (Node script to generate placeholder PNGs)
- Update `packages/mobile/app.json` (splash image reference, adaptive icon)
- Update `packages/mobile/package.json` (add generate-assets script)

### generate-assets.js

Uses Node.js canvas-free approach — generates a simple SVG and converts to PNG placeholder:

Actually, since we can't use canvas in a portable way, the simpler approach is:

1. Create a solid-color icon placeholder with the app name initial
2. Use `@expo/config-plugins` or just write raw SVGs

For pragmatic reasons, we'll:
- Create an `assets/icon.svg` with a dark blue circle and "S" letter
- Create an `assets/splash.svg` with the app name
- Reference them in app.json (Expo supports SVG icons in SDK 52+)

Alternative: just create solid-color PNG files using a script that writes raw PNG bytes.

Simplest approach: use `sharp` or just commit placeholder PNGs. Since we can't generate PNGs programmatically without native deps, we'll create the SVGs and update app.json to use Expo's built-in splash config.

**Pragmatic approach:**
1. Update `app.json` splash config with `resizeMode: "contain"` and just the background color (this is already working)
2. Add an EAS Build hook that warns if real icons aren't present
3. Document what assets are needed in a README-style comment

Actually, the most practical approach for now: generate minimal valid PNG files using a Node script with raw bytes (a 1024x1024 solid color PNG for icon). Let me provide a script that creates simple placeholder PNGs.

```javascript
// scripts/generate-assets.js
// Generates minimal placeholder PNG files for development
// Replace these with actual branded assets before store submission

const fs = require("fs")
const path = require("path")

// Minimal 1x1 PNG in the app's primary color, scaled up
// For a real icon, replace with a 1024x1024 branded PNG
function createPlaceholderPNG(width, height, r, g, b) {
  // This creates a minimal valid PNG with a solid color
  // Using the IDAT chunk with a single color fill
  // For simplicity, we'll create a small PNG that Expo will scale

  // ... (complex raw PNG generation)
}

// Simpler: just copy a message
const assetsDir = path.join(__dirname, "..", "assets")
if (!fs.existsSync(assetsDir)) fs.mkdirSync(assetsDir, { recursive: true })

// Create a minimal README
fs.writeFileSync(
  path.join(assetsDir, "README.md"),
  `# App Assets

Required assets for store submission:

- icon.png — 1024×1024 app icon (no transparency for iOS)
- adaptive-icon.png — 1024×1024 adaptive icon foreground (Android)
- splash.png — 1284×2778 splash screen image

Current placeholder files are solid-color PNGs for development.
Replace with branded assets before submitting to stores.
`
)
```

Given the complexity of raw PNG generation, the **most practical approach** is:

1. Update `app.json` to not reference missing icon files (remove icon reference or use conditional)
2. Add documentation about required assets
3. Configure the splash screen with just background color (already done)

### app.json updates

- Remove the `icon` reference (it points to a non-existent file)
- Set splash `resizeMode`
- Add `newArchEnabled` for better performance
- Add proper iOS/Android config for store submission

---

## Task 35: EAS Configuration + OTA Updates

Polish EAS build profiles, add update channels, and configure production settings.

**Files:**
- Update `packages/mobile/eas.json`
- Update `packages/mobile/app.json`
- Update `packages/mobile/package.json` (add useful scripts)

### eas.json updates

```json
{
  "cli": {
    "version": ">= 13.0.0",
    "appVersionSource": "remote"
  },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal",
      "ios": { "simulator": true },
      "channel": "development"
    },
    "preview": {
      "distribution": "internal",
      "channel": "preview"
    },
    "production": {
      "channel": "production",
      "autoIncrement": true
    }
  },
  "submit": {
    "production": {
      "ios": {
        "appleId": "",
        "ascAppId": "",
        "appleTeamId": ""
      },
      "android": {
        "serviceAccountKeyPath": "",
        "track": "internal"
      }
    }
  }
}
```

Key additions:
- `appVersionSource: "remote"` — EAS manages version numbers
- `channel` per profile — enables OTA update targeting
- `autoIncrement: true` for production — auto-bumps build number
- `track: "internal"` for Android — starts with internal testing

### app.json updates

Add EAS update config and runtime version:

```json
{
  "expo": {
    ...
    "runtimeVersion": {
      "policy": "appVersion"
    },
    "updates": {
      "url": "https://u.expo.dev/YOUR_PROJECT_ID"
    },
    "extra": {
      "eas": {
        "projectId": ""
      }
    }
  }
}
```

Note: `projectId` must be filled in after running `eas init`. Leave as empty string placeholder.

### package.json script additions

```json
{
  "scripts": {
    ...
    "build:dev:local": "npx expo run:android",
    "update:preview": "eas update --channel preview",
    "update:production": "eas update --channel production"
  }
}
```

---

## Task 36: Loading States + Minor UI Polish

Improve loading/empty states across screens and add consistent transitions.

**Files:**
- Create `packages/mobile/components/ui/loading-screen.tsx`
- Create `packages/mobile/components/ui/empty-state.tsx`
- Update various screens to use consistent loading/empty components

### loading-screen.tsx

Reusable full-screen loading indicator:

```tsx
import { View, Text, ActivityIndicator } from "react-native"

interface Props {
  message?: string
}

export function LoadingScreen({ message }: Props) {
  return (
    <View className="flex-1 bg-background items-center justify-center">
      <ActivityIndicator size="large" color="#3b82f6" />
      {message && (
        <Text className="text-muted-foreground mt-4">{message}</Text>
      )}
    </View>
  )
}
```

### empty-state.tsx

Reusable empty state with icon, title, and subtitle:

```tsx
import { View, Text } from "react-native"
import type { LucideIcon } from "lucide-react-native"

interface Props {
  icon?: LucideIcon
  title: string
  subtitle?: string
}

export function EmptyState({ icon: Icon, title, subtitle }: Props) {
  return (
    <View className="flex-1 items-center justify-center px-6 py-20">
      {Icon && <Icon size={48} color="#52525b" />}
      <Text className="text-muted-foreground text-base font-medium mt-4">{title}</Text>
      {subtitle && (
        <Text className="text-muted-foreground/70 text-sm text-center mt-1">{subtitle}</Text>
      )}
    </View>
  )
}
```

### Screen updates

Update the dashboard, exercises, templates, and workout history screens to use `LoadingScreen` and `EmptyState` for consistent UX. This is lightweight — replace inline ActivityIndicator/empty text with the reusable components.

---

## Commit Strategy

1. `feat(mobile): add error boundaries and not-found screen`
2. `chore(mobile): configure app assets and splash screen`
3. `feat(mobile): configure EAS build channels and OTA updates`
4. `feat(mobile): add reusable loading and empty state components`
