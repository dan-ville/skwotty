---
name: handoff
description: Use when starting, ending, or context-switching an agentic coding session in Skwotty - reads or writes the per-issue handoff file in %TEMP%\skwotty-handoffs\issue-<N>.md so the next session (Claude or human) can resume without re-deriving context
---

# Handoff (per GitHub issue)

## Overview

Every session in Skwotty is anchored to **one** GitHub issue. The handoff file is the durable scratchpad for that issue across sessions. It lives outside the repo (in TEMP) so it never pollutes commits.

Path: `$env:TEMP\skwotty-handoffs\issue-<N>.md`
On this machine that resolves to: `C:\Users\DandyBear\AppData\Local\Temp\skwotty-handoffs\issue-<N>.md`

One file per GitHub issue. Same file is read at session start and updated at session end.

## When to use

| Trigger | Action |
|---|---|
| Session start, issue known | **Read** handoff (if exists) → use as context |
| Session start, no handoff yet | **Create** handoff after gathering issue context |
| Significant inflection point mid-session (decision locked in, blocker hit) | **Update** the relevant section |
| Session end | **Update** "Done" / "Not done" / "How to pick up" before stopping |
| Switching to a different issue | **Update** current issue's handoff, then open the new one |
| Issue closes or PR merges | **Final update** marking status `shipped`, then file stays as archive |

Do NOT create a handoff for:
- Quick read-only questions ("what does X do?")
- Pure investigation that doesn't touch the codebase
- Skill / config / memory edits unrelated to a feature

If there's no GitHub issue, **create one first** (see CLAUDE.md). No issue = no handoff = no code change.

## Read-before-write

Before writing a handoff for issue N, always check whether one exists:

```powershell
$path = "$env:TEMP\skwotty-handoffs\issue-$N.md"
if (Test-Path $path) { Get-Content $path } else { "No prior handoff" }
```

If it exists, **append** to the Session log and **update** the other sections in place — never blow away history.

## File template

```markdown
# Handoff: <issue title>

**Issue:** #<N> — https://github.com/dan-ville/skwotty/issues/<N>
**Branch:** <branch-name>
**PR:** <PR URL once opened, else "not yet">
**Status:** in-progress | blocked | ready-for-review | shipped
**Last updated:** <YYYY-MM-DD>

## Goal

One paragraph from the issue body. Why this is being done.

## Decisions made

Bullet list of choices locked in (with reasoning). Don't include rejected alternatives — those go in the issue/PR.

## Done

- [x] Concrete completed items, in execution order

## Not done

- [ ] Concrete remaining items, each one resumable by another agent
- [ ] Include any blockers with `**Blocked by:** ...`

## Open questions

Things needing a human decision before progress resumes. Empty list if none.

## How to pick up

Exact shell commands to resume:

\`\`\`powershell
git fetch origin <branch>
git checkout <branch>
# any setup the next session needs
\`\`\`

## Important context

Pitfalls, weird gotchas, fragile assumptions. Things the next session won't infer from the diff.

## Session log

- **YYYY-MM-DD** — summary of what this session did, one or two sentences

```

## Workflow

### Session start

1. From the user's first message, identify the active issue (`#N`).
   - If not stated, ask: "Which issue are we working on?"
   - If the user is starting fresh work without an issue, **stop and tell them to file one** — link the workflow in CLAUDE.md.
2. Read the handoff if present (`Test-Path` then `Get-Content`).
3. Read the issue itself for current state: `& "C:\Program Files\GitHub CLI\gh.exe" issue view <N> --json title,body,state,labels,comments`
4. Reconcile: handoff is *your* memory; the issue is the *team's* memory. If they disagree, the issue wins for "what" and the handoff wins for "how/where we are".
5. Brief the user on resume state in 3–5 lines.

### During work

- Use TaskCreate for in-session task tracking (ephemeral).
- The handoff captures the *durable* state — update it when:
  - A non-obvious decision is locked in (write to **Decisions made**)
  - A blocker is hit (write to **Not done** with `**Blocked by:**`)
  - A piece of work is finished (move from **Not done** → **Done**)
- Don't update on every keystroke — batch.

### Session end

Always update before stopping. Required fields:

- `Status:` — current state
- `Last updated:` — today's date
- **Done** / **Not done** reflect current reality
- Append a one-line **Session log** entry

If status is `shipped`, leave the file (archive). Don't delete — future sessions may want to look back at how something was done.

### Switching issues mid-session

1. Update the current issue's handoff with current state.
2. Read the new issue's handoff (or create it).
3. Confirm the switch in chat so the user knows context changed.

## Filename and dir convention

- Dir: `$env:TEMP\skwotty-handoffs\` — create if missing (`New-Item -ItemType Directory -Force`)
- Filename: `issue-<N>.md` (lowercase, hyphenated). No slug — issue numbers are stable; titles change.
- One file per issue, regardless of how many sessions touch it.

## Anti-patterns

| Don't | Why |
|---|---|
| Put the handoff in the repo (e.g. `HANDOFF.md` at root) | Pollutes commits and the PR diff; that's what the issue body and PR description are for |
| Maintain multiple handoffs per issue | Defeats the purpose — handoff is the *single* resume point |
| Skip the "Session log" append | Loss of history; later sessions can't see why decisions were reverted |
| Treat the handoff as the source of truth for what got merged | The issue, PR description, and `git log` are authoritative. Handoff is the **in-flight** state |
| Create a handoff before a GitHub issue exists | Issue first, always. The handoff lives or dies with the issue |

## Quick reference

```powershell
# Read existing handoff for issue 42
Get-Content "$env:TEMP\skwotty-handoffs\issue-42.md"

# List all in-flight handoffs
Get-ChildItem "$env:TEMP\skwotty-handoffs\" -Filter "issue-*.md" |
  Select-Object Name, LastWriteTime

# Open today's handoff (defaults app)
Invoke-Item "$env:TEMP\skwotty-handoffs\issue-42.md"
```
