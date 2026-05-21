# Sentry Feedback Widget + GitHub Issue Bridge — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the Sentry user feedback widget on `packages/web` and a `POST /v1/feedback` worker route on `packages/api` that turns each authenticated submission into a GitHub issue in `dan-ville/skwotty`.

**Architecture:** Sentry SDK widget captures feedback (screenshot + replay attached). After Sentry capture succeeds, the widget's `onSubmitSuccess` callback POSTs the payload to our Cloudflare Worker, which uses `@octokit/core` to create a GitHub issue labeled `user-feedback`. The label triggers GitHub's project workflow to auto-add the issue to Project #2. Anonymous feedback reaches Sentry only.

**Tech Stack:** `@sentry/react` v10.51 (frontend) · Hono on Cloudflare Workers (backend) · `@octokit/core` (new) · Zod (existing) · Vitest (existing).

**Branch:** `feature/sentry-feedback-widget` (already cut off master, spec committed at `5f62b6a`).

**Story:** https://github.com/dan-ville/skwotty/issues/34

---

## File Structure

**Frontend (`packages/web`):**
- Create: `src/lib/feedback.ts` — `composeSentryUrl()` helper + `createOnSubmitSuccess()` factory
- Create: `src/lib/__tests__/feedback.test.ts` — pure-helper tests
- Modify: `src/lib/sentry.ts` — add `Sentry.feedbackIntegration({...})` to integrations array
- Modify: `src/lib/auth-context.tsx` — wire `Sentry.setUser()` on login/logout
- Modify: `.env.example` — add `VITE_SENTRY_ORG_SLUG`, `VITE_SENTRY_PROJECT_SLUG`

**Backend (`packages/api`):**
- Create: `src/lib/feedback-issue.ts` — `buildFeedbackIssue()` pure helper (title, body, labels)
- Create: `tests/feedback-issue.test.ts` — pure-helper tests
- Create: `src/routes/feedback.ts` — `POST /v1/feedback` Hono route
- Modify: `src/types.ts` — add `GITHUB_FEEDBACK_TOKEN` + `GITHUB_FEEDBACK_REPO` to Bindings
- Modify: `src/index.ts` — register the new route under `/v1/feedback`
- Modify: `package.json` — add `@octokit/core` dependency

**Manual (outside this plan):**
- New wrangler secret `GITHUB_FEEDBACK_TOKEN`
- New `user-feedback` GitHub label
- Enable Project #2 auto-add workflow filtering label `user-feedback`
- Set `VITE_SENTRY_ORG_SLUG` and `VITE_SENTRY_PROJECT_SLUG` env vars locally + on Vercel

---

## Pre-flight checklist (user does once, OUTSIDE the plan)

These are external configuration steps. The plan's tasks assume they're done by the time the smoke test runs.

- [ ] **Create fine-grained GitHub PAT** at https://github.com/settings/personal-access-tokens/new
  - Resource owner: `dan-ville`
  - Repository access: `Only select repositories` → `dan-ville/skwotty`
  - Permissions → Repository permissions → **Issues: Read and write**
  - Expiration: 90 days (set a calendar reminder to rotate)
  - Generate, copy the `github_pat_...` token
- [ ] **Set the wrangler secret:**
  ```powershell
  cd packages/api
  & "C:\Program Files\GitHub CLI\gh.exe" --version  # sanity check we know where gh is
  npx wrangler secret put GITHUB_FEEDBACK_TOKEN
  # paste the PAT when prompted
  ```
- [ ] **Find your Sentry org slug + project slug.** Open the Sentry web UI for the `skwotty-web` project. The URL is `https://<org-slug>.sentry.io/projects/skwotty-web/`. Note `<org-slug>` (e.g. `daniel-villegas` based on the existing `sentry:sourcemaps` script in `packages/api/package.json`) and the project slug (`skwotty-web`).
- [ ] **Set frontend env vars** in `packages/web/.env` (create if missing):
  ```
  VITE_SENTRY_ORG_SLUG=<your-org-slug>
  VITE_SENTRY_PROJECT_SLUG=skwotty-web
  ```
  Also set both in Vercel: Settings → Environment Variables → add for Production + Preview.
- [ ] **Create the GitHub label:**
  ```powershell
  & "C:\Program Files\GitHub CLI\gh.exe" label create "user-feedback" --color FBCA04 --description "Submitted via the in-app feedback widget" --repo dan-ville/skwotty
  ```
- [ ] **Enable "Auto-add to project" workflow** on Project #2:
  1. Open https://github.com/users/dan-ville/projects/2/workflows
  2. Click **Auto-add to project**
  3. Filter: `is:issue label:user-feedback`
  4. Save + enable

When all six are done, proceed with the tasks below.

---

## Task 1: Backend pure helper — `buildFeedbackIssue`

**Files:**
- Create: `packages/api/src/lib/feedback-issue.ts`
- Test: `packages/api/tests/feedback-issue.test.ts`

- [ ] **Step 1: Write the failing test**

`packages/api/tests/feedback-issue.test.ts`:

```typescript
import { describe, it, expect } from "vitest"
import { buildFeedbackIssue } from "../src/lib/feedback-issue"

describe("buildFeedbackIssue", () => {
  const base = {
    message: "Save button doesn't work on the planned workout page",
    url: "https://skwotty.vercel.app/workout/abc-123/edit",
    eventID: "evt_abc",
    sentryUrl: "https://daniel-villegas.sentry.io/issues/feedback/?projectSlug=skwotty-web&eventId=evt_abc",
    userId: "user_xyz",
  }

  it("uses the first 60 chars of the message in the title with the [Feedback] prefix", () => {
    const out = buildFeedbackIssue(base)
    expect(out.title).toBe("[Feedback] Save button doesn't work on the planned workout p")
  })

  it("keeps short messages intact (no truncation)", () => {
    const out = buildFeedbackIssue({ ...base, message: "Typo on /about" })
    expect(out.title).toBe("[Feedback] Typo on /about")
  })

  it("collapses newlines in the title to spaces", () => {
    const out = buildFeedbackIssue({ ...base, message: "Line one\nLine two\nLine three" })
    expect(out.title).toBe("[Feedback] Line one Line two Line three")
  })

  it("trims trailing whitespace on the title", () => {
    const out = buildFeedbackIssue({ ...base, message: "Hi   " })
    expect(out.title).toBe("[Feedback] Hi")
  })

  it("returns the `user-feedback` label", () => {
    expect(buildFeedbackIssue(base).labels).toEqual(["user-feedback"])
  })

  it("renders identity, page, sentry link, and message in the body", () => {
    const out = buildFeedbackIssue({ ...base, name: "Jane", email: "jane@example.com" })
    expect(out.body).toContain("**Submitted by:** Jane <jane@example.com>")
    expect(out.body).toContain("**User ID:** user_xyz")
    expect(out.body).toContain(`**Page:** ${base.url}`)
    expect(out.body).toContain(`**Sentry feedback (with screenshot + session replay):** ${base.sentryUrl}`)
    expect(out.body).toContain(base.message)
  })

  it("falls back to email-only when name is missing", () => {
    const out = buildFeedbackIssue({ ...base, email: "jane@example.com" })
    expect(out.body).toContain("**Submitted by:** jane@example.com")
  })

  it('falls back to "anonymous" when neither name nor email is set', () => {
    const out = buildFeedbackIssue(base)
    expect(out.body).toContain("**Submitted by:** anonymous")
  })

  it("preserves multi-line user messages in the body unchanged", () => {
    const message = "Steps:\n1. Open app\n2. Click save\n3. Nothing happens"
    const out = buildFeedbackIssue({ ...base, message })
    expect(out.body).toContain(message)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run from `packages/api`:
```bash
pnpm test feedback-issue
```

Expected: FAIL with `Cannot find module '../src/lib/feedback-issue'`.

- [ ] **Step 3: Write the implementation**

`packages/api/src/lib/feedback-issue.ts`:

```typescript
export type FeedbackIssueInput = {
  message: string
  name?: string
  email?: string
  url: string
  eventID: string
  sentryUrl: string
  userId: string
}

export type FeedbackIssueOutput = {
  title: string
  body: string
  labels: string[]
}

const TITLE_MAX = 60

function buildTitle(message: string): string {
  const singleLine = message.replace(/\s+/g, " ").trim()
  const truncated = singleLine.length > TITLE_MAX ? singleLine.slice(0, TITLE_MAX) : singleLine
  return `[Feedback] ${truncated}`
}

function buildSubmittedBy(input: FeedbackIssueInput): string {
  if (input.name && input.email) return `${input.name} <${input.email}>`
  if (input.name) return input.name
  if (input.email) return input.email
  return "anonymous"
}

export function buildFeedbackIssue(input: FeedbackIssueInput): FeedbackIssueOutput {
  const body = [
    `**Submitted by:** ${buildSubmittedBy(input)}`,
    `**User ID:** ${input.userId}`,
    `**Page:** ${input.url}`,
    `**Sentry feedback (with screenshot + session replay):** ${input.sentryUrl}`,
    "",
    "---",
    "",
    input.message,
  ].join("\n")

  return {
    title: buildTitle(input.message),
    body,
    labels: ["user-feedback"],
  }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test feedback-issue`

Expected: 9 tests passing.

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/lib/feedback-issue.ts packages/api/tests/feedback-issue.test.ts
git commit -m "feat(api): pure helper to build GitHub issue payload from feedback"
```

---

## Task 2: Add @octokit/core dependency

**Files:**
- Modify: `packages/api/package.json`

- [ ] **Step 1: Install the dep**

Run from repo root:
```bash
pnpm --filter @skwotty/api add @octokit/core@^7
```

Expected: `packages/api/package.json` gets a `"@octokit/core": "^7.x.x"` line in `dependencies`.

- [ ] **Step 2: Verify it imports cleanly**

Run:
```bash
pnpm --filter @skwotty/api exec tsc -p . --noEmit
```

Expected: clean (no errors). (If TS complains about `@octokit/core` types, the package ships its own — should resolve automatically.)

- [ ] **Step 3: Commit**

```bash
git add packages/api/package.json pnpm-lock.yaml
git commit -m "chore(api): add @octokit/core for the GitHub feedback bridge"
```

---

## Task 3: Extend AppEnv bindings

**Files:**
- Modify: `packages/api/src/types.ts`

- [ ] **Step 1: Add the new binding**

Edit `packages/api/src/types.ts`. Current state:

```typescript
export type Bindings = {
  DATABASE_URL: string
  MEDIA_BUCKET: R2Bucket
  SENTRY_DSN: string
  SENTRY_ENVIRONMENT?: string
  APP_PUBLIC_URL?: string
  RESEND_API_KEY?: string
  EMAIL_FROM?: string
}
```

Add `GITHUB_FEEDBACK_TOKEN` and `GITHUB_FEEDBACK_REPO` so it becomes:

```typescript
export type Bindings = {
  DATABASE_URL: string
  MEDIA_BUCKET: R2Bucket
  SENTRY_DSN: string
  SENTRY_ENVIRONMENT?: string
  APP_PUBLIC_URL?: string
  RESEND_API_KEY?: string
  EMAIL_FROM?: string
  GITHUB_FEEDBACK_TOKEN?: string  // wrangler secret; optional so dev without the secret doesn't crash
  GITHUB_FEEDBACK_REPO?: string    // e.g. "dan-ville/skwotty" — wrangler vars
}
```

- [ ] **Step 2: Set the repo as a wrangler var**

Edit `packages/api/wrangler.toml` (don't commit secret values — `GITHUB_FEEDBACK_TOKEN` is set via `wrangler secret put`, which is done manually in the pre-flight checklist).

Find the `[vars]` section in `wrangler.toml` and add:
```toml
GITHUB_FEEDBACK_REPO = "dan-ville/skwotty"
```

If there's no `[vars]` section yet, add one before any `[env.xxx]` blocks.

- [ ] **Step 3: Typecheck**

Run: `pnpm --filter @skwotty/api exec tsc -p . --noEmit` — must be clean.

- [ ] **Step 4: Commit**

```bash
git add packages/api/src/types.ts packages/api/wrangler.toml
git commit -m "feat(api): add GITHUB_FEEDBACK_TOKEN + GITHUB_FEEDBACK_REPO bindings"
```

---

## Task 4: Backend route — `POST /v1/feedback`

**Files:**
- Create: `packages/api/src/routes/feedback.ts`
- Modify: `packages/api/src/index.ts`

- [ ] **Step 1: Write the route**

`packages/api/src/routes/feedback.ts`:

```typescript
import { Hono } from "hono"
import { z } from "zod"
import { Octokit } from "@octokit/core"
import * as Sentry from "@sentry/cloudflare"
import type { AppEnv } from "../types"
import { success, error } from "../lib/response"
import { buildFeedbackIssue } from "../lib/feedback-issue"

export const feedbackRoutes = new Hono<AppEnv>()

const FeedbackBody = z.object({
  message: z.string().min(1).max(10_000),
  name: z.string().max(200).optional(),
  email: z.string().email().max(200).optional(),
  url: z.string().url().max(2048),
  eventID: z.string().min(1).max(200),
  sentryUrl: z.string().url().max(2048),
})

// POST /v1/feedback — auth-required (mounted under the /v1/* auth middleware)
feedbackRoutes.post("/", async (c) => {
  const userId = c.get("userId")

  let parsed: z.infer<typeof FeedbackBody>
  try {
    parsed = FeedbackBody.parse(await c.req.json())
  } catch (err) {
    return error(c, "validation_error", err instanceof z.ZodError ? err.errors.map((e) => e.message).join(", ") : "Invalid body", 400)
  }

  const token = c.env.GITHUB_FEEDBACK_TOKEN
  const repo = c.env.GITHUB_FEEDBACK_REPO
  if (!token || !repo) {
    // Not configured in this environment — the Sentry capture already succeeded client-side, so just acknowledge.
    return success(c, { ok: true, issueUrl: null, note: "github_bridge_not_configured" })
  }

  const issue = buildFeedbackIssue({ ...parsed, userId })

  const [owner, repoName] = repo.split("/")
  if (!owner || !repoName) {
    return error(c, "config_error", `GITHUB_FEEDBACK_REPO must be in 'owner/repo' form, got '${repo}'`, 500)
  }

  const octokit = new Octokit({ auth: token })

  try {
    const res = await octokit.request("POST /repos/{owner}/{repo}/issues", {
      owner,
      repo: repoName,
      title: issue.title,
      body: issue.body,
      labels: issue.labels,
    })
    return success(c, { ok: true, issueUrl: res.data.html_url })
  } catch (err) {
    // Don't fail the whole submission — Sentry already has the feedback.
    // Capture the GitHub error to Sentry so we know the bridge is broken.
    Sentry.captureException(err, {
      tags: { route: "/v1/feedback", github_repo: repo },
      extra: { eventID: parsed.eventID, url: parsed.url },
    })
    return error(c, "github_error", "Failed to create GitHub issue", 500)
  }
})
```

- [ ] **Step 2: Wire the route in `index.ts`**

Edit `packages/api/src/index.ts`. Find the route registrations (around line 54–61):

```typescript
app.route("/v1/keys", keysRoutes)
app.route("/v1/workouts", workoutsRoutes)
app.route("/v1/exercises", exercisesRoutes)
app.route("/v1/templates", templatesRoutes)
app.route("/v1/blueprints", blueprintsRoutes)
app.route("/v1/me", userRoutes)
app.route("/v1/media", mediaRoutes)
app.route("/v1/coaching", coachingRoutes)
```

Add the feedback import near the others (around line 16):
```typescript
import { feedbackRoutes } from "./routes/feedback"
```

And register the route right after `app.route("/v1/media", mediaRoutes)`:
```typescript
app.route("/v1/feedback", feedbackRoutes)
```

- [ ] **Step 3: Typecheck**

Run: `pnpm --filter @skwotty/api exec tsc -p . --noEmit` — must be clean.

- [ ] **Step 4: Commit**

```bash
git add packages/api/src/routes/feedback.ts packages/api/src/index.ts
git commit -m "feat(api): POST /v1/feedback creates GitHub issue via Octokit"
```

---

## Task 5: Frontend pure helper — `composeSentryUrl`

**Files:**
- Create: `packages/web/src/lib/feedback.ts`
- Test: `packages/web/src/lib/__tests__/feedback.test.ts`

- [ ] **Step 1: Write the failing test**

`packages/web/src/lib/__tests__/feedback.test.ts`:

```typescript
import { describe, it, expect } from "vitest"
import { composeSentryUrl } from "../feedback"

describe("composeSentryUrl", () => {
  it("builds the canonical Sentry feedback URL", () => {
    const url = composeSentryUrl({
      orgSlug: "daniel-villegas",
      projectSlug: "skwotty-web",
      eventID: "evt_abc123",
    })
    expect(url).toBe(
      "https://daniel-villegas.sentry.io/issues/feedback/?projectSlug=skwotty-web&eventId=evt_abc123",
    )
  })

  it("URL-encodes the projectSlug and eventID", () => {
    const url = composeSentryUrl({
      orgSlug: "my-org",
      projectSlug: "weird name",
      eventID: "evt with spaces",
    })
    expect(url).toContain("projectSlug=weird%20name")
    expect(url).toContain("eventId=evt%20with%20spaces")
  })

  it("returns null when orgSlug is missing", () => {
    const url = composeSentryUrl({
      orgSlug: "",
      projectSlug: "skwotty-web",
      eventID: "evt_abc",
    })
    expect(url).toBeNull()
  })

  it("returns null when projectSlug is missing", () => {
    const url = composeSentryUrl({
      orgSlug: "daniel-villegas",
      projectSlug: "",
      eventID: "evt_abc",
    })
    expect(url).toBeNull()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run from repo root:
```bash
pnpm --filter @skwotty/web test feedback
```

Expected: FAIL — `Cannot find module '../feedback'`.

- [ ] **Step 3: Write the implementation**

`packages/web/src/lib/feedback.ts`:

```typescript
export type SentryUrlInput = {
  orgSlug: string
  projectSlug: string
  eventID: string
}

export function composeSentryUrl(input: SentryUrlInput): string | null {
  if (!input.orgSlug || !input.projectSlug) return null
  const params = new URLSearchParams({
    projectSlug: input.projectSlug,
    eventId: input.eventID,
  })
  return `https://${input.orgSlug}.sentry.io/issues/feedback/?${params.toString()}`
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm --filter @skwotty/web test feedback`

Expected: 4 tests passing.

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/lib/feedback.ts packages/web/src/lib/__tests__/feedback.test.ts
git commit -m "feat(web): composeSentryUrl helper for feedback widget"
```

---

## Task 6: Add the bridge — POST helper in `feedback.ts`

**Files:**
- Modify: `packages/web/src/lib/feedback.ts`

This step doesn't have a pure-helper test (per the codebase convention, the network call wouldn't be valuable to mock-test). The behavior is verified during the end-to-end smoke test.

- [ ] **Step 1: Add `postFeedback` to `feedback.ts`**

Append to `packages/web/src/lib/feedback.ts`:

```typescript
import { Sentry } from "./sentry"

export type FeedbackPayload = {
  message: string
  name?: string
  email?: string
  url: string
  eventID: string
  sentryUrl: string
}

/**
 * Fire-and-forget POST to /v1/feedback. Resolves to the created issue URL on success,
 * null when the bridge is unconfigured or the call fails. Failures are logged as a
 * Sentry breadcrumb so we know if the bridge is broken — they never bubble up to the
 * user (the Sentry capture already succeeded; the GitHub issue is best-effort).
 */
export async function postFeedback(payload: FeedbackPayload, opts: {
  apiUrl: string
  sessionId: string
}): Promise<string | null> {
  try {
    const res = await fetch(`${opts.apiUrl}/v1/feedback`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${opts.sessionId}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      Sentry.addBreadcrumb({
        category: "feedback-bridge",
        level: "warning",
        message: `POST /v1/feedback failed with ${res.status}`,
      })
      return null
    }
    const json = (await res.json()) as { data?: { issueUrl?: string | null } }
    return json.data?.issueUrl ?? null
  } catch (err) {
    Sentry.addBreadcrumb({
      category: "feedback-bridge",
      level: "error",
      message: `POST /v1/feedback threw: ${err instanceof Error ? err.message : String(err)}`,
    })
    return null
  }
}
```

- [ ] **Step 2: Typecheck**

Run: `pnpm --filter @skwotty/web exec tsc -p . --noEmit` — must be clean.

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/lib/feedback.ts
git commit -m "feat(web): postFeedback bridge from widget to /v1/feedback"
```

---

## Task 7: Wire `Sentry.setUser` in the auth context

**Files:**
- Modify: `packages/web/src/lib/auth-context.tsx`

- [ ] **Step 1: Update auth-context.tsx**

Edit `packages/web/src/lib/auth-context.tsx`. Current `login`/`logout` callbacks (lines 32–53):

```typescript
const login = useCallback((sessionId: string, user: User) => {
  localStorage.setItem("skwotty_session", sessionId)
  localStorage.setItem("skwotty_user", JSON.stringify(user))
  setState({ sessionId, user })
  queryClient.clear()
}, [queryClient])

const logout = useCallback(() => {
  // ...
  setState({ sessionId: null, user: null })
  queryClient.clear()
}, [queryClient])
```

At the top of the file, add the Sentry import:
```typescript
import { Sentry } from "./sentry"
```

In `login`, after `setState(...)`, add:
```typescript
Sentry.setUser({ id: user.id, email: user.email, username: user.name ?? undefined })
```

In `logout`, after `setState(...)`, add:
```typescript
Sentry.setUser(null)
```

Also, when the component mounts and a user is already in localStorage (returning visitor), set the Sentry user. Add a `useEffect` after the `useState(loadSession)` call:

```typescript
useEffect(() => {
  if (state.user) {
    Sentry.setUser({ id: state.user.id, email: state.user.email, username: state.user.name ?? undefined })
  }
  // Run only once on mount — subsequent changes go through login/logout
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [])
```

Add `useEffect` to the React imports at the top of the file.

- [ ] **Step 2: Typecheck**

Run: `pnpm --filter @skwotty/web exec tsc -p . --noEmit` — must be clean.

- [ ] **Step 3: Run existing tests to verify no regression**

Run: `pnpm --filter @skwotty/web test --run`

Expected: all existing tests still pass (auth-context isn't tested directly, so this just confirms we didn't break anything compile-time).

- [ ] **Step 4: Commit**

```bash
git add packages/web/src/lib/auth-context.tsx
git commit -m "feat(web): bind Sentry user identity to auth state"
```

---

## Task 8: Wire the feedback widget into `sentry.ts`

**Files:**
- Modify: `packages/web/src/lib/sentry.ts`
- Modify: `packages/web/.env.example`

- [ ] **Step 1: Add env var declarations to `.env.example`**

Append to `packages/web/.env.example` (create if missing):

```
VITE_SENTRY_ORG_SLUG=
VITE_SENTRY_PROJECT_SLUG=skwotty-web
```

- [ ] **Step 2: Add the feedback integration to `sentry.ts`**

Edit `packages/web/src/lib/sentry.ts`. The current `integrations` array (lines 14–21):

```typescript
integrations: [
  Sentry.browserTracingIntegration(),
  Sentry.replayIntegration({
    maskAllText: false,
    blockAllMedia: false,
  }),
  Sentry.consoleLoggingIntegration({ levels: ["log", "warn", "error"] }),
],
```

Replace with:

```typescript
integrations: [
  Sentry.browserTracingIntegration(),
  Sentry.replayIntegration({
    maskAllText: false,
    blockAllMedia: false,
  }),
  Sentry.consoleLoggingIntegration({ levels: ["log", "warn", "error"] }),
  Sentry.feedbackIntegration({
    autoInject: true,
    enableScreenshot: true,
    colorScheme: "system",
    showName: false,
    showEmail: false,
    useSentryUser: { email: "email", name: "username" },
    themeLight: { accentBackground: "#3b82f6" },
    themeDark: { accentBackground: "#3b82f6" },
    onSubmitSuccess: (data, eventID) => {
      const sessionId = localStorage.getItem("skwotty_session")
      if (!sessionId) return  // anonymous: Sentry captured it, but no GitHub issue
      const orgSlug = import.meta.env.VITE_SENTRY_ORG_SLUG ?? ""
      const projectSlug = import.meta.env.VITE_SENTRY_PROJECT_SLUG ?? ""
      const sentryUrl = composeSentryUrl({ orgSlug, projectSlug, eventID })
      if (!sentryUrl) {
        Sentry.addBreadcrumb({
          category: "feedback-bridge",
          level: "warning",
          message: "VITE_SENTRY_ORG_SLUG or VITE_SENTRY_PROJECT_SLUG missing — skipping GitHub bridge",
        })
        return
      }
      const apiUrl = import.meta.env.VITE_API_URL || "https://skwotty-api.dvillegaspro.workers.dev"
      postFeedback(
        {
          message: data.message,
          name: data.name || undefined,
          email: data.email || undefined,
          url: window.location.href,
          eventID,
          sentryUrl,
        },
        { apiUrl, sessionId },
      )  // fire-and-forget
    },
  }),
],
```

At the top of the file, add the import:
```typescript
import { composeSentryUrl, postFeedback } from "./feedback"
```

- [ ] **Step 3: Typecheck**

Run: `pnpm --filter @skwotty/web exec tsc -p . --noEmit` — must be clean.

- [ ] **Step 4: Run existing tests**

Run: `pnpm --filter @skwotty/web test --run`

Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/lib/sentry.ts packages/web/.env.example
git commit -m "feat(web): Sentry feedback widget with GitHub bridge callback"
```

---

## Task 9: End-to-end smoke test (manual)

This task can't be done by a subagent — it needs a real browser session. After all code is merged on the branch but BEFORE opening the PR, the user runs through this manually.

**Pre-conditions:**
- Pre-flight checklist (top of doc) is complete
- All previous tasks committed
- `pnpm --filter @skwotty/web dev` is running
- `pnpm --filter @skwotty/api dev` is running (wrangler dev with secrets bound)

- [ ] **Local smoke test**
  1. Open http://localhost:5173 in a browser
  2. Verify floating "Report a Bug" button is visible bottom-right on the login page
  3. Click it — form opens. Confirm: no name/email fields visible (because not logged in), description textarea + "Add a screenshot" button + Send button visible
  4. Submit with a test message ("test from logged-out state"). Confirm success toast appears.
  5. Open Sentry's User Feedback inbox — confirm the feedback arrived
  6. Open `dan-ville/skwotty` Issues — confirm NO new issue was created (logged-out path)
  7. Log in. The widget should still be visible
  8. Submit a feedback with a screenshot ("test from logged-in state")
  9. Open `dan-ville/skwotty` Issues — confirm new issue `[Feedback] test from logged-in state` exists, labeled `user-feedback`, body has identity + page URL + Sentry link
  10. Open Project #2 — confirm the new issue auto-added

- [ ] **Production smoke test** (after deploy)
  - Repeat steps 8–10 on the deployed Vercel preview against the deployed worker

If any step fails: investigate, fix, then re-run the affected step. Do not proceed to Task 10 until all checks pass.

---

## Task 10: Open the PR

**Files:**
- (nothing to change; this is a process step)

- [ ] **Step 1: Push the branch (already done at Task 0 / spec commit, but push again to bring up latest)**

```bash
git push
```

- [ ] **Step 2: Open the PR**

```powershell
& "C:\Program Files\GitHub CLI\gh.exe" pr create --repo dan-ville/skwotty --base master --head feature/sentry-feedback-widget --title "feat: Sentry user feedback widget + GitHub bridge" --body-file - <<EOF
## Summary
Closes #34.

Adds the Sentry user feedback widget (free SDK feature) to the web app, plus a new \`POST /v1/feedback\` worker route that creates a GitHub issue in this repo for every authenticated submission. Routes via our own backend instead of Sentry's Business-tier alert action.

## Stats
- New worker endpoint: \`POST /v1/feedback\` (auth-required)
- New pure helpers: \`buildFeedbackIssue\` (backend), \`composeSentryUrl\` + \`postFeedback\` (frontend)
- New env vars: \`VITE_SENTRY_ORG_SLUG\`, \`VITE_SENTRY_PROJECT_SLUG\` (web); \`GITHUB_FEEDBACK_TOKEN\`, \`GITHUB_FEEDBACK_REPO\` (api)
- New runtime dep: \`@octokit/core\`

## Test plan
- [x] Backend pure-helper tests (\`buildFeedbackIssue\`) — 9 cases
- [x] Frontend pure-helper tests (\`composeSentryUrl\`) — 4 cases
- [x] Manual smoke (see plan Task 9): widget renders, anonymous → Sentry only, authenticated → Sentry + GitHub issue + Project #2

## Spec
\`docs/superpowers/specs/2026-05-21-sentry-feedback-widget-design.md\`

## Plan
\`docs/superpowers/plans/2026-05-21-sentry-feedback-widget.md\`
EOF
```

(If the heredoc syntax misbehaves in PowerShell, fall back to writing the body to a temp file and using `--body-file <path>`.)

- [ ] **Step 3: Verify the PR**

Confirm the PR is open, mergeable, and CI (if any) passes. Link it from #34.

---

## Self-Review

After writing this plan, re-checked it against the spec:

**Spec coverage:**
- ✅ §1 Frontend widget config → Task 8
- ✅ §2 Sentry.setUser binding → Task 7
- ✅ §3 onSubmitSuccess callback → Task 8 (factored via `postFeedback` from Task 6)
- ✅ §4 POST /v1/feedback route → Tasks 1 + 4
- ✅ §5 GitHub repo config (label + workflow) → Pre-flight checklist
- ✅ §6 Sentry config → noted as no-op; env vars in Pre-flight + Task 8
- ✅ §7 Secrets → Pre-flight checklist + Task 3 (binding declaration)
- ✅ Acceptance criteria 1–7 → all covered between Tasks 1–8 + Task 9 smoke

**Placeholder scan:** No "TBD", no "implement later", every code step has actual code.

**Type consistency:**
- `FeedbackIssueInput` (backend, Task 1) and `FeedbackBody` Zod (Task 4) match: same `message`, `name?`, `email?`, `url`, `eventID`, `sentryUrl`. Backend route adds `userId` from auth context.
- `FeedbackPayload` (frontend, Task 6) matches the Zod-validated shape on the backend.
- `composeSentryUrl` argument shape and return type used consistently in Task 8.

**Scope check:** focused on one feature. One PR's worth of work.
