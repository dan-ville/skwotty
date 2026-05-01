# Skwotty Toolchain & Infrastructure Guide

Everything you need to manage the services, deployments, and databases that power Skwotty.

---

## Architecture Overview

```
[Mobile App]  ──┐
                 ├──▶  [API Worker]  ──▶  [Neon PostgreSQL]
[Web App]  ─────┤      (Cloudflare)       (Supabase-hosted)
                 │
                 └──▶  [Sync Server]  ──▶  [D1 SQLite] + [R2 Bucket]
                        (Cloudflare)        (sharing, plugins, media only)
```

- **Web App** — Vite SPA on Vercel
- **API Worker** — Hono on Cloudflare Workers, backed by Neon PostgreSQL (primary data store)
- **Sync Server** — Hono on Cloudflare Workers, backed by D1 + R2 (used for workout sharing, plugin registry, and media — the push/pull sync functionality is deprecated/dead code)
- **Mobile App** — Expo/React Native

> **Note**: The local-first sync architecture (SQLocal/OPFS, push/pull changesets) has been removed. The web app now talks directly to the API worker. The sync server package still exists but only serves workout sharing, the plugin registry, and media storage.

---

## 1. Vercel (Web Frontend)

**Dashboard**: https://vercel.com (log in with your GitHub account)

**Production URL**: `https://skwotty.vercel.app`

**How it deploys**: Auto-deploys on every push to `master`. Branch pushes create preview deployments at `https://<branch>-<hash>.vercel.app`.

**Config file**: `packages/web/vercel.json`
- SPA rewrite: all non-asset routes → `/index.html`
- Required COOP/COEP headers for SQLocal (SharedArrayBuffer/OPFS)

**Environment variables to set in Vercel dashboard**:
| Variable | Purpose |
|----------|---------|
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `VITE_SYNC_SERVER_URL` | Sync server endpoint |
| `VITE_API_URL` | API endpoint (defaults to `https://skwotty-api.dvillegaspro.workers.dev`) |
| `VITE_PRODUCTION_ORIGIN` | Production origin for OAuth proxy (defaults to `https://skwotty.vercel.app`) |

**Common tasks**:
- **Redeploy production**: Push to `master` or trigger from Vercel dashboard
- **Check build logs**: Vercel dashboard → Deployments
- **Preview a branch**: Push any branch — Vercel auto-creates a preview URL

---

## 2. Cloudflare Workers

**Dashboard**: https://dash.cloudflare.com

### 2a. API Worker (`skwotty-api`)

**Endpoint**: `https://skwotty-api.dvillegaspro.workers.dev`

**Config**: `packages/api/wrangler.toml`

**Deploy**:
```bash
cd packages/api
npx wrangler deploy
```

**Secrets to set** (via `npx wrangler secret put <NAME>`):
| Secret | Purpose |
|--------|---------|
| `DATABASE_URL` | Neon PostgreSQL connection string |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `JWT_SECRET` | Session signing key |

**Database migrations** (Drizzle):
```bash
cd packages/api
npx drizzle-kit push    # Push schema changes to Neon
npx drizzle-kit studio  # Visual DB browser
```

**API routes**: `/v1/auth`, `/v1/workouts`, `/v1/exercises`, `/v1/templates`, `/v1/me`, `/v1/keys`, `/v1/media`

### 2b. Sync Server (`skwotty-sync`) — Limited use

**Endpoint**: `https://skwotty-sync.dvillegaspro.workers.dev`

**Config**: `packages/sync-server/wrangler.toml`

**Still used for**:
- Workout sharing (generate/resolve share tokens)
- Plugin registry (browse/install plugins)
- Media storage (R2 bucket)

**NOT used for** (dead code): push/pull sync, sync changesets, device sync

**Deploy**:
```bash
cd packages/sync-server
npx wrangler deploy
```

**Bindings**:
| Binding | Type | Name/ID |
|---------|------|---------|
| `DB` | D1 Database | `skwotty-sync` / `8d023e8e-3e2f-426b-afa3-c9ec8048bcca` |
| `MEDIA_BUCKET` | R2 Bucket | `skwotty-media` |

**D1 database management**:
```bash
# Apply schema
npx wrangler d1 execute skwotty-sync --file=src/db/schema.sql

# Run a query
npx wrangler d1 execute skwotty-sync --command="SELECT count(*) FROM users"

# Local development (uses local D1)
npx wrangler dev
```

---

## 3. Database (Neon PostgreSQL via Supabase)

**Provider**: Supabase (PostgreSQL)
**Project ref**: `fdaeyxayrnqmzqxquvmu`
**Region**: `aws-1-us-east-1`
**Dashboard**: https://supabase.com/dashboard

**Connection strings** (in root `.env`):
- **Pooled** (for app): `postgresql://postgres.fdaeyxayrnqmzqxquvmu:...@aws-1-us-east-1.pooler.supabase.com:5432/postgres`
- **Direct** (for migrations): `postgresql://postgres:...@db.fdaeyxayrnqmzqxquvmu.supabase.co:5432/postgres`

**ORM**: Drizzle (`packages/api/src/db/schema.ts`)

**Common tasks**:
```bash
# Push schema changes
cd packages/api && npx drizzle-kit push

# Open visual studio
cd packages/api && npx drizzle-kit studio

# Generate migration SQL
cd packages/api && npx drizzle-kit generate
```

**Tables**: users, user_oauth, sessions, api_keys, exercises, workouts, workout_exercises, workout_sets

---

## 4. Google OAuth

**Console**: https://console.cloud.google.com → APIs & Credentials → OAuth 2.0 Client IDs

**Client ID**: `27531184960-r1v1t4ulunu6g78f20c535i4h7kunhjs.apps.googleusercontent.com`

**Authorized redirect URIs** (must be configured in Console):
- `https://skwotty.vercel.app` (production)

**Preview deployment auth**: Preview deployments proxy OAuth through production using the `state` parameter — no need to add preview URLs to Google Console.

**Flow**: Implicit grant (`response_type=token`) → token validated by API at `POST /v1/auth/google`

---

## 5. Mobile App (Expo / EAS)

**Config**: `packages/mobile/app.json` and `packages/mobile/eas.json`

**Bundle IDs**:
- iOS: `com.skwotty.app`
- Android: `com.skwotty.app`

**EAS Build profiles**:
| Profile | Use | Distribution |
|---------|-----|-------------|
| `development` | Dev client, iOS simulator | Internal |
| `preview` | Testable build for testers | Internal |
| `production` | App Store / Play Store | Store |

**Commands**:
```bash
cd packages/mobile

# Build
eas build --profile development
eas build --profile preview
eas build --profile production

# Submit to stores
eas submit -p ios
eas submit -p android

# OTA update (no new binary needed)
eas update --channel production
```

**Not yet configured**:
- EAS project ID (placeholder `YOUR_PROJECT_ID` in app.json)
- Apple team ID, ASC app ID (empty in eas.json submit config)
- Android service account key
- App icon and splash screen images

---

## 6. R2 Storage (Media)

**Bucket**: `skwotty-media`
**Used by**: API Worker + Sync Server

**Management**:
```bash
# List objects
npx wrangler r2 object list skwotty-media

# Download an object
npx wrangler r2 object get skwotty-media/<key>

# Delete an object
npx wrangler r2 object delete skwotty-media/<key>
```

---

## 7. Monorepo & Package Management

**Package manager**: pnpm

**Workspace config**: `pnpm-workspace.yaml` — all packages under `packages/*`

**Packages**:
| Package | Path | Purpose |
|---------|------|---------|
| `@skwotty/web` | `packages/web` | Vite SPA frontend |
| `@skwotty/api` | `packages/api` | Cloudflare Worker API |
| `@skwotty/sync-server` | `packages/sync-server` | Cloudflare Worker sync |
| `@skwotty/core` | `packages/core` | Shared business logic |
| `@skwotty/mobile` | `packages/mobile` | Expo mobile app |
| `@skwotty/mcp` | `packages/mcp` | MCP server |
| `@skwotty/plugin-sdk` | `packages/plugin-sdk` | Plugin SDK |
| `@skwotty/migration` | `packages/migration` | Data import utilities |

**Key root scripts**:
```bash
pnpm dev          # Start web dev server
pnpm build        # Build web app
pnpm test         # Run core tests
pnpm db:migrate   # Run Prisma migrations
pnpm db:seed      # Seed exercise library (55 exercises)
pnpm db:studio    # Open Prisma Studio
```

---

## 8. Third-Party Services

| Service | Purpose | Config location |
|---------|---------|----------------|
| **Vercel** | Web hosting & previews | `packages/web/vercel.json` |
| **Cloudflare** | API + Sync workers, D1, R2 | `packages/api/wrangler.toml`, `packages/sync-server/wrangler.toml` |
| **Supabase** | PostgreSQL hosting | Root `.env` `DATABASE_URL` |
| **Google Cloud** | OAuth provider | Console → OAuth 2.0 Client IDs |
| **Expo / EAS** | Mobile builds & OTA updates | `packages/mobile/eas.json` |
| **Resend** | Transactional email | Root `.env` `RESEND_API_KEY` |

---

## 9. Deployment Checklist

### Deploy Web (automatic)
1. Push to `master` → Vercel auto-deploys

### Deploy API Worker (manual)
1. `cd packages/api`
2. `npx wrangler deploy`
3. If schema changed: `npx drizzle-kit push`

### Deploy Sync Server (manual)
1. `cd packages/sync-server`
2. `npx wrangler deploy`
3. If D1 schema changed: `npx wrangler d1 execute skwotty-sync --file=src/db/schema.sql`

### Deploy Mobile (manual)
1. `cd packages/mobile`
2. `eas build --profile production`
3. `eas submit -p ios` / `eas submit -p android`
4. For OTA-only changes: `eas update --channel production`

---

## 10. Local Development

```bash
# Install dependencies
pnpm install

# Start web dev server
pnpm dev

# Start API locally (with local D1)
cd packages/api && npx wrangler dev

# Start sync server locally
cd packages/sync-server && npx wrangler dev
```

**Note**: Node 24 breaks Expo due to type stripping. Mobile scripts use `cross-env NODE_OPTIONS=--no-experimental-strip-types` as a workaround.
