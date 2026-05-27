# Skwotty — Claude Code instructions

Local-first exercise tracker. pnpm monorepo: `packages/core`, `packages/web` (Next.js, Vercel), `packages/mobile` (Expo), `packages/api` (Cloudflare Worker + Hono + Drizzle + Neon), `packages/sync-server`.

Project history, conventions, and reference IDs live in the user-level memory at `C:\Users\DandyBear\.claude\projects\C--Users-DandyBear-Projects-skwotty\memory\MEMORY.md` — read it when context is thin.

---

## Session-start workflow (mandatory)

Every coding session begins the same way:

1. **Identify the GitHub issue you're working on.**
   ```powershell
   & "C:\Program Files\GitHub CLI\gh.exe" issue list --state open
   & "C:\Program Files\GitHub CLI\gh.exe" issue view <N>
   ```
2. **If no issue exists for the work, create one first** — before any code touches.
   ```powershell
   & "C:\Program Files\GitHub CLI\gh.exe" issue create --title "..." --body "..." --label "..."
   ```
   The issue body should describe: what, why, acceptance criteria. The issue is the durable source of truth; the handoff (below) is the in-flight scratchpad.
3. **Invoke the `grilling` skill** for any non-trivial work — stress-test the request before designing or coding. Ask up-front whether the user wants full grilling, concise (5 questions max), or to skip entirely. Trivial fixes (typos, version bumps, one-line config) can skip without asking. The `grilled` label (or a `- [x] Grilled` checkbox in the issue body) marks an issue as ready for downstream work, including the autonomous-pr loop. See `.claude/skills/grilling/SKILL.md`.
4. **Invoke the `handoff` skill** to read (or create) the issue's handoff file at `%TEMP%\skwotty-handoffs\issue-<N>.md`. See `.claude/skills/handoff/SKILL.md`.
5. **Brief the user** on the resume state in 3–5 lines before doing anything else.

If the user opens a session without specifying an issue, **ask which issue** before touching code. If they want to do exploratory work, file an issue for the exploration itself.

---

## During-session rules

- **All work threads to one issue.** Branch name should include the issue number (`fix/42-...`, `feat/42-...`). Commits reference it (`feat(api): foo (#42)`). PRs use "Closes #42" or "Refs #42".
- **TaskCreate** is for in-session step tracking (ephemeral). The handoff captures durable state.
- **Update the handoff** at significant inflection points: a decision is locked in, a blocker is hit, or you finish a piece of work.
- **Switching issues** mid-session: update the current handoff first, then open the new one.

---

## Session-end workflow (mandatory)

Before stopping or running out of context:

1. **Update the issue's handoff** (`%TEMP%\skwotty-handoffs\issue-<N>.md`):
   - Reconcile **Done** / **Not done**
   - Update `Status:` and `Last updated:`
   - Append a one-line entry to **Session log**
2. **Update the GitHub issue** if scope, blockers, or acceptance criteria changed (comment, label, or edit the body).
3. If a PR is open, **update the PR description** to reflect current state.

---

## Repo conventions

- **Main branch:** `master`. Never push directly — feature branch + PR.
- **No commits or pushes without explicit user approval** (see memory: `feedback_no_commit_without_approval`).
- **CHANGELOG.md** gets an entry on every version bump (see memory: `feedback_changelog`).
- **gh CLI** is installed but not on PATH — invoke via `& "C:\Program Files\GitHub CLI\gh.exe"` (PowerShell) or `"/c/Program Files/GitHub CLI/gh.exe"` (Bash).
- **API tests** in `packages/api/tests/` run against deployed by default (`https://skwotty-api.dvillegaspro.workers.dev`); set `API_BASE_URL=http://localhost:8787` to use local `wrangler dev`.
- **Production app:** `https://skwotty.vercel.app` (Vercel auto-deploys master). **Production API:** `https://skwotty-api.dvillegaspro.workers.dev` (deploy manually with `pnpm -C packages/api deploy`).

---

## When the user types `/handoff`

Invoke the `handoff` skill via the Skill tool. The skill encodes the read/write/append rules and the file template. Don't reimplement those inline.
