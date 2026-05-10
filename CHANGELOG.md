# Changelog

All notable changes to this project will be documented in this file.

## [0.4.1] - 2026-05-10

### Fixed
- **Planned workout edit form rendered empty on first visit after save** — The save mutation invalidated the workouts list cache but not the detail cache, so the next mount of `/workout/{id}/edit` briefly served the pre-save snapshot (`exercises: []`). The form's `useEffect` ran `reset()` once against that stale data and locked itself via `formInitialized`, ignoring the fresh exercises that arrived from the background refetch. Now we `setQueryData(queryKeys.workouts.detail(id), result)` after save so the first mount sees the real data.

### Changed
- **Saving a planned workout now lands on its detail page** instead of bouncing back to `/workout/new`. For planned status the detail route still redirects to `/edit`, so visually the user stays on the form with the saved toast.
- **Removed `?edit=false` from workout URLs** — `/workout/$id` had a `validateSearch` schema defaulting `edit` to `false`, surfacing the param in URLs alongside the `/edit` route segment. Dropped the dead shim; URLs are now `/workout/{id}/edit` cleanly.
- **Dashboard list now has a Completed / Planned status filter** with counts on each pill. Planned cards drop duration and show `N sets planned`. Calendar view stays completed-only since planned workouts have no scheduled date.

### Chore
- Cleaned up TypeScript errors across the web app: typed-route `to` props on `Link`/`router.navigate`, restructured `usePluginManager` destructuring in `PluginSettings`, aligned `localSyncStorage` with the core `SyncStorage` interface, extended the stub `SyncClientOptions` with `account`/`onError`, installed `@capacitor/filesystem`, and guarded the Recharts formatter against `undefined`.

## [0.4.0] - 2026-05-08

### Added
- **API: Sentry error tracking** — `packages/api` now uses `@sentry/hono/cloudflare` middleware, sending unhandled errors and traces to a dedicated `skwotty-cloudflare-workers` Sentry project. Explicit `Sentry.captureException` in `app.onError` ensures Hono-handled errors are still reported. DSN configured via Cloudflare Worker secret; `SENTRY_ENVIRONMENT` exposed as plain var.

### Fixed
- **API: workout completion 500 ("Too many subrequests")** — `checkPersonalRecords` was running ~6 SELECT/INSERT subrequests per completed set inside a nested loop, blowing past Cloudflare Workers' 50-subrequest cap on Free tier for any non-trivial workout. Refactored to two queries total: one batched SELECT of current PRs across all relevant exercises, one multi-row INSERT of new PRs. PUT handler now `loadWorkout`s once and passes the result into the PR check, eliminating the duplicate read. Subrequest budget for completion: ~100 → ~9. Behavior change: at most one PR row is now inserted per (exercise, type) per workout (the best one), instead of one per intra-workout milestone.

## [0.3.0] - 2026-05-01

### Added
- **Sentry error tracking** — Captures mutation failures, unhandled errors, and session replays on error. Auto-tags `brave` and `mobile` for filtering browser-specific issues. Configured via `VITE_SENTRY_DSN`.
- **OAuth preview proxy** — Google login works on Vercel preview deployments without adding URLs to Google Console. Production handles the redirect bounce-back via the OAuth `state` parameter.
- **DnD toggle mode** — Drag-and-drop for reordering exercises/sets is off by default. Toggle button in the workout header enables it, preventing touch sensor interference with paste and other gestures on mobile.
- **Remove exercise button in header** — Trash icon in the exercise card header for easier access. Old bottom-of-sets trash removed.
- **Auto-expanding notes textarea** — Notes input grows to fit content on input/paste, with `touch-action` CSS for mobile paste support.
- **Background-safe rest timer** — Timestamp-based calculation instead of setInterval decrement. Stays accurate when tab is backgrounded or phone screen is off.
- **Toolchain docs** — `docs/TOOLCHAIN.md` covering Vercel, Cloudflare Workers, Neon DB, Google OAuth, EAS, and the monorepo.

### Fixed
- **API: batch workout queries** — List endpoint uses 4 queries total instead of N+1 per workout, fixing Cloudflare Workers "too many subrequests" 500 errors.
- **Notes shown once on desktop** — Textarea inside collapsible section only; removed from settings panel.
- **Shared notes state** — Inline and drawer notes share the same controlled value (mobile).
- **OAuth race condition** — Proxy detection is synchronous so dashboard redirect can't fire before bounce-back completes.

## [0.2.4] - 2026-04-03

### Fixed
- **Timer: timezone bug causing stuck-at-zero** — `toIso()` stored UTC timestamps without the `Z` suffix, so `new Date()` in the browser parsed them as local time. On UTC-5, `startedAt` appeared 5 hours in the future, making elapsed time negative (clamped to 0). Added `utc()` adapter to normalize all DB timestamps to proper ISO 8601 with `Z` suffix.
- **Timer: didn't persist across page refresh** — Rewrote `useTimer` hook to compute elapsed from the DB-stored `startedAt` timestamp on each tick via a ref, instead of initializing with `useState(initialSeconds)` which ignored updates after mount.
- **Negative workout durations** — Added `Math.max(0, ...)` guard in the workout completion service to prevent negative `duration_sec` values.
- **Set delete in batch form (template/planned)** — The `useWorkout` hook's `refetchInterval` shared the same query key as the batch form's data query, causing `reset()` to fire every 30 seconds and wipe unsaved changes. Added a `formInitialized` ref to only populate the form once on initial data load.

### Improved
- **Mobile responsiveness** — Fixed horizontal overflow on workout and exercise pages at mobile sizes: switched grid columns from `1fr` to `minmax(0,1fr)`, made stat cards responsive (`grid-cols-2 sm:grid-cols-3`), added `overflow-hidden` to card containers, converted read-only set rows to a proper grid layout, and added `overflow-x-hidden` to the app layout.

## [0.2.3] - 2026-03-29

### Performance
- **Workout list: eliminated N+1 queries** — Dashboard workout list was doing ~1100 sequential queries through the SQLocal web worker (1 per workout + 2 per exercise) taking ~7 seconds for 92 workouts. New `listFast()` method uses 3 JOINed queries and in-memory grouping. Expected improvement: 7s -> sub-second.

## [0.2.2] - 2026-03-28

### Performance
- **Sync: transaction batching** — Pull now wraps all changeset inserts in a single SQLite transaction. Previously each INSERT auto-committed with an OPFS flush. Single commit at end of batch is 10-100x faster for bulk syncs.
- **Sync server: D1 batch writes** — Push endpoint now uses Cloudflare D1's `batch()` API instead of individual `prepare().run()` calls in a loop. Single round-trip to D1 for all changesets.

### Fixed
- **Sync: pagination stalling** — Replaced `created_at >` cursor with compound cursor `(created_at, id)`. The old query skipped changesets sharing the same timestamp, causing sync to permanently stall (e.g., 88 of 91 workouts synced). Server pull endpoint now accepts `afterId` parameter for precise pagination.
- **Sync: error resilience** — Individual changeset apply errors are now caught and logged instead of aborting the entire batch. Previously a single bad changeset would stop all remaining changesets from being applied.

## [0.2.1] - 2026-03-28

### Fixed
- **Sync: batch draining** — Push and pull now loop until all changesets are sent/received in a single sync cycle, instead of processing only 100 per 60-second interval. Batch size increased from 100 to 1000.
- **Sync: progress reporting** — Added `SyncProgress` callback to `SyncClient` with phase, batch count, and total items. `SyncStatus` UI now shows "Downloading (N items)" or "Uploading (N items)" during sync.
- **Sync: import recording** — Data imports (Hevy CSV, Strong CSV, Skwotty JSON) now record sync changes via `maybeRecordSyncChange()`, so imported workouts are pushed to the sync server and available on other devices.
- **Sync: FK constraint errors** — Foreign key checks are disabled during sync pull (`PRAGMA foreign_keys = OFF/ON`) to handle changesets arriving with parent rows missing from the current batch.
- **Sync: changeset ordering** — Changesets are sorted by table dependency order (exercises > workouts > workout_exercises > workout_sets) before applying, preventing FK violations within a batch.
- **Sync server: batch size** — Pull endpoint LIMIT increased from 100 to 1000 per request.

## [0.2.0] - 2026-03-28

### Fixed
- **COEP headers** — Changed `Cross-Origin-Embedder-Policy` from `credentialless` to `require-corp` in `vercel.json` and `public/_headers`. SQLocal requires `require-corp` for OPFS/SharedArrayBuffer access. Safe because the app has no cross-origin resources.

### Reverted
- **@subframe7536/sqlite-wasm migration** — Attempted migration from SQLocal to `@subframe7536/sqlite-wasm` with IndexedDB storage was fully reverted due to critical stability issues: concurrent access crashes (RuntimeError: unreachable), IDB version conflicts between VFS types, and memory corruption on page refresh. SQLocal remains the browser SQLite engine.

## [0.1.0] - 2026-03-05

### Added
- Initial release with local-first workout tracking
- SQLocal (wa-sqlite + OPFS) for browser persistence
- Optional cloud sync via Cloudflare Workers + D1
- Google OAuth redirect flow for sync authentication
- Data import from Hevy CSV, Strong CSV, and Skwotty JSON
- Dashboard, exercises, templates, workout builder, analytics
- PWA support with offline capability
