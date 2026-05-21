# Sentry User Feedback Widget → GitHub Issue routing

**Status:** Draft for review
**Date:** 2026-05-21
**Owner:** dan
**Implementation tracker:** GitHub issue TBD (filed once spec is approved)

## Goal

Let signed-in users submit feedback from anywhere in the web app via a floating widget. Each submission is captured in Sentry (with screenshot + Session Replay attached) and a parallel GitHub issue is opened in `dan-ville/skwotty` and added to Project #2 — without paying for Sentry's Business-tier alert-action feature.

## Constraint that shaped the design

Sentry's "Create new GitHub issue" alert action requires a Business or Enterprise plan. We're on the Developer tier. Workaround: keep the Sentry widget (free SDK feature) but route to GitHub via our own backend instead of Sentry's alert system.

## High-level shape

```
┌────────────────┐    1. submit     ┌──────────────────┐
│ Web app        │ ────────────────▶│ Sentry (capture, │
│ (Sentry widget)│                   │ replay, screenshot)
│                │   2. onSubmit-   │ + AI spam filter │
│                │      Success     └──────────────────┘
│                │ ────────────────▶
│                │                   ┌──────────────────┐
│                │      POST         │ packages/api     │
│                │      /v1/feedback │ Cloudflare Worker│
│                │                   └────────┬─────────┘
│                │                            │ 3. Octokit
│                │                            ▼
│                │                   ┌──────────────────┐
│                │                   │ GitHub REST API  │
│                │                   │ issues.create +  │
│                │                   │ label user-      │
│                │                   │ feedback         │
│                │                   └──────────────────┘
│                │                            │ 4. workflow
│                │                            ▼
│                │                   ┌──────────────────┐
│                │                   │ GitHub Project #2│
│                │                   │ (auto-add via    │
│                │                   │ label filter)    │
└────────────────┘                   └──────────────────┘
```

Two writes happen on submit: Sentry stores the feedback (with the visual context); our worker creates the GitHub issue (the action item). If the worker call fails, the Sentry capture still succeeded — no data loss.

## Components

### 1. Frontend — Sentry widget configuration

**File:** `packages/web/src/lib/sentry.ts`

Add `Sentry.feedbackIntegration({...})` to the existing `integrations:` array. Configuration:
- `autoInject: true` — Sentry mounts the floating button bottom-right on every page where Sentry is initialized
- `enableScreenshot: true` — user can attach a viewport screenshot
- `colorScheme: "system"` — match user's OS preference
- `useSentryUser: { email: "email", name: "username" }` — auto-fill from `Sentry.setUser()`
- `showName: false`, `showEmail: false` — hide form fields since they're auto-attributed; users don't need to type their email
- `themeLight.accentBackground: "#3b82f6"` / `themeDark.accentBackground: "#3b82f6"` — brand the submit button to match the app's primary color
- `onSubmitSuccess(data, eventID)` — fires after Sentry has successfully captured the feedback. This is where we POST to our worker.

### 2. Frontend — Auth → Sentry user binding

**File:** `packages/web/src/lib/auth-context.tsx`

When the auth context transitions to "signed in", call `Sentry.setUser({ id, email })`. On sign-out, call `Sentry.setUser(null)`. This:
- Auto-attributes Sentry events (errors AND feedback) to the right user
- Lets the feedback widget hide the email field (we already know it)
- Gives the GitHub issue body a real user identity instead of "anonymous"

### 3. Frontend — `onSubmitSuccess` callback

The widget is `autoInject: true` and mounts everywhere Sentry initializes — including pre-auth pages (so anonymous users CAN reach Sentry). However, the bridge to GitHub is gated on auth.

The callback receives `(data: FeedbackFormData, eventID: string)`. Behavior:
1. If no authenticated session, return early (Sentry still captured; we just don't create a GitHub issue from anonymous feedback to avoid an open-endpoint abuse surface).
2. Otherwise, fire `fetch("/v1/feedback", { method: "POST", credentials: "include", body: JSON.stringify({ ...data, eventID, url: window.location.href, sentryUrl: composeSentryUrl(eventID) }) })`.

`composeSentryUrl()` builds the Sentry feedback URL per Sentry docs: `https://${orgSlug}.sentry.io/issues/feedback/?projectSlug=${projectSlug}&eventId=${eventId}`. Org slug + project slug come from `VITE_SENTRY_ORG_SLUG` and `VITE_SENTRY_PROJECT_SLUG` env vars (new) so they're not hardcoded.

Failure handling: the POST is fire-and-forget — we don't block the widget's success toast on it, but we DO log a Sentry breadcrumb on failure so we know if the bridge is broken.

### 4. Backend — `POST /v1/feedback` worker route

**File:** `packages/api/src/routes/feedback.ts` (new)

Hono route. Auth-required (uses the existing session middleware). Validates body against a Zod schema:

```ts
const FeedbackBody = z.object({
  message: z.string().min(1).max(10_000),
  name: z.string().optional(),
  email: z.string().email().optional(),
  url: z.string().url(),
  eventID: z.string(),
  sentryUrl: z.string().url(),
})
```

On success, it uses Octokit (init'd with the worker's `GITHUB_FEEDBACK_TOKEN` secret) to call `issues.create`:
- **Repository:** `dan-ville/skwotty` (hardcoded — single-repo product)
- **Title:** `[Feedback] <first 60 chars of message, trimmed>`
- **Body:** templated markdown — see below
- **Labels:** `["user-feedback"]`

**Issue body template:**

```markdown
**Submitted by:** {name or email or "anonymous"} · {sessionUserId}
**Page:** {url}
**Sentry feedback (with screenshot + session replay):** {sentryUrl}

---

{message}
```

Return JSON `{ ok: true, issueUrl: "..." }` to the frontend (the frontend ignores the body; it's for debugging via network tab).

### 5. GitHub repo configuration

One-off steps:
- Create label `user-feedback` (color `#FBCA04`, description "Submitted via the in-app feedback widget")
- On Project #2 (Skwotty), enable the built-in workflow: Settings → Workflows → **Auto-add to project** → filter `is:issue label:user-feedback`. This means every issue our worker creates lands on the board without us calling the projects API.

### 6. Sentry configuration

No automation needed (no paid alert). Optionally:
- Verify env vars used by the URL composer: org slug + project slug
- Confirm the `skwotty-web` project's User Feedback page (`sentry.io/orgredirect/organizations/<org>/feedback/`) is the canonical inbox for the visual context (screenshot + replay)

### 7. Secrets

**New wrangler secret:** `GITHUB_FEEDBACK_TOKEN`
- Separate from the gh-CLI token already on the dev machine. The worker needs its own credential.
- Fine-grained GitHub PAT scoped to `dan-ville/skwotty` only
- Permissions: `Issues: Read & Write` (minimum)
- Set via: `cd packages/api && npx wrangler secret put GITHUB_FEEDBACK_TOKEN`

**New env vars** (`packages/web`):
- `VITE_SENTRY_ORG_SLUG` — the org slug used in feedback URLs
- `VITE_SENTRY_PROJECT_SLUG` — `skwotty-web`

Add to `packages/web/.env.example`. Set in Vercel for the production deploy.

## Acceptance criteria

1. **Widget visible**: on every route (including pre-auth pages), a floating "Report a Bug" button is in the bottom-right of the viewport.
2. **Form behavior**: clicking the button opens a form with a description textarea and an "Add a screenshot" button. Name + email are NOT shown (auto-attributed from auth).
3. **Sentry capture**: on submit, the feedback event arrives in Sentry's User Feedback inbox with the user's email/name, page URL, screenshot, and ~60s of session replay attached.
4. **GitHub issue**: within ~3 seconds of submit, a new issue exists in `dan-ville/skwotty` labeled `user-feedback`, titled `[Feedback] <truncated message>`, with the body template above, linking back to the Sentry feedback URL.
5. **Project board**: the new issue appears on Project #2 automatically (no manual add).
6. **Resilience**: if the worker call fails, the Sentry capture still succeeded; the user still sees "Thank you for your report!" The failure is logged as a Sentry breadcrumb.
7. **Auth gating**: anonymous feedback reaches Sentry but does NOT create a GitHub issue (the frontend skips the POST when not signed in). Hitting `POST /v1/feedback` directly without a session returns 401.

## Out of scope

- Crash-Report Modal (the auto-popup on error). Could add later via `Sentry.showReportDialog()` if the team wants it.
- "Bring your own button" — we're going with Sentry's default floating button for v1.
- Auto-assigning the issue to a team member.
- De-duplication (e.g., "same feedback within 5 min from same user → comment on existing issue"). Spam handled by Sentry's AI spam filter; identical-feedback dedup is a future polish.
- Email/Slack notification on new feedback. The default GitHub notification for new issues you watch is enough for v1.

## Open questions

None remaining. All decisions made above are defaults; flagging here if any need second-guessing during implementation:
- The screenshot lives in Sentry, not in the GitHub issue. If we ever want the image inline in GitHub, we'd need to pull it from Sentry's API and upload it to a CDN. Not worth it for v1.

## Implementation steps (high level — actual plan in writing-plans next)

1. Add `feedbackIntegration` to `sentry.ts`
2. Wire `Sentry.setUser` in `auth-context.tsx`
3. Add `composeSentryUrl` helper + the `onSubmitSuccess` POST
4. New env vars + .env.example update
5. New `POST /v1/feedback` worker route with Octokit + Zod validation
6. New `GITHUB_FEEDBACK_TOKEN` wrangler secret (manual step)
7. Create `user-feedback` GitHub label
8. Enable Project #2 auto-add workflow
9. Smoke test end-to-end on a Vercel preview before promoting to master
