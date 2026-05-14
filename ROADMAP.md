# Skwotty Platform Roadmap

This document captures the strategic vision for evolving Skwotty from a Next.js monolith into a local-first, plugin-driven, multi-platform fitness ecosystem. It records all approaches considered, the selected direction, and the technical reasoning behind each decision.

> **Philosophy:** The fitness app ecosystem is filled with walled gardens. Skwotty takes the Obsidian approach — your data is yours, the app is open-source, and the community extends it. We win by being open-handed, not by locking users in.

---

## Table of Contents

1. [Framework Migration: Next.js to Vite](#1-framework-migration-nextjs-to-vite)
2. [Data Architecture: Local-First](#2-data-architecture-local-first)
3. [Plugin Ecosystem](#3-plugin-ecosystem)
4. [Multi-Platform Strategy](#4-multi-platform-strategy)
5. [Photo & Video Media](#5-photo--video-media)
6. [Third-Party Integrations](#6-third-party-integrations)
7. [Backend Architecture](#7-backend-architecture)
8. [Monorepo Structure](#8-monorepo-structure)
9. [Risk Mitigation: Data Integrity & Plugin Safety](#9-risk-mitigation-data-integrity--plugin-safety)
10. [Existing User Migration](#10-existing-user-migration)
11. [Infrastructure & Pricing Strategy](#11-infrastructure--pricing-strategy)

---

## 1. Framework Migration: Next.js to Vite

### Why move off Next.js?

The local-first architecture means business logic runs on-device, not on a server. Next.js is a server-first framework — SSR, server components, API routes, middleware — none of which are needed when the app is a client-side SPA bundled into Capacitor and Tauri shells.

Keeping Next.js would mean running it in static export mode (`output: 'export'`), carrying the weight and opinions of a server framework we're not using.

### Options Considered

| Approach | Description | Verdict |
|----------|-------------|---------|
| **Stay on Next.js (static export)** | Use `output: 'export'` to generate a static SPA. Keep file-based routing. | Possible, but you're fighting the framework. Build complexity, server-component linting errors, limited Capacitor/Tauri integration. |
| **Vite + React Router** | Purpose-built SPA tooling. Fast builds, simple config, first-class Capacitor/Tauri templates. React Router v7 provides file-based routing if desired. | Considered. Massive community (14.5M downloads/week), but the best features (type generation, file-based routing, loaders) require framework mode, which has SPA limitations. Library mode loses route-level data loading and type safety. |
| **Vite + TanStack Router** | Purpose-built SPA router with first-class TanStack Query integration, Zod-validated search params, and full type safety from path to component. | **Selected.** |

### Selected: Vite + TanStack Router

### Why TanStack Router over React Router

The decision came down to a detailed evaluation of both routers in the context of Skwotty's architecture: a pure SPA, already using TanStack Query and Zod, with complex URL state needs.

**React Router v7's split identity problem:**

React Router v7 ships in two modes — library mode (the classic drop-in router) and framework mode (formerly Remix). The best features (type generation, file-based routing, route-level loaders) only exist in framework mode. But in SPA mode (`ssr: false`), framework mode restricts loaders to only the root route unless you configure prerendering. Library mode has no loaders, no file-based routing, and params are `Record<string, string | undefined>` with no type narrowing.

This means with React Router you either get a bare-bones router (library mode) or carry a server framework's opinions without using the server (framework mode). TanStack Router has no such split — every feature works in SPA mode by default.

**TanStack Query integration is first-class:**

TanStack Router was designed to compose with TanStack Query. The router passes `queryClient` through context, and route loaders can prefetch queries before components mount:

```ts
export const Route = createFileRoute('/workout/$workoutId')({
  loader: ({ context, params }) => {
    // Prefetch before component renders — no loading waterfall
    context.queryClient.prefetchQuery(workoutQueryOptions(params.workoutId))
  },
  pendingComponent: () => <WorkoutSkeleton />,
  pendingMs: 500,  // wait 500ms before showing pending UI
})
```

Setting `preloadStaleTime: 0` on the router delegates all cache decisions to TanStack Query. This means our existing `queryKeys` factory, `optimistic()` helper, and cache invalidation patterns all work unchanged. Preloading also fires on link hover — by the time the user clicks, data is already cached.

React Router library mode has zero router-level prefetching. Data fetching happens entirely in components, which means waterfall requests (component mounts → query starts → loading spinner → data arrives).

**Search params with Zod (we already use Zod):**

TanStack Router treats search params as validated, typed state — not raw strings. You define a schema per route:

```ts
const exerciseSearchSchema = z.object({
  page: z.number().int().positive().catch(1),
  category: z.enum(['all', 'chest', 'back', 'legs']).catch('all'),
  search: z.string().optional(),
  sortBy: z.enum(['name', 'lastUsed', 'muscleGroup']).catch('name'),
})

export const Route = createFileRoute('/exercises')({
  validateSearch: zodValidator(exerciseSearchSchema),
  component: ExerciseList,
})

function ExerciseList() {
  const { page, category, search, sortBy } = Route.useSearch()
  // ^ All fully typed: page is number, category is the enum union
  const navigate = Route.useNavigate()
  const handlePageChange = (newPage: number) => {
    navigate({ search: (prev) => ({ ...prev, page: newPage }) })
    // ^ Type-checked — cannot set page to a string
  }
}
```

The `loaderDeps` API ties search params to data loading — changing `?page=2` automatically re-runs the loader. React Router gives you `URLSearchParams` (raw strings, no validation). You'd need third-party packages like `nuqs` or `react-router-typesafe-routes` to approach this.

**Full type safety from path to component:**

Route path → params → search params → loader deps → loader data → component. If you rename a param in the path, TypeScript errors appear everywhere it's referenced. This is built into the core via the Vite plugin's route tree generation — no code generation step, no separate `.d.ts` files.

**Devtools that pair with React Query Devtools:**

TanStack Router has a dedicated devtools panel showing route matches, params, search state, and navigation history — viewable alongside the React Query cache. React Router has no official devtools.

**Comparison summary:**

| Dimension | React Router v7 (Library) | React Router v7 (Framework SPA) | TanStack Router |
|-----------|--------------------------|--------------------------------|-----------------|
| Type-safe params | Manual / 3rd party | Code-generated | Built-in, inferred |
| Type-safe search params | No | No (3rd party needed) | Built-in with Zod |
| File-based routing | No | Yes | Yes (Vite plugin) |
| Route-level loaders | No | Root only (SPA mode) | All routes |
| TanStack Query integration | Manual, component-level | Limited in SPA mode | First-party, with context + prefetch |
| Preload on hover | No | Limited | Built-in |
| Pending UI per route | No | Partial | Full (pendingMs, pendingMinMs, pendingComponent) |
| Devtools | None | None | Full devtools panel |
| Bundle (core, gzipped) | ~15 kB | ~15 kB + framework | ~25-28 kB |
| NPM downloads/week | 14.5M (combined) | 14.5M (combined) | 771K |
| Maturity | 10+ years | 1-2 years (as framework) | 2 years (v1) |

**The trade-off we're accepting:** TanStack Router has a smaller community (771K vs 14.5M weekly downloads) and fewer Stack Overflow answers. But we're already invested in the TanStack ecosystem with Query, the same team maintains both, and the technical advantages for our SPA use case are substantial.

### Technical Breakdown

**What transfers directly (no rewrite):**
- All React components (already `"use client"` in most places)
- TanStack Query hooks, query keys, optimistic update patterns
- Tailwind CSS v4 styles and theme
- Zod DTOs and validation schemas (reusable as search param validators)
- All UI components (shadcn/radix-based)
- dnd-kit, Recharts, Lucide icons — all framework-agnostic

**What changes:**
- `next/navigation` → TanStack Router's `useNavigate`, `Route.useParams`, `Route.useSearch`
- `next/link` → TanStack Router's `<Link>`
- `next/image` → standard `<img>` (or a lightweight lazy-loading wrapper)
- File-based routing in `src/app/` → TanStack Router file routes in `src/routes/` (Vite plugin generates route tree)
- `src/app/api/` routes → deleted entirely (business logic moves into `core` package)
- NextAuth → a lighter auth solution (see Backend Architecture section)
- `next.config.ts` → `vite.config.ts` with `TanStackRouterVite()` plugin
- Auth guards → `beforeLoad` on root/layout routes
- Loading states → `pendingComponent` per route

**Why Vite:**
- Sub-second HMR, fast production builds
- Native ESM — no bundler magic to debug
- Capacitor's official starter uses Vite
- Tauri's official starter uses Vite
- Plugin ecosystem (Vite plugins) is mature
- Simple mental model — it's just a dev server and a bundler
- TanStack Router's file-based routing requires the Vite plugin

---

## 2. Data Architecture: Local-First

### The Core Idea

Every user's data (workouts, exercises, templates, programs, PRs, settings) lives in a SQLite database on their device. The app reads and writes locally. Sync to the cloud is optional — for cross-device access, backups, and social features like coaching.

Users own their data completely. They can back up their SQLite file, edit it with DB Browser, import/export exercise libraries as JSON, and share data packs with others.

### Options Considered

| Approach | Description | Verdict |
|----------|-------------|---------|
| **A: SQLite Everywhere + Sync Engine** | Each client runs SQLite. A sync server reconciles changes via CRDTs or operational transforms. Data is local-first, sync is additive. | **Selected.** |
| **B: Offline-Capable API Client + Server** | Traditional API server with offline caching and mutation queues on the client. Server is source of truth. | Simpler to build, but not truly local-first. "Offline tolerant" rather than "offline native." |
| **C: Hybrid — Local for Workouts, Server for Social** | Workout engine is local-first, coaching/programs use a traditional API. | Pragmatic middle ground, but two data patterns to maintain. |

### Selected: SQLite Everywhere + Sync Engine

### Technical Breakdown

**On-device database:**
- **Web/PWA:** SQLite compiled to WASM via `sql.js` or `wa-sqlite`. Data stored in Origin Private File System (OPFS) for persistence.
- **Mobile (Capacitor):** Native SQLite via `@capacitor-community/sqlite`. Fastest option, full OS-level file access.
- **Desktop (Tauri):** Native SQLite via Tauri's Rust backend or `better-sqlite3`.

**Sync engine — libraries to evaluate:**
- **CR-SQLite** — CRDT-enabled SQLite extension. Designed specifically for this use case. Each table gets conflict-free merge semantics. Most aligned with our architecture.
- **PowerSync** — Managed sync service for SQLite. Handles the hard parts (conflict resolution, ordering) as a service. Faster to ship, but adds a dependency.
- **ElectricSQL** — Postgres-to-SQLite active replication. Shape-based sync. Requires Postgres on the server side.
- **Automerge / Yjs** — Lower-level CRDT libraries. Maximum control, maximum effort.

**Schema migrations on-device:**
This is one of the harder problems. When you push a new app version with schema changes, every user's local SQLite database needs to migrate. Approaches:
- Embed migration scripts in the app bundle
- Run migrations on app startup before the UI loads
- Version the schema in a metadata table, apply migrations incrementally
- Prisma Migrate won't work on-device — need a lighter migration runner

**User-owned data — exercise library example:**
Instead of seeding 55 exercises into a database on first run, the app ships with a default `exercises.json`. Users can:
- Replace it with their own exercise library
- Import community exercise packs (e.g., "Olympic Weightlifting Pack", "PT Rehab Pack")
- Export their custom exercises to share with others
- Edit exercise definitions freely — the app is a lens on the data, not a lock

**Why this approach:**
- Works fully offline — critical in a gym with bad signal
- Instant UI — no network latency, all reads are local
- Data sovereignty — users own a file, not an account on someone's server
- Natural monetization — sync is a premium feature (the Obsidian model)
- Plugin-friendly — plugins read/write the same local database

---

## 3. Plugin Ecosystem

### The Core Idea

Plugins are JavaScript/TypeScript bundles that run in the same process as the app with full access to the data layer, UI, and event system. This is the Obsidian model — maximum power, maximum flexibility.

### Options Considered

| Approach | Description | Verdict |
|----------|-------------|---------|
| **A: Embedded Runtime (Obsidian model)** | Plugins run in the same process. Full access to data, UI, events. A bad plugin can crash the app. | **Selected.** |
| **B: Sandboxed with Rich API (Figma model)** | Plugins run in iframes/workers. Communicate via message passing. Safe but limited — can't deeply integrate into the UI. | Too restrictive for "maximum power" goal. |
| **C: Hybrid — Trusted Core + Sandboxed Community** | Two tiers: verified plugins get full access, community plugins are sandboxed. | Two runtimes to maintain. Community developers feel like second-class citizens. |

### Selected: Embedded Runtime (Maximum Power)

### Technical Breakdown

**Plugin API surface:**

```ts
export default class MyPlugin extends SkwottyPlugin {
  async onLoad() {
    // Data access — read/write workouts, exercises, sets, PRs, settings
    const workouts = await this.app.data.workouts.list();

    // Events — hook into the workout lifecycle
    this.app.on("workout:completed", (workout) => { /* ... */ });
    this.app.on("set:completed", (set) => { /* ... */ });
    this.app.on("pr:detected", (pr) => { /* ... */ });

    // UI extension points
    this.registerView("my-panel", () => new MyCustomPanel());
    this.registerMetric("bar-speed", { label: "Bar Speed", type: "number" });
    this.addSettingsTab(new MySettingsTab());
    this.addCommand({ id: "do-thing", name: "Do Thing", callback: () => {} });

    // Per-plugin storage
    await this.storage.set("lastSync", Date.now());

    // Inter-plugin communication
    this.exposeApi({ getVelocityData: () => this.velocityData });
  }

  async onUnload() {
    // Clean up everything onLoad() registered
  }
}
```

**Extension points the core app exposes:**

| Extension Point | What Plugins Can Do |
|-----------------|---------------------|
| **Commands** | Add entries to a command palette |
| **Views / Panels** | Add custom pages, sidebar panels, dashboard widgets |
| **Workout decorators** | Add custom metrics to sets (bar speed, tempo, heart rate) |
| **Exercise metadata** | Add custom fields to exercise definitions |
| **Event hooks** | React to workout lifecycle events (created, started, set completed, finished, PR detected) |
| **Data processors** | Transform data in pipelines (export formatters, analytics calculators) |
| **Settings tabs** | Per-plugin configuration UI |
| **Themes** | Custom CSS themes (dark, light, high-contrast, etc.) |

**Plugin manifest:**

```json
{
  "id": "velocity-tracker",
  "name": "Velocity Based Training",
  "version": "1.0.0",
  "minAppVersion": "2.0.0",
  "author": "community-member",
  "description": "Track bar speed with a Bluetooth sensor",
  "main": "main.js",
  "permissions": ["bluetooth", "storage"]
}
```

**Plugin lifecycle:**
1. User installs plugin (from registry or local file)
2. Plugin bundle + manifest saved to local plugin directory
3. On app startup, plugin manager loads enabled plugins
4. `onLoad()` called — plugin registers its extensions
5. User can disable/enable without app restart (hot reload)
6. `onUnload()` must fully undo everything `onLoad()` did

**Plugin distribution:**
- **Registry:** A GitHub repository (like `obsidian-releases`) where plugin authors submit PRs with their manifest. Community review process.
- **In-app browser:** Users discover and install plugins from within the app
- **Manual install:** Power users can drop a plugin folder into their local directory
- **Official plugins:** A handful of first-party plugins ship pre-installed (Apple Health, import/export)

**The iOS constraint:**
Apple restricts dynamic code execution (`eval`, `new Function`, dynamic `import()`). Obsidian solves this by running the app in a WebView — the "native" app is a web app, so JavaScript execution is handled by the WebView engine, not the native runtime. This is why the Capacitor/WebView approach for mobile is essential — it's what makes the plugin system possible on iOS.

**Why this approach:**
- Obsidian proved this model creates explosive ecosystem growth (2000+ plugins)
- Maximum power attracts serious developers who build serious tools
- Simple execution model — no serialization overhead, direct function calls
- Plugin authors use the same tech stack as the core app (TypeScript, React)

---

## 4. Multi-Platform Strategy

### The Core Idea

The app is a web app (React SPA) at its core. It runs in a browser for web, inside a Capacitor WebView for mobile, and optionally inside Tauri for desktop. One codebase, all platforms.

### Options Considered

| Approach | Description | Verdict |
|----------|-------------|---------|
| **A: WebView Shell (Obsidian model)** | React SPA wrapped in Capacitor (mobile) and Tauri (desktop). Same codebase everywhere. | **Selected.** |
| **B: React Native + WebView Plugin Host** | Native UI via React Native, plugins run in an embedded WebView. | Native feel, but two rendering targets. Plugins can't modify native UI — breaks the "maximum power" promise. |
| **C: PWA Only** | No native apps. Web app as a PWA with offline support. | Simplest, but no App Store presence, limited native API access, iOS Safari limitations. |
| **D: Tauri Mobile** | Tauri v2 for both desktop and mobile. Rust backend, smaller binaries. | Promising but Tauri mobile is still maturing. Worth watching. |

### Selected: WebView Shell (Capacitor for Mobile)

### Technical Breakdown

**Platform targets:**
- **Web:** React SPA served statically (Vite build → static files → any CDN)
- **iOS / Android:** Capacitor wraps the same SPA in a native shell with WebView
- **Desktop (optional):** Tauri wraps the SPA with a Rust backend for native file access
- **PWA:** Same SPA with a service worker for offline caching (progressive enhancement)

**Why this guarantees plugin compatibility:**
Plugins are JavaScript. The app is JavaScript. On every platform, the same JS engine runs both. A plugin written once works on web, iOS, Android, and desktop without modification. This is the same reason Obsidian plugins work on mobile — because the mobile app is the web app.

**Platform adaptation layer:**
The vast majority of UI code is shared. A thin adaptation layer handles the few places where platforms differ:

```
src/
├── components/
│   ├── workout/              # Shared everywhere
│   ├── layout/
│   │   ├── Navigation.tsx    # Sidebar on desktop, bottom tabs on mobile
│   │   └── Sheet.tsx         # Modal on desktop, slide-up sheet on mobile
│   └── ui/                   # Shared primitives
├── platform/
│   ├── usePlatform()         # Returns "web" | "ios" | "android" | "desktop"
│   ├── useCamera()           # Web: file input | Mobile: native camera
│   ├── useHaptics()          # Web: no-op | Mobile: vibration feedback
│   ├── useNativeShare()      # Web Share API or native share sheet
│   └── useHealthKit()        # iOS only, no-op elsewhere
```

**What differs per platform:**
- **Navigation:** Desktop/web → sidebar. Mobile → bottom tab bar or swipe gestures.
- **Modals:** Desktop → centered modal overlay. Mobile → full-screen slide-up sheet.
- **Input:** Mobile → numeric keypad for weight/reps. Desktop → standard inputs.
- **Native features:** Camera, haptics, HealthKit, file system — accessed through Capacitor plugins with web fallbacks.

**Complexity cost:**
Roughly 10-15% more code than a web-only app. Mostly in the platform adaptation layer and Capacitor bridge code. Nowhere near the 2x of maintaining separate native apps.

**Why this approach:**
- Obsidian proved a WebView-based app can feel great on mobile
- One codebase = one set of bugs to fix, one feature set to maintain
- Plugins work everywhere without platform-specific builds
- Capacitor is battle-tested (Ionic team, large ecosystem of native plugins)
- Your existing React + Tailwind frontend transfers almost entirely

---

## 5. Photo & Video Media

### The Core Idea

Media files (progress photos, form check videos, exercise demos) are stored on-device by default. Cloud sync for media is optional and could be a premium feature.

### Options Considered

| Approach | Description | Verdict |
|----------|-------------|---------|
| **A: Local-First Media (Obsidian model)** | All media on-device. Like Obsidian vault attachments. Sync is optional. | Private and free, but syncing large video files across devices is expensive and slow. |
| **B: Cloud Media with Local Cache** | Media uploads to S3/R2. App caches locally. Server handles thumbnails and transcoding. | Simple multi-device, but server costs scale and privacy is weaker. |
| **C: Hybrid — Local Default, Cloud Optional** | Media on-device by default. Users opt in to cloud sync. Per-item sharing for coaching. | **Selected.** |

### Selected: Hybrid — Local Default, Cloud Sync Optional

### Technical Breakdown

**Use cases for media in Skwotty:**
- **Progress photos** — physique tracking over time (weekly/monthly comparisons)
- **Form check videos** — record a set, review technique, share with coach
- **Exercise library media** — custom exercises with user-recorded demo videos
- **Workout notes** — embed images in workout notes

**On-device storage by platform:**
- **Web/PWA:** Origin Private File System (OPFS) for binary blobs, or IndexedDB with blob storage
- **Mobile (Capacitor):** Native filesystem — app's documents directory via `@capacitor/filesystem`
- **Desktop (Tauri):** Regular filesystem, user-visible folder (like Obsidian's vault)

**Media processing on-device:**
- Thumbnail generation via `<canvas>` API (extract a video frame, resize photos)
- Basic metadata extraction (dimensions, duration, file size)
- No server-side transcoding needed for local use

**Cloud sync (optional, premium):**
- **Metadata always syncs** (workout data, exercise definitions, PR records) — small payloads
- **Media sync is opt-in** — user chooses to sync photos/videos to access on other devices
- **Per-item sharing** — coach sends "share this video" which uploads that specific file
- **Storage backend:** Cloudflare R2 (S3-compatible, no egress fees) or similar

**Plugin opportunities with local media:**
- AI form analysis — run pose estimation on squat videos locally (TensorFlow.js / MediaPipe)
- Auto-tag progress photos by date and body measurements
- Generate timelapse compilations of progress photos
- Export highlight reels to social media
- Overlay bar path tracking on lift videos

**Why this approach:**
- Private by default — gym videos never leave your device unless you choose
- No server costs for storage until user opts into sync
- Works offline — take a video mid-workout, review it immediately
- Natural monetization path — media sync as a premium feature
- Plugin-friendly — plugins access media files like any other local data

---

## 6. Third-Party Integrations

### The Core Idea

Integrations with external services (Garmin, Apple Health, Strava, MyFitnessPal, Google Sheets) are just plugins. No special integration framework. A few "official" plugins ship pre-installed for the best out-of-box experience.

### Options Considered

| Approach | Description | Verdict |
|----------|-------------|---------|
| **A: Integrations Are Just Plugins** | No special system. Garmin, Apple Health, Strava — all plugins using the same plugin API. Community builds the long tail. | **Selected.** |
| **B: Core Integrations + Plugin Integrations** | High-value integrations (Apple Health, Google Fit) built into the app. Everything else is plugins. | More maintenance burden. Blurry line between "core" and "community." |
| **C: Webhook / Event Protocol** | External services subscribe to Skwotty events via webhooks. No code running in-app. | Requires internet. Doesn't work with local-first offline model. Less powerful than in-app plugins. |

### Selected: Integrations Are Just Plugins

### Technical Breakdown

**Official plugins (ship pre-installed, maintained by Skwotty team):**
- **Apple Health** — reads/writes workout data to HealthKit via Capacitor
- **Google Fit** — same for Android's health platform
- **Import / Export** — CSV, JSON export of all data; import from other apps
- **Backup** — automated local backups of the SQLite database

**Community plugin examples (built by third parties):**
- **Garmin Connect** — pull heart rate, steps, sleep data from Garmin's API
- **Strava** — auto-post completed workouts to Strava
- **MyFitnessPal** — pull nutrition/calorie data alongside workouts
- **Google Sheets** — export workout history to a spreadsheet
- **AI Coach** — send workout history to an LLM API for programming suggestions
- **Spotify** — control music playback during workouts
- **Bluetooth Sensors** — connect heart rate monitors, bar speed trackers
- **Social Sharing** — format and post workout summaries to social media

**Why integrations-as-plugins works:**
- Plugins already have full API access — no additional framework needed
- Community builds integrations for niche services the core team would never prioritize
- Keeps the core app lean — it does workouts, everything else is opt-in
- Users install only the integrations they actually use
- Proven model — Obsidian's community built 2000+ plugins including integrations for Calendar, Todoist, Readwise, Kindle, and dozens more

**Webhook support as a plugin:**
A community "Webhook Bridge" plugin could emit Skwotty events to external URLs, enabling Zapier/n8n/Make automations without building that into core. Best of all worlds.

---

## 7. Backend Architecture

### The Core Idea

In a local-first app, the "backend" is not a traditional API server. The bulk of business logic runs on-device. The server is a thin relay for sync, auth, and social features.

### Options Considered

| Approach | Description | Verdict |
|----------|-------------|---------|
| **A: Thin Sync Server + Fat Client** | Client contains the full service layer + SQLite. Server handles auth, sync relay, blob storage, plugin registry, coaching relay. | **Selected.** |
| **B: Traditional API Server + Offline Cache** | Extract services into a standalone API. Client makes fetch calls, caches for offline. Server is source of truth. | Not truly local-first. Server is required for full functionality. Doesn't match the vision. |
| **C: Hybrid — Local Engine + API for Social** | Workout engine is local-first. Coaching and social features use a traditional API. | Pragmatic, but two data patterns to maintain. |

### Selected: Thin Sync Server + Fat Client

### Technical Breakdown

**What runs on-device (the "fat client"):**
The existing service layer (~1500+ lines) moves from the Next.js server into the client app bundle. This includes:
- Workout CRUD, lifecycle management, PR detection
- Exercise library management
- Template and program logic
- Analytics calculations
- All Zod DTO validation
- SQLite database via Prisma (WASM for web, native for mobile)

**What runs on the server (the "thin sync server"):**

| Service | Purpose | Notes |
|---------|---------|-------|
| **Auth** | Sign up, login, JWT/session tokens | Needed for identity across devices |
| **Sync relay** | Receive changesets, store, relay to other devices | The core of multi-device support |
| **Blob storage** | Optional media sync | Premium feature, backed by S3/R2 |
| **Plugin registry** | List plugins, host downloads, metadata | Like Obsidian's community plugin list |
| **Coaching relay** | Connect coaches to clients, share encrypted data | Social feature that inherently needs a server |

**Server stack: Hono on Cloudflare Workers + D1 + R2**

See [Infrastructure & Pricing Strategy](#11-infrastructure--pricing-strategy) for the full evaluation of hosting options. The selected stack is Cloudflare's platform with Hono as the API framework.

**Account-optional architecture:**

The app works with zero account. No sign-up wall, no email verification, no password. Users download the app and start logging workouts immediately. Accounts only exist for features that inherently require server-side identity:

| Feature | Account Required? | Why |
|---------|-------------------|-----|
| Logging workouts | No | Local database |
| Exercise library | No | Local database |
| Templates & programs | No | Local database |
| PR tracking & analytics | No | Local database |
| Plugins (installing & using) | No | Downloaded to device |
| Photo/video capture | No | Local filesystem |
| **Cloud sync** | **Yes** | Server must know who you are to sync between devices |
| **Media sync** | **Yes** | Server stores blobs tied to an account |
| **Coaching** | **Yes** | Connecting two users requires identity |
| **Plugin publishing** | **Yes** | Registry needs an author identity |

This is the Obsidian model. Millions of Obsidian users have never created an account. The conversion funnel becomes: **use for free forever → love it → want sync → create account and pay.** By the time someone pays, they're deeply invested. No friction at the top of the funnel.

In the new architecture, the local app has no concept of "user" — there's just "the data on this device." The sync server introduces accounts only when a user opts into server-dependent features.

**Migration for existing users:** Current users and their data are not abandoned. The transition includes a migration path where existing account data is exported into the user's local database, and their accounts carry over to the sync server — effectively making them "users who already have an account with sync enabled." No data loss, no re-registration. New users get the frictionless account-free experience from day one.

**Auth for the sync server (when needed):**
Self-hosted auth via Lucia (lightweight, framework-agnostic, runs on Cloudflare Workers) with OAuth providers (Google/GitHub) for easy sign-up. Supabase Auth was considered but costs $0.00325/MAU — at 1M users that's ~$3K/month just for auth. Lucia is free and open-source.

**Why this approach:**
- Zero friction onboarding — download, open, log a set in 30 seconds
- Server is cheap — mostly passing data around, not computing business logic
- Server going down doesn't break the app — users keep working locally
- Scales naturally — computation is distributed across client devices
- Your existing service layer is already framework-agnostic and ready to move
- Natural monetization — free forever locally, pay for sync and premium server features

---

## 8. Monorepo Structure

All of the above converges into a monorepo that separates concerns cleanly:

```
skwotty/
├── packages/
│   ├── core/                  # The heart — runs on every platform
│   │   ├── services/          # Business logic (workout, exercise, template, etc.)
│   │   ├── dto/               # Zod validation schemas
│   │   ├── prisma/            # Schema + migrations
│   │   ├── constants/         # Shared enums and constants
│   │   └── index.ts           # Public API
│   │
│   ├── sync-server/           # Thin server
│   │   ├── auth/              # Sign up, login, JWT
│   │   ├── sync/              # Changeset relay
│   │   ├── storage/           # Blob storage proxy
│   │   ├── registry/          # Plugin registry API
│   │   └── coaching/          # Coach-client relay
│   │
│   ├── web/                   # React SPA (Vite)
│   │   ├── src/
│   │   │   ├── components/    # UI components
│   │   │   ├── platform/      # Platform adaptation layer
│   │   │   ├── plugins/       # Plugin manager + loader
│   │   │   └── routes/        # React Router pages
│   │   └── vite.config.ts
│   │
│   ├── mobile/                # Capacitor project
│   │   ├── ios/
│   │   ├── android/
│   │   └── capacitor.config.ts
│   │
│   ├── desktop/               # Tauri project (optional)
│   │   ├── src-tauri/
│   │   └── tauri.conf.json
│   │
│   ├── plugin-sdk/            # Published SDK for plugin authors
│   │   ├── types/             # SkwottyPlugin, PluginAPI, event types
│   │   ├── helpers/           # Utilities for common plugin patterns
│   │   └── template/          # Starter template for new plugins
│   │
│   └── official-plugins/      # First-party plugins
│       ├── apple-health/
│       ├── google-fit/
│       ├── import-export/
│       └── backup/
│
├── docs/
│   ├── plans/                 # Design and implementation docs
│   └── plugin-docs/           # Plugin developer documentation
│
└── package.json               # Workspace root (npm/pnpm workspaces)
```

**Key principle:** The `core` package has zero platform dependencies. It runs identically in a browser (via WASM), on a phone (via Capacitor), on a desktop (via Tauri), and in tests (via Node.js). Everything platform-specific lives in `web/`, `mobile/`, or `desktop/`.

---

## 9. Risk Mitigation: Data Integrity & Plugin Safety

### Philosophy: Opinionated Core, You Break It You Own It

Skwotty ships an opinionated core with strong schemas. The app is open-source — anyone can fork and restructure whatever they want, but the core doesn't bend over backwards to handle arbitrary user modifications to the database. If someone opens their SQLite file and renames columns, that's their problem.

What the core *does* protect against are the things that happen naturally in a local-first, plugin-driven architecture: sync conflicts producing unexpected data, plugin bugs writing malformed records, and migration edge cases. The app should never crash regardless of what's in the database.

### Defensive Patterns

**1. Validate reads from SQLite**

Every read from the database passes through a Zod schema before reaching the UI. This isn't about distrusting users — it's about not crashing when sync conflicts, plugin bugs, or migration edge cases produce unexpected data.

```ts
const raw = db.query("SELECT * FROM exercises")
const exercises = raw
  .map(row => exerciseSchema.safeParse(row))
  .filter(result => result.success)
  .map(result => result.data)
```

If a row fails validation, the app skips it rather than crashing. The UI only ever touches validated, typed data.

**2. Plugin writes go through a validated API**

Plugins don't get a raw database handle. They get a data API that validates inputs — not to restrict them, but to give plugin authors clear errors instead of silent corruption.

```ts
class PluginDataAPI {
  async createExercise(input: unknown) {
    const parsed = exerciseSchema.safeParse(input)
    if (!parsed.success) {
      throw new PluginValidationError(parsed.error)
    }
    return this.db.insert('exercises', parsed.data)
  }
}
```

**3. Namespaced plugin data via metadata fields**

Core entities (workouts, sets, exercises) include a `metadata` JSON column. Plugins store custom data under a namespaced key — no schema changes needed, no conflicts between plugins.

```ts
// Velocity tracker plugin stores its data under its namespace
await this.app.data.sets.update(setId, {
  metadata: { 'velocity-tracker': { barSpeed: 0.8, peakVelocity: 1.2 } }
})

// Core app ignores unknown metadata keys — they're opaque
// Other plugins can't accidentally overwrite this namespace
```

**4. `minAppVersion` in plugin manifests**

Plugins declare the minimum app version they support. The plugin manager won't load incompatible plugins. When the plugin API changes, old plugins fail cleanly with a "this plugin requires Skwotty 3.x" message instead of crashing at runtime.

**5. Try/catch around plugin event hooks**

One broken plugin should never take down the app or block other plugins.

```ts
async emit(event: string, data: any) {
  for (const handler of this.handlers.get(event) ?? []) {
    try {
      await handler(data)
    } catch (err) {
      console.error(`Plugin ${handler.pluginId} failed on ${event}:`, err)
      this.app.notifications.warn(
        `Plugin "${handler.pluginName}" encountered an error`
      )
    }
  }
}
```

### What we explicitly don't do

- No "data health" panels for user-modified databases — you broke it, you own it
- No fuzzy field matching on imports — publish a clear schema, validate strictly
- No elaborate migration pre-checks for user-modified schemas — migrations are additive-only (add columns/tables, never rename or remove), which is safe regardless of what the user has done
- No plugin sandboxing — maximum power means maximum responsibility. Community review and open source are the safety net, not technical restrictions

---

## 10. Existing User Migration

### The Commitment

No existing user loses data, loses access, or is forced to re-register. The transition from the current Next.js server-backed app to the new local-first architecture must be invisible to users — or at worst, a one-time guided migration that takes seconds.

### What Existing Users Have Today

In the current architecture, all user data lives on the server in a centralized database:

- User account (email, hashed password, settings, preferences)
- Workout history (workouts, exercises, sets, with full completion data)
- Exercise library (seeded exercises + custom user-created exercises)
- Templates and programs
- Personal records
- Coaching relationships and invites

Users access this via the Next.js web app. There is no offline capability — if the server is down, the app doesn't work.

### Migration Strategy: Server-Side Export → Client-Side Import

The migration happens in phases to avoid a hard cutover that could break things.

**Phase 1: Run both systems in parallel**

The new local-first app launches alongside the existing app. Existing users see a migration prompt when they open the new version. The old app stays live until migration is complete.

- Old app continues to work at the existing URL
- New app is available as a separate download/URL
- No data is deleted from the server during this phase

**Phase 2: One-click data migration**

When an existing user opens the new app, they see a migration flow:

1. "Welcome to the new Skwotty. Sign in to migrate your data." → User enters existing credentials
2. App authenticates against the server and downloads all their data as a structured export (JSON or SQLite dump)
3. Data is imported into the user's local SQLite database on-device
4. App verifies the migration: "We found 47 workouts, 12 custom exercises, 3 templates, and 8 personal records. Everything look right?"
5. User confirms → local app is fully functional with all their history
6. Their account is automatically registered on the new sync server with sync enabled — so they continue to have cross-device access without re-registering

**What gets migrated:**

| Data | Migration Path | Notes |
|------|---------------|-------|
| **User account** | Credentials migrate to sync server | Same email/password, no re-registration |
| **User settings** | Written to local database | Unit system, default rest time, RPE/RIR preferences, etc. |
| **Workouts** | Full history exported to local DB | All workout exercises, sets, completion timestamps, duration, notes |
| **Exercises** | Seeded + custom exercises to local DB | Custom exercises flagged as user-created |
| **Templates** | Exported to local DB | With all template exercises and template sets |
| **Programs** | Exported to local DB | Including program workout schedules |
| **Personal records** | Exported to local DB | All PR types (max_weight, estimated_1rm, max_volume) |
| **Coaching relationships** | Migrated to sync server | Both coach and client must migrate for the relationship to carry over |

**Phase 3: Server data retention and sunset**

- Server retains all data for a generous window (6-12 months) after migration launches
- Users who haven't migrated get periodic email reminders with clear instructions
- A data export endpoint stays live indefinitely — even after the old app is sunset, users can download their data
- The old server is eventually decommissioned, but never before every active user has had ample opportunity to migrate

### Edge Cases

**User has multiple devices:**
Migration on one device creates the local database. When they sign into sync on the new app on their second device, sync pulls the data down automatically. They only do the migration flow once.

**User doesn't migrate:**
The old app stays live during the parallel period. Email reminders nudge them. A final "last chance" email with a direct export download link ensures nobody's data disappears even if they never open the new app.

**Coaching relationships where only one side migrates:**
If a coach migrates but a client hasn't (or vice versa), the coaching relationship is preserved on the sync server in a pending state. When both sides have migrated, it activates automatically.

**Data created in old app after migration:**
If a user migrates, then goes back to the old app and logs a workout, that data exists only on the server. The migration flow should be re-runnable — "Sync any new data from your old account" — to catch stragglers. Alternatively, disable writes on the old app after migration and redirect to the new one.

### The Migration API

The server needs a single new endpoint to support this:

```
GET /api/migration/export
Authorization: Bearer <jwt>
Response: {
  user: { settings, preferences },
  exercises: [...],
  workouts: [{ ...workout, exercises: [{ ...exercise, sets: [...] }] }],
  templates: [...],
  programs: [...],
  personalRecords: [...],
  coaching: { relationships: [...], invites: [...] }
}
```

This is a complete snapshot of the user's data. The local app imports it into SQLite in a single transaction — either everything succeeds or nothing changes.

### Principles

- **No data left behind** — every record the user created must survive the migration
- **No forced re-registration** — existing credentials carry over to the sync server
- **No hard cutover** — old and new apps run in parallel until migration is complete
- **Reversible** — if the migration somehow fails, the user's data is still on the old server, untouched
- **Re-runnable** — users can run the migration multiple times to catch data created between runs

---

## 11. Infrastructure & Pricing Strategy

### The Requirement

Start free or near-free for an MVP with a small set of users, then scale to hundreds of thousands or millions without re-architecting or hitting pricing cliffs.

### Services Evaluated

Five platforms were evaluated for the thin sync server infrastructure. Here's how they compare at scale:

| Scale | Cloudflare (Workers+D1+R2) | Supabase (Pro) | PowerSync Cloud | Turso | ElectricSQL |
|-------|---------------------------|----------------|-----------------|-------|-------------|
| 1K users | ~$5/mo | Free-$25/mo | Free-$49/mo | Free-$5/mo | Free (beta) |
| 10K users | ~$10-20/mo | ~$27/mo | ~$49-100/mo | ~$25/mo | Free (beta) |
| 100K users | ~$30-50/mo | ~$35/mo | $599+/mo | ~$25-50/mo | TBA |
| 500K users | ~$100-200/mo | **~$1,325/mo** | Enterprise | ~$200-400/mo | TBA |
| 1M users | ~$300/mo | **~$2,950/mo** | Enterprise | **~$25K/mo** | TBA |

**Why the costs explode:**

- **Supabase** charges $0.00325 per auth MAU. At 1M users, auth alone is ~$3K/month. Storage egress is $0.09/GB on top of that.
- **Turso's** "database per user" model (for local-first embedded replicas) means 1M active databases at $0.025 each = $25K/month just for the active DB fee.
- **PowerSync Cloud** prices by concurrent connections. Past 10K connections (Team plan at $599/mo), you need Enterprise with no published pricing. If 10% of 1M users are concurrent, that's 100K connections.
- **ElectricSQL** is free during beta, but has no published pricing for GA. Read-path sync only (Postgres → client). Writes are your responsibility. Too risky to bet on for production planning.

### Selected: Cloudflare Platform (Workers + D1 + R2)

### Technical Breakdown

**The stack:**

| Layer | Service | Free Tier | Paid Pricing |
|-------|---------|-----------|--------------|
| **API / Compute** | Cloudflare Workers + Hono | 100K requests/day | $5/mo base, then $0.30/M requests |
| **Database** | Cloudflare D1 (SQLite) | 5M rows read/day, 100K rows written/day, 5 GB storage | $0.001/M reads, $1.00/M writes, $0.75/GB storage |
| **Media Storage** | Cloudflare R2 | 10 GB storage, 1M writes/mo, 10M reads/mo | $0.015/GB storage, **$0 egress** |
| **Auth** | Lucia (self-hosted on Workers) | Free (open-source) | $0 — runs on Workers compute |
| **Sync Engine** | PowerSync self-hosted or custom | Free (open-source edition) | VPS cost (~$5-20/mo) or built into Workers |
| **Real-time (future)** | Cloudflare Durable Objects | — | $0.15/M requests, $0.50/GB storage |

**Why Hono on Cloudflare Workers:**
- Hono benchmarks at 402,820 ops/sec. Bundle size under 14 KB.
- Used in production by Cloudflare internally and by companies like Upstash.
- Zero cold starts (unlike AWS Lambda).
- Built on Web Standards (Request/Response) — portable to Deno, Bun, or Node if you ever want to leave Cloudflare.
- First-class Cloudflare integration with official documentation and templates.

**Why R2 for media (the killer feature):**
- Zero egress fees. This is the single biggest cost advantage.
- 1M users with 1 GB of photos/videos each = 1 TB = $15/month storage.
- The same 1 TB on S3 with active access could cost $100+/month in egress alone.
- On Supabase storage with egress at $0.09/GB, costs would be dramatically higher.

**Why D1 for the sync database:**
- SQLite-based, which aligns with the local-first SQLite-everywhere architecture.
- 5M rows read/day free — generous for a sync relay that mostly stores and forwards changesets.
- At scale, reads are $0.001/M (essentially free). Writes are $1/M which is the main cost driver.
- Important: D1 is the *server-side* database for sync metadata and user accounts. It is NOT the user's local database — that's a separate on-device SQLite instance.

**Why self-hosted auth instead of Supabase Auth:**
- Supabase Auth at $0.00325/MAU = $3K/month at 1M users.
- Lucia is free, open-source, and runs directly on Cloudflare Workers.
- For an account-optional app where most users never create an account, paying per-MAU makes no sense.
- OAuth (Google, GitHub, Apple) can be added via Lucia for frictionless sign-up when users do want sync.

**Sync engine decision:**
This is the most complex infrastructure choice and can be deferred. Options:

- **PowerSync self-hosted (open edition):** Free, purpose-built for SQLite sync, handles conflict resolution. Run on a small VPS ($5-20/mo). Best if you want battle-tested sync without building it yourself.
- **Custom sync on Workers:** Build a simpler sync protocol tailored to Skwotty's data model. Changesets stored in D1, relayed via Workers. More work upfront, but no external dependency and runs entirely on Cloudflare's free/cheap infrastructure.
- **CR-SQLite:** CRDT-enabled SQLite extension that handles conflict resolution at the database level. Experimental but architecturally elegant — each client's SQLite instance merges changes automatically.

Recommendation: Start with PowerSync self-hosted for proven sync semantics. Evaluate custom sync or CR-SQLite later if PowerSync becomes a bottleneck or constraint.

### Cost Projections

These assume an account-optional app where ~10% of total users create accounts for sync:

| Total Users | Sync Users (~10%) | Estimated Monthly Cost | Breakdown |
|-------------|-------------------|----------------------|-----------|
| 1,000 | 100 | **$0-5** | Within free tiers |
| 10,000 | 1,000 | **$5-15** | Workers base ($5) + minimal D1/R2 overages |
| 100,000 | 10,000 | **$15-40** | Workers ($5) + D1 reads/writes ($5-15) + R2 storage ($5-20) |
| 500,000 | 50,000 | **$50-150** | Workers ($5 + $15 requests) + D1 ($20-40) + R2 ($30-80) |
| 1,000,000 | 100,000 | **$100-300** | Workers ($5 + $30 requests) + D1 ($40-80) + R2 ($50-150) + PowerSync VPS ($20) |

Add ~$5-20/month for a VPS running PowerSync self-hosted (if not using a custom sync on Workers).

These numbers are dramatically lower than any alternative because:
1. Most users never hit the server (local-first = no API calls for core functionality)
2. R2 egress is free (media sync doesn't cost per-download)
3. Auth is self-hosted (no per-MAU charges)
4. The server does almost nothing — it's a relay, not an application

### Migration from Supabase

The current Supabase setup can stay live during the transition period (see [Existing User Migration](#10-existing-user-migration)). The new Cloudflare infrastructure runs alongside it. Once all users have migrated, Supabase is decommissioned.

No data lives in Supabase in the new architecture — it's all on-device or in Cloudflare. The migration is a clean break, not a gradual shift.

---

## 12. Client Progression Analytics (post-coaching-MVP)

### Context

Phases 1–3 of the coaching feature (client roster, program builder, calendar + drawer, client-side view) are specced in `docs/superpowers/specs/2026-05-11-coaching-ui-design.md`. The `Progress` tab on the client detail page is intentionally a placeholder in that spec. This roadmap item is the contents of that tab.

### Scope

- Per-exercise charts (weight, reps, RPE, estimated 1RM over time) using Recharts, scoped to a single client
- PR history view — chronological list of `personal_records` with the workout context that produced each
- Workout-to-workout comparison: "How did Week 4's Push compare to Week 1's Push?" — side-by-side or overlay
- RPE trend heatmaps to identify fatigue accumulation
- Adherence drill-down: which workouts get skipped, which days are typically missed
- Volume landmarks per muscle group (sets per week) compared to evidence-based ranges

### Why this is deferred

We need real client data flowing through the MVP before we know which charts actually drive coaching decisions. Building speculative dashboards is a known failure mode.

---

## 13. Periodization Intelligence (post-analytics)

### Context

The coach should be able to see *whether the program they've built is doing what they think it's doing*: hitting hypertrophy volume targets, progressing strength loads at the right cadence, mixing cardio and recovery appropriately.

### Scope

- Block-level overview: 4-8 week program slice with intensity (avg RPE per week) and volume (sets per muscle group per week) bars
- Hypertrophy volume landmarks — color the volume bars per muscle group against MV / MEV / MAV / MRV ranges from the literature
- Strength wave detection: identify intensity ramping patterns (e.g., 5/3/1, linear periodization, undulating)
- Automatic deload detection: flag weeks where load drops sharply across the board
- Cardio mix: minutes in Z2 / Z3 / Z4+ per week, mapped to the FITT principle
- Optional goal templates: "Hypertrophy block (8 weeks)", "Strength peak (4 weeks)", "Fat loss conditioning (6 weeks)" — generates suggested ProgramWorkouts

### Why this is deferred

Programming intelligence is downstream of analytics. We need the analytics infrastructure (item 12) and a body of real programs from real coaches before deriving science-driven recommendations is meaningful.

---

## Summary

| Domain | Selected Approach | Key Principle |
|--------|-------------------|---------------|
| **Framework** | Vite + TanStack Router (migrate from Next.js) | Don't carry a server framework when you don't need a server. TanStack Router's Query integration, Zod search params, and full type safety align perfectly with our existing stack |
| **Data** | Local-first, SQLite everywhere, optional cloud sync | Your data is yours — the app is a lens, not a prison |
| **Plugins** | Maximum power, embedded JS runtime (Obsidian model) | Full access to data, UI, and events. Plugins can do anything the core can |
| **Platforms** | WebView shell — Capacitor (mobile), Tauri (desktop), SPA (web) | One codebase, all platforms. Plugins work everywhere |
| **Media** | Local by default, cloud sync optional | Private by default, shareable when needed |
| **Integrations** | Integrations are just plugins. Official plugins ship pre-installed | Community builds the long tail |
| **Backend** | Thin sync server + fat client. Business logic runs on-device | Server is a relay, not the brain |
| **Accounts** | Account-optional. No sign-up required. Accounts only for sync, coaching, publishing | Zero friction onboarding — download, open, lift |
| **Migration** | Parallel rollout, one-click data migration, no hard cutover | No data left behind, no forced re-registration, reversible and re-runnable |
| **Infrastructure** | Cloudflare Workers + D1 + R2 + Hono + Lucia | $0-5/mo at MVP, ~$300/mo at 1M users. Zero egress on media. Self-hosted auth |
| **Open source** | Fully open-source. Community contributes to core and plugins | Open-handed beats closed-fist |
