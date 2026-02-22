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

**Server stack options:**
- **Hono** — lightweight, runs on Cloudflare Workers, Deno, Node, Bun. Ideal for a thin API. Low operational cost.
- **Fastify** — Node.js, fast, mature. Good if staying in the Node ecosystem.

Either works. The server is simple enough that the framework choice barely matters.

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

The current `User` model and auth system (NextAuth, credentials provider, sessions) get removed from the core app entirely. The local app has no concept of "user" — there's just "the data on this device." The sync server introduces accounts only when a user opts into server-dependent features.

**Auth for the sync server (when needed):**
- **Lucia** — lightweight, framework-agnostic auth library
- **Oslo** — crypto/token utilities from the Lucia team
- **Custom JWT** — the sync server is simple enough that hand-rolled JWT + bcrypt is reasonable
- **OAuth providers** — add Google/GitHub login alongside credentials for easy sign-up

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
| **Open source** | Fully open-source. Community contributes to core and plugins | Open-handed beats closed-fist |
