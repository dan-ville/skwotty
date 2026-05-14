# Dev (and maybe Staging) Environments Plan

> **Status:** Idea / plan-only. No tasks executed.
> **Triggered by:** The 2026-05-14 workout-blueprint-instance-split work, where the only Neon branch was `production` and we had to spin up a one-off `migration-test-blueprint-split` Neon branch to test the migration safely. We want to make that pattern repeatable.

**Goal:** Get a permanent **dev** environment (separate DB, separate worker, separate Vercel deploy) so we can test migrations, run real end-to-end smoke tests with seeded data, and not be one bad migration away from a recovery. Decide whether staging is worth the extra moving parts.

**TL;DR recommendation:**
- **Dev: yes, do it.** It's mostly free, takes maybe a half-day, and removes a whole category of "is this safe to run against prod?" anxiety. Use Neon branches + a `[env.dev]` block in `wrangler.toml` + Vercel preview deploys.
- **Staging: probably skip for now.** It's only worth it when you have external users beta-testing or a real release cadence to gate. As a solo user with auto-deploy on master, dev + preview deploys already give you ~95% of what staging would offer.

Revisit staging when (a) you onboard external coaching clients you don't want to break, or (b) you start releasing on a slower cadence than "push and pray."

---

## Current state (as of 2026-05-14)

- **Web:** Vercel auto-deploy on push to `master` → `https://skwotty.vercel.app`. PR previews exist (default Vercel behavior) but aren't wired to a separate API/DB.
- **API:** Single Cloudflare Worker `skwotty-api` → `https://skwotty-api.dvillegaspro.workers.dev`. `packages/api/wrangler.toml` has only the top-level `[vars]` block, no `[env.<name>]` overrides. Deploys via `npx wrangler deploy` from local.
- **Sync server:** Single Worker `skwotty-sync` at `https://skwotty-sync.dvillegaspro.workers.dev`. Same one-environment shape.
- **DB:** Neon project `morning-smoke-09500733` (name: `skwotty`), single branch `production` (`br-crimson-band-amce6csb`). `DATABASE_URL` in `packages/api/.dev.vars` points at production. Migrations are applied via Neon MCP `run_sql_transaction` (or via `drizzle-kit push`/`migrate` if we had a clean drizzle-tracked state — currently mixed history because `db:push` was used historically).
- **Sentry:** `skwotty-cloudflare-workers` project. `SENTRY_ENVIRONMENT` is the only distinguisher between local-dev and prod traffic.
- **Local dev:** `wrangler dev` for the API; `pnpm dev` for the web app pointing at the production worker by default (`VITE_API_URL` falls back to the prod worker URL in `services.ts`).

## Conventions to follow

- **Per-env naming:** suffix non-prod resources with `-dev` (and `-staging` if applicable). Names matter for billing visibility in Cloudflare and Neon.
- **One Neon branch per env.** Neon branches are cheap, fast to create, copy-on-write from a parent. Don't run a separate Neon *project*.
- **`wrangler.toml` `[env.<name>]` blocks**, not separate `wrangler.<env>.toml` files. Easier to keep in sync.
- **Secrets per environment.** `wrangler secret put X --env dev` is its own keyspace. Same for `staging`.
- **Vercel envs match.** `VITE_API_URL` set at the Vercel deployment level (prod / preview / dev) so each web deploy talks to the right worker. Vercel "preview" branches inherit one set of env vars by default; we'll point them at the dev worker.

---

## Phase 1 — Dev environment (recommended)

### Task 1: Create a long-lived Neon dev branch

- [ ] **Step 1: Decide the branch lineage.** A Neon dev branch can be created from `production` (cheapest copy-on-write — shares storage until rows change). For dev we want the schema to mirror prod but data can drift.
- [ ] **Step 2: Create the branch via Neon dashboard or MCP.** Name it `dev`. Note the branch id (something like `br-<adjective>-<noun>-<random>`).
- [ ] **Step 3: Get its connection string.** Two flavors — pooled (`-pooler` host) for app traffic, direct (no `-pooler`) for migrations. Save both.
- [ ] **Step 4: Document the branch id in `MEMORY.md`** under the project block — future-you needs to know which Neon branch corresponds to which environment.

### Task 2: Add `[env.dev]` to `packages/api/wrangler.toml`

- [ ] **Step 1: Add an env block:**
  ```toml
  [env.dev]
  name = "skwotty-api-dev"

  [env.dev.vars]
  SENTRY_ENVIRONMENT = "dev"
  APP_PUBLIC_URL = "https://skwotty-dev.vercel.app"
  EMAIL_FROM = "Skwotty Dev <noreply@skwotty.app>"

  [[env.dev.r2_buckets]]
  binding = "MEDIA_BUCKET"
  bucket_name = "skwotty-media-dev"
  ```
  (Create the `skwotty-media-dev` R2 bucket via the Cloudflare dashboard or `npx wrangler r2 bucket create skwotty-media-dev`.)

- [ ] **Step 2: Set per-env secrets:**
  ```bash
  cd packages/api
  echo "<dev DATABASE_URL>" | npx wrangler secret put DATABASE_URL --env dev
  echo "<sentry dsn>" | npx wrangler secret put SENTRY_DSN --env dev
  echo "<resend api key>" | npx wrangler secret put RESEND_API_KEY --env dev
  # plus any other secrets already set on prod — check with `npx wrangler secret list`
  ```

- [ ] **Step 3: Deploy:** `npx wrangler deploy --env dev`. This creates worker `skwotty-api-dev` reachable at `https://skwotty-api-dev.dvillegaspro.workers.dev`. Note: free Cloudflare plan has a 100-script limit; we're nowhere near that.

- [ ] **Step 4: Smoke test:** `curl https://skwotty-api-dev.dvillegaspro.workers.dev/health` → `{"ok":true}`. Hit `/v1/blueprints` unauth → 401.

### Task 3: Mirror for sync-server (optional)

If you ever change the sync server schema, you want a dev mirror too. Same `[env.dev]` block, but the sync-server's D1 binding needs a separate D1 database (`skwotty-sync-dev`). Skip if you're not currently iterating on sync.

### Task 4: Wire Vercel preview deploys at the dev worker

- [ ] **Step 1: Add a Vercel "preview" environment variable:**
  - `VITE_API_URL = "https://skwotty-api-dev.dvillegaspro.workers.dev"` scoped to "preview" deployments.
  - Leave "production" pointing at the prod worker.
- [ ] **Step 2: Verify** by opening any non-master PR's preview URL; check the network tab — API calls should hit `*-dev`.

### Task 5: Add a `seed:dev` script

Reproducible test data is the whole point. Add a script that:
1. Connects to the dev DB.
2. Wipes user-owned tables (workouts, blueprints, programs, exercises with `is_custom=true`).
3. Re-seeds with a known scenario: one coach user, one client user, a program with 4 weeks of workouts, ~20 completed workouts with variety, etc.

Put it in `packages/api/scripts/seed-dev.ts` and run via `pnpm tsx scripts/seed-dev.ts`. Reads `DATABASE_URL` from env so you can also use it against any Neon branch via `DATABASE_URL=... pnpm tsx scripts/seed-dev.ts`.

### Task 6: Update the migration workflow doc

Add to `docs/MIGRATIONS.md` (create if missing): the canonical sequence for new schema changes is now

1. Write the Drizzle migration locally.
2. Apply against the dev Neon branch (or a one-off branch off `dev` if it's a risky migration).
3. Smoke-test against the dev worker.
4. If it looks good: apply to production, then deploy the prod worker.
5. If it's bad: roll back via Neon branch restore from the snapshot taken before step 2.

### Task 7: (Optional) GitHub Actions auto-deploy for dev

If you want pushes to `dev` (or another named) branch to auto-deploy:

```yaml
# .github/workflows/deploy-dev.yml
on:
  push:
    branches: [dev]
jobs:
  deploy-api-dev:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v3
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: pnpm }
      - run: pnpm install
      - run: pnpm --filter @skwotty/api exec wrangler deploy --env dev
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
```

Solo-dev value is moderate — `pnpm --filter @skwotty/api exec wrangler deploy --env dev` from a local shell is one command anyway. Skip until manual deploys feel annoying.

---

## Phase 2 — Staging (defer until needed)

A staging env adds a third copy of everything: `skwotty-api-staging`, Neon branch `staging`, Vercel `staging.skwotty.vercel.app`. Workflow becomes prod ← staging ← dev ← local.

**When it pays for itself:**
- You have external users (coaching clients?) who'd notice breakage. Staging lets them validate releases on real-ish data without risking prod.
- You release on a cadence (weekly? monthly?) and need a soak period.
- You're testing things that interact with paid third-party services (Resend email sends, Cloudflare R2 storage, Sentry) and want to confirm they work end-to-end before hitting prod traffic.

**When it doesn't pay off (current state):**
- Solo user, auto-deploy on master, manual smoke tests on local dev are enough.
- Adds friction: two more deploys per release, two more sets of secrets to rotate, two more places to debug when something's "off."

**If/when we do staging,** copy the dev tasks above with `-staging` suffixes; the only real difference is the deploy trigger — staging deploys on push to a `release/*` branch (or via a manual GitHub Action), not on every commit.

---

## Risks / open questions

- **Neon free tier limit.** Free tier allows 10 branches. We'd be at 3 (`production`, `dev`, `staging` if added) plus any short-lived migration-test branches. Fine for now; if branch creation starts failing, upgrade or aggressively delete one-off branches.
- **Cloudflare worker pricing.** Each env is a separate worker, but they share request quota on the free plan (100k req/day). Below current traffic, no concern.
- **Resend transactional email.** The `EMAIL_FROM` for dev should be something like `noreply@skwotty.app` still (the domain is verified), but with subject prefix or a deliberately-failing recipient to avoid sending real-looking emails to real-looking addresses in dev test runs. Alternative: use a test inbox (e.g., a `+dev` Gmail alias) and route there.
- **`db:push` vs migrations.** Currently `packages/api/package.json` exposes `db:push` (which sync-applies schema). Migrations are tracked in `packages/api/drizzle/` but `drizzle-kit migrate` has never been run against production (no `__drizzle_migrations` table exists). Going forward, prefer `drizzle-kit generate` + `drizzle-kit migrate` so migrations are versioned. The 2026-05-14 blueprint-split migration was applied as raw SQL via Neon MCP — that's fine for one-offs but doesn't scale. Decide on a canonical migration tool before the next schema change.

---

## Estimated effort

- Phase 1 (dev): **~4 hours** end-to-end including the seed script, mostly waiting on Neon/Cloudflare/Vercel UI clicks.
- Phase 2 (staging): **~2 hours** once Phase 1 is in place (mostly copy-paste with new names).

---

**Plan complete. Not executed.** Move tasks to a TodoWrite/execution skill when you're ready to wire it up.
