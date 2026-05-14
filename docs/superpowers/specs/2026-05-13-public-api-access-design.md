# Public API Access + Test Service Accounts — Design Spec

## Overview

Two related capabilities, bundled because they share the same auth surface (API keys, `sk_` bearer tokens):

1. **Public API access** — turn `/v1/*` into a real first-class product feature: any signed-up user can mint an API key in Settings and use it from anywhere (curl, scripts, Postman, third-party tools). Backed by auto-generated OpenAPI documentation served at `/docs/api`, so users actually know what endpoints exist and how to call them.
2. **Test service accounts** — two persistent test users (one coach, one client) with stable API keys, used by the integration test suite. Eliminates the current silent-skip behavior in `coaching.test.ts` and the orphan-user pollution from `api.test.ts` running against production.

This is mostly a *productization* spec, not a new-feature spec — the auth mechanism (API keys with `sk_` prefix, hashed at rest, recognized by middleware) is already shipped and exercised by tests. What's missing is documentation, test fixtures, and a few discoverability touches.

### In scope
- New `is_service_account` column on `users` to mark test/system accounts
- Seed script that idempotently provisions two service accounts with API keys
- Refactor of `coaching.test.ts` and `api.test.ts` to consume key-based fixtures
- Retrofit of every `/v1/*` route with `@hono/zod-openapi` route definitions
- A `GET /openapi.json` endpoint serving the generated spec
- Public `/docs/api` route in the web app rendering Stoplight Elements (or Swagger UI) against the spec
- Settings link to the new docs page

### Out of scope (explicit)
- Admin / "mint a key on behalf of user X" endpoint
- Multi-tenant or org concept
- Rate limiting (document "no rate limits today" in the API docs)
- Webhook system
- Public OAuth (`/v1/auth/google` stays first-party)
- Auto-writing keys to `.dev.vars` from the seed script — keys print to stdout once and the user copies them manually
- Backfill of historical `users.is_service_account=true` for existing accounts (column defaults `false`, applies only to new service accounts)
- Versioning the API (`/v1/*` stays the namespace; no `/v2`)

## Goals

- **A user signing up today can have a working API key + a curl example running against their data within 2 minutes.** This is the success criterion for Component B.
- **`pnpm test` in `packages/api/` runs the full coaching suite, not the current silent-skip subset.** This is the success criterion for Component A.
- **The OpenAPI spec is the single source of truth** for the public API. Hand-written drift between code and docs is the failure mode this prevents.

## Component A — Test Service Accounts

### Schema change

Add one column to `users`:

```ts
isServiceAccount: boolean("is_service_account").notNull().default(false)
```

Migration is additive only — existing rows backfill to `false`. No index needed (low cardinality, queried by ID).

Reason to keep it on `users` rather than a separate `service_accounts` table: service accounts ARE users in every way that matters (they own workouts, can be a coach or client, have API keys). The flag exists only so future analytics/billing/cleanup queries can `WHERE is_service_account = false`. Subordinate to the existing user model, not a parallel one.

### Seed script

`packages/api/scripts/seed-test-accounts.ts`, invoked via `pnpm seed:test-accounts` (new entry in `packages/api/package.json`). Behavior:

1. Connects to the DB using `DATABASE_URL` from the local environment (same as `db:push`).
2. Upserts two users by stable email:
   - `coach-test@skwotty.dev` — `isServiceAccount=true`, `isCoach=true`, name `"Test Coach"`, password set to a random unguessable value (these users never log in via password — only via API key).
   - `client-test@skwotty.dev` — `isServiceAccount=true`, `isCoach=false`, name `"Test Client"`, same random password treatment.
3. Ensures the coaching relationship exists:
   - One `coach_clients` row between them with `status='active'`, `accepted_at=now()` if absent.
   - One `programs` row owned by the coach for that client with `status='active'` if absent.
4. Provisions API keys:
   - For each of the two users, revokes any existing `api_keys` rows where `name='service-account-test'` (sets `revoked_at`).
   - Inserts a fresh `api_keys` row for each (name=`service-account-test`), generating the `sk_…` token using the same logic as `routes/keys.ts:generateApiKey`.
5. Prints to stdout once:

   ```
   TEST_COACH_KEY=sk_xxxxxxxxxxxxx
   TEST_CLIENT_KEY=sk_yyyyyyyyyyyyy

   Copy these into packages/api/.dev.vars for local testing,
   or into GitHub Actions secrets for CI.
   They will not be shown again — re-run this script to rotate.
   ```

Re-running the script is safe: users get upserted, relationships get the `if absent` treatment, old keys get revoked and new ones minted. The script is its own source of truth — no separate "seed-once" flag.

### Test refactor

`packages/api/tests/coaching.test.ts`:
- Reads `TEST_COACH_KEY` and `TEST_CLIENT_KEY` from `process.env` instead of `TEST_SESSION_ID` / `TEST_SESSION_ID_2`.
- The `api()` helper sends `Authorization: Bearer ${TEST_COACH_KEY}` by default; coaching-claim tests pass `TEST_CLIENT_KEY` for the second-user calls.
- When either key is missing: emit one loud warning via `console.warn` at suite startup ("⚠ TEST_COACH_KEY / TEST_CLIENT_KEY not set — coaching integration tests will be skipped. Run `pnpm seed:test-accounts` and copy the values into .dev.vars."), then `describe.skip` the rest of the file. This is louder than the current per-`it`-`return` silent skip.

`packages/api/tests/api.test.ts`:
- Keeps its existing signup-fresh-user flow (it specifically tests signup and would lose coverage if removed).
- Adds an optional `apiAs(key)` helper that wraps `fetch` with a given bearer token. Used by a new small describe block at the bottom: "Service account smoke" that does `GET /v1/me` with the coach key and asserts the response.

`packages/api/tests/coaching-kpis.test.ts`, `coaching-deviation.test.ts`, `invite-token.test.ts`: untouched. They're pure-function tests with no auth.

### CI integration

GitHub Actions workflow (assumed to exist for the API package — verify during implementation; if it doesn't, this spec ships without CI changes and we document the local workflow only) gets two new secrets: `TEST_COACH_KEY`, `TEST_CLIENT_KEY`. Passed through to the test step as env vars.

## Component B — Public API Documentation

### Approach: code-generated OpenAPI

Every existing `/v1/*` route gets retrofitted with `@hono/zod-openapi`. This is the single biggest piece of work in the plan — it's mechanical but covers ~150 route handlers across 9 route files (`auth`, `user`, `keys`, `exercises`, `workouts`, `templates`, `media`, `coaching`, plus the `/health` and `/sync` top-level ones).

Why generate instead of hand-write:
- The user explicitly picked this option in brainstorm; rationale was sync drift between code and docs.
- Zod schemas already exist for nearly every request body (used by `.parse()` calls in routes). The retrofit is mostly "wrap them in `z.object` defined inline → move into a shared schema module → reference in `createRoute(...)`".
- Response shapes are currently informal. Retrofit forces a `responseSchema` definition, which is independently valuable (typesafe response builders, fewer ad-hoc `{ data: ... }` constructions).

### Implementation pattern

Pattern lifted from `@hono/zod-openapi` docs, adjusted to skwotty's existing conventions:

```ts
// packages/api/src/routes/keys.ts (retrofit shape)
import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi"
import { apiKeyDto, apiKeyListDto, errorDto } from "../schemas/openapi"

export const keysRoutes = new OpenAPIHono<AppEnv>()

const createKeyRoute = createRoute({
  method: "post",
  path: "/",
  tags: ["API Keys"],
  security: [{ bearerAuth: [] }],
  request: {
    body: { content: { "application/json": { schema: z.object({ name: z.string() }) } } },
  },
  responses: {
    201: { content: { "application/json": { schema: apiKeyDto } }, description: "Key created" },
    400: { content: { "application/json": { schema: errorDto } }, description: "Invalid name" },
    401: { content: { "application/json": { schema: errorDto } }, description: "Unauthorized" },
  },
})

keysRoutes.openapi(createKeyRoute, async (c) => { /* existing handler body */ })
```

Conventions to follow:
- Shared response/request schemas live in `packages/api/src/schemas/openapi.ts`. Existing Zod schemas in `packages/core/src/dto/` get re-exported (or in some cases, inlined) here so the OpenAPI spec is self-contained at the API package.
- Every route gets a `tags` value matching its file (Auth, Me, Keys, Exercises, Workouts, Templates, Media, Coaching).
- Every authed route declares `security: [{ bearerAuth: [] }]`. The security scheme is registered globally as `bearerAuth` with `type: "http"`, `scheme: "bearer"`, `bearerFormat: "API Key"`.
- Errors: a single `errorDto = z.object({ error: z.object({ code: z.string(), message: z.string() }) })` referenced everywhere. Status codes (400, 401, 403, 404, 409, 500) are declared per route with this shape.

### OpenAPI JSON endpoint

`packages/api/src/index.ts` mounts:

```ts
app.doc("/openapi.json", {
  openapi: "3.1.0",
  info: { title: "Skwotty API", version: "1.0.0", description: "Public REST API for Skwotty workout tracking." },
  servers: [{ url: "https://skwotty-api.dvillegaspro.workers.dev", description: "Production" }],
})
```

Publicly accessible (no auth required to read the schema — it doesn't expose data, just shapes).

### Docs UI route

New web route: `packages/web/src/routes/docs.api.tsx` (public — sits outside the `_app` layout, no auth gate).

Renders Stoplight Elements via the `@stoplight/elements` npm package. Reasons over Swagger UI:
- Better default styling, matches dark-theme aesthetic better
- Built-in "try it" panel with bearer-token field
- Better organized for grouped endpoints (tags map to nav)

```tsx
import "@stoplight/elements/styles.min.css"
import { API } from "@stoplight/elements"

export const Route = createFileRoute("/docs/api")({
  component: () => (
    <API apiDescriptionUrl="https://skwotty-api.dvillegaspro.workers.dev/openapi.json"
         router="hash"
         layout="sidebar" />
  ),
})
```

If `@stoplight/elements` adds excessive bundle weight (it's React-based and ~300KB gzipped), fall back to Swagger UI via `swagger-ui-react`. Decision deferred to implementation — measure first.

### Settings discoverability

`packages/web/src/routes/_app/settings.tsx`: under the existing "API Keys" link, add a smaller secondary link to `/docs/api` with copy "Read the API docs →". No other nav changes.

### Documentation content beyond the OpenAPI spec

Stoplight Elements renders the spec, but doesn't have a place for prose like "what is an API key, how do I use it, what's the rate limit policy". Solution: add an `info.description` field on the OpenAPI doc with markdown content — Stoplight renders this as the "Overview" page in the sidebar. Content:

- One paragraph: what the API is, who it's for ("anyone who wants programmatic access to their own Skwotty data")
- Auth section: how to get a key (link back to `/api-keys`), how to use it (header format, curl example)
- Base URL
- Versioning policy: `/v1/*` is stable; breaking changes will go to `/v2`
- Rate limits: "None today. May add per-key rate limits in the future; we'll announce before enforcing."
- Errors: error envelope shape, common codes
- Support: link to GitHub issues or email

This keeps everything inside one OpenAPI doc — no separate markdown file to drift out of sync.

## Component C — Discoverability touches (smallest)

- `packages/web/src/routes/_app/settings.tsx`: small "Read the API docs →" link below "API Keys".
- `packages/web/src/routes/_app/api-keys.tsx`: after a key is successfully created, the "Copy this key now" panel gains a one-line `curl` example:
  ```
  curl https://skwotty-api.dvillegaspro.workers.dev/v1/me \
    -H "Authorization: Bearer sk_…"
  ```
  Renders with the actual just-minted key inlined for easy copy.

## Build Sequence

Suggested phasing for the implementation plan:

### Phase 1 — Foundation (~1 day equivalent)
1. Schema migration: `users.is_service_account` column
2. Seed script (`pnpm seed:test-accounts`)
3. Run script against local DB and Neon prod DB, capture keys
4. Refactor `coaching.test.ts` and `api.test.ts` to consume the keys
5. Verify full suite runs locally with `TEST_COACH_KEY`/`TEST_CLIENT_KEY` set

### Phase 2 — OpenAPI retrofit (~3 days equivalent — the meaty one)
6. Install `@hono/zod-openapi`
7. Define shared response/error schemas in `packages/api/src/schemas/openapi.ts`
8. Retrofit routes file by file: `health` → `auth` → `user` → `keys` → `exercises` → `templates` → `workouts` → `media` → `coaching`
   - Each file is its own commit so we can stop mid-way without breaking master
9. Add `app.doc("/openapi.json", ...)` mount
10. Verify spec is valid via Spectral or another OpenAPI linter

### Phase 3 — Docs UI (~½ day equivalent)
11. Install `@stoplight/elements`
12. Add public `/docs/api` route, render Stoplight Elements against `/openapi.json`
13. Measure bundle size impact; swap to Swagger UI if Stoplight is >500KB
14. Write the `info.description` markdown (overview, auth, errors, support)

### Phase 4 — Polish (~½ day equivalent)
15. Settings page link to docs
16. `curl` example in the api-keys creation flash
17. CHANGELOG entry
18. End-to-end smoke: sign up fresh user → generate key → use key in a curl from the docs page → response comes back

Each phase is independently shippable. Phase 1 alone closes the test-fixture gap.

## Risks & Open Questions

- **Bundle size of `@stoplight/elements`**: ~300-400KB gzipped from past experience. Acceptable for a docs route used infrequently, but verify. Swagger UI is similar weight; lighter options (rapidoc, redoc-static) exist if needed.
- **Zod schema duplication**: Some request schemas already live in `packages/core/src/dto/` (used by both API and web for typing). The OpenAPI route definitions need them at the API package. Should we re-export from core, copy them, or extract them to a fully shared package? Recommend re-export with the existing pattern; copies are the drift risk we're trying to eliminate.
- **`@hono/zod-openapi` and existing middleware**: The retrofit replaces `new Hono<AppEnv>()` with `new OpenAPIHono<AppEnv>()`. Verify during phase 2 that existing `authMiddleware`, `errorHandler`, etc. still slot in unchanged. If there's an incompatibility, the whole retrofit blocks until resolved.
- **Service account login fallback**: If we ever need to log in as one of these accounts via the web UI (debugging), they have a random password and no recovery flow. Acceptable for now; document the manual SQL escape hatch in `coaching-status.md` follow-ups.
- **Spec drift on response shapes**: The retrofit forces explicit response schemas. There's a real chance some routes return shapes that don't quite match what consumers (web app, mobile, this test suite) expect. Catch these during phase 2 by running the existing test suite after each route file's retrofit.

## Success Criteria

The plan is done when:

1. A new user can sign up, navigate to `/api-keys`, generate a key, click into `/docs/api`, paste the key into Stoplight's "try it" panel, and successfully call `GET /v1/me` — all inside a single uninterrupted browser session.
2. `pnpm test` in `packages/api/` shows the coaching test suite running (not skipped) against a Neon DB seeded by `pnpm seed:test-accounts`.
3. `GET /openapi.json` returns a valid OpenAPI 3.1 document covering every `/v1/*` endpoint, validated by an OpenAPI linter.
4. CHANGELOG entry merged to master.
