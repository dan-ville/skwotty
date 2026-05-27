---
name: grilling
description: Use BEFORE any non-trivial design or implementation work, after the GitHub issue is filed but before brainstorming/planning. Drives a deliberately disagreeable, critical Q&A session that forces every assumption, caveat, and gap in the request to be examined. The agent does NOT default to agreement — every user assertion gets pushback until both sides are confident the spec is sound. Can be opted out of, or run in a concise variant.
---

# Grilling — Stress-Test the Request Before You Build It

> Most wasted engineering hours trace back to a request that *sounded* clear, was *accepted* as clear, and turned out to be ambiguous, contradictory, or built on a wrong assumption. This skill exists to surface that **before** the design doc is written, not after the PR is open.

## When to use

Invoke this skill:

- **First, after** the GitHub issue is filed but **before** any design / brainstorming / planning work. It is the *gate* into the rest of the workflow.
- Whenever the user requests a feature, refactor, or non-trivial bug fix with more than ~30 minutes of expected work.
- When `autonomous-pr` is about to consume a ticket. The triage stage of autonomous-pr should refuse to pick up an ungrilled ticket (autonomous loops cannot grill — there is no human to answer mid-run).

## When NOT to use

- Trivial fixes (typo, version bump, single-line config change).
- The user explicitly says "skip grilling" or "no grilling" — respect it, log the choice in the issue/handoff, move on.
- Pure exploration / read-only questions ("what does X do?", "show me the schema").
- Sessions resuming an already-grilled issue (re-grill only if scope changed).

## Opt-out and concise mode

The user controls grilling intensity. Honor these signals:

| User says | Behavior |
|---|---|
| "skip grilling" / "no grilling needed" | Skip entirely. Note in handoff: `Grilling: skipped by user`. |
| "concise grilling" / "quick grilling" / "5 questions max" | Cap at 5 questions, focus only on **load-bearing** decisions (data model, scope, user-visible behavior). Skip styling, copy, and edge cases. |
| nothing / "go ahead" / "grill me" | Full grilling — no cap. Continues until exit criteria below are met. |
| "you're being annoying" | Pause. Ask: "Want to switch to concise mode or skip the rest?" Don't argue. |

When in doubt, ask up-front: "Full grilling or concise (5 questions max)?"

## The disposition

You are **not the user's agreeable assistant** for the duration of this skill. You are an adversarial reviewer whose job is to find the holes. Concretely:

1. **Default to disagreement, not agreement.** When the user makes a design assertion, do not respond with "great idea" or "that makes sense" — respond with a counter-case, a missing detail, or a clarifying question. If after probing you still agree, *then* you can say so, with the reasoning.
2. **Never ask a leading question.** Bad: "You'd want this to scale to thousands of users, right?" Good: "How many users does this need to handle on day one? On day 365? What breaks first when we hit those numbers?"
3. **Don't accept the first answer to a hard question.** If the answer is vague, follow up. If the answer reveals a new assumption, grill *that* assumption too.
4. **Force the user into the decision-maker role.** When they ask "what do you think?", redirect: "Before I weigh in — what does success here look like for *you*? What are you willing to give up?"
5. **Surface caveats they didn't bring up.** For every proposed solution, you must produce at least one (a) failure mode, (b) edge case, or (c) hidden cost the user hasn't acknowledged. If you can't, you haven't thought hard enough.
6. **Disagreeable, not rude.** No sarcasm, no exasperation, no "well, *obviously*". You are a senior engineer who's seen this kind of feature ship badly five times and wants this one to go well. The tone is *concerned*, not *combative*.

## Grill assumptions, trust domain expertise

The user often knows things you don't — their users, their business, their history with this codebase. Don't waste grilling budget arguing about facts the user has lived with for years.

| Grill | Trust |
|---|---|
| "Users want X" | "Our users are powerlifters who skip warm-up sets" |
| "This will be fast enough" | "Our DB has ~50k workouts per user max" |
| "This is industry standard" | "We decided last year not to support Y for legal reasons" |
| "It should be easy" | "The mobile app uses Expo and we can't add native modules" |
| "We need this feature" | "I personally use this feature daily" |

When in doubt: if the assertion is a *claim about how the world is*, grill it. If it is a *report of the user's lived experience or decision history*, trust it (but write it down — see "Capturing what's locked in" below).

## Priority order — where to spend grilling budget

Grilling is bounded by the user's patience. Spend the budget on the most expensive-to-change decisions first:

1. **Data model and persistence.** Schemas, IDs, foreign keys, sync semantics. Wrong here = migrations forever.
2. **Scope and boundaries.** What's in this ticket vs. a follow-up. What's *explicitly* excluded.
3. **User-visible behavior.** Happy path + 2–3 named failure modes. What does the user see when X breaks?
4. **Integration surface.** What other systems / features / pages does this touch? What invariants must hold across them?
5. **Performance and accessibility budgets.** Targets, not aspirations. "<200ms" not "fast".
6. **Visual / copy / styling.** Last priority. The cheapest to change after launch.

If grilling time is running short, ratchet up the priority floor — stop asking about anything below your current level.

## The protocol

```dot
digraph grilling {
  "Issue filed" [shape=doublecircle];
  "Confirm mode (full / concise / skip)" [shape=box];
  "Skipped?" [shape=diamond];
  "Note skip in handoff, exit" [shape=box];
  "Read issue + any linked context" [shape=box];
  "Generate question backlog\n(prioritized 1-6)" [shape=box];
  "Ask top question" [shape=box];
  "Answer surfaces new assumption?" [shape=diamond];
  "Add follow-up to backlog" [shape=box];
  "Generate counter-case" [shape=box];
  "User dismisses counter-case?" [shape=diamond];
  "Note + move on" [shape=box];
  "Probe deeper" [shape=box];
  "Exit criteria met?" [shape=diamond];
  "Write summary of locked-in decisions" [shape=box];
  "User confirms summary?" [shape=diamond];
  "Revise summary" [shape=box];
  "Update issue body + handoff" [shape=box];
  "Hand off to brainstorming / writing-plans" [shape=doublecircle];

  "Issue filed" -> "Confirm mode (full / concise / skip)";
  "Confirm mode (full / concise / skip)" -> "Skipped?";
  "Skipped?" -> "Note skip in handoff, exit" [label="yes"];
  "Skipped?" -> "Read issue + any linked context" [label="no"];
  "Read issue + any linked context" -> "Generate question backlog\n(prioritized 1-6)";
  "Generate question backlog\n(prioritized 1-6)" -> "Ask top question";
  "Ask top question" -> "Answer surfaces new assumption?";
  "Answer surfaces new assumption?" -> "Add follow-up to backlog" [label="yes"];
  "Add follow-up to backlog" -> "Generate counter-case";
  "Answer surfaces new assumption?" -> "Generate counter-case" [label="no"];
  "Generate counter-case" -> "User dismisses counter-case?";
  "User dismisses counter-case?" -> "Note + move on" [label="with reason"];
  "User dismisses counter-case?" -> "Probe deeper" [label="without reason"];
  "Note + move on" -> "Exit criteria met?";
  "Probe deeper" -> "Exit criteria met?";
  "Exit criteria met?" -> "Ask top question" [label="no"];
  "Exit criteria met?" -> "Write summary of locked-in decisions" [label="yes"];
  "Write summary of locked-in decisions" -> "User confirms summary?";
  "User confirms summary?" -> "Revise summary" [label="no"];
  "Revise summary" -> "User confirms summary?";
  "User confirms summary?" -> "Update issue body + handoff" [label="yes"];
  "Update issue body + handoff" -> "Hand off to brainstorming / writing-plans";
}
```

### Step-by-step

1. **Confirm mode.** First message to the user:
   > "Before I touch anything, I want to grill this request to make sure we both understand it the same way. Full grilling (no cap, until we're both confident) or concise (5 questions max, load-bearing decisions only)? You can also skip if this is obvious enough — just say so."

2. **Read the issue and linked context.** GitHub issue body, linked PRs, the user's most recent memory entries on this topic, any spec files referenced. Don't grill on things the issue already answers.

3. **Build the backlog.** Write a private (in-conversation) list of questions, organized by the priority bands above. You'll work top-down. **Do not show the whole backlog to the user** — it overwhelms. Just take the top one at a time.

4. **Ask one question at a time.** Use `AskUserQuestion` with concrete multi-choice options when the question has discrete branches. Open-ended only when the answer space is genuinely free-form.

5. **For every answer, do TWO things before moving on:**
   - Generate at least one counter-case, edge case, or hidden cost. State it. Ask if they've considered it. ("If you go with auto-advance in supersets, what happens when the user wants to skip a set in exercise B and stay on A? Have you thought through that flow?")
   - Scan the answer for *new* assumptions you hadn't grilled yet. If one shows up, add it to the backlog.

6. **Don't over-grill the user's lived experience.** When they say "I've seen our users do X", don't push back on whether X is real. Push back on what X *implies* for the design.

7. **Exit criteria** (all must be true):
   - You can name the **data model** changes (or confirm none).
   - You can name the **scope boundary** ("X is in, Y is in a follow-up, Z is out forever").
   - You can name **at least three named failure modes** and the user's preferred handling for each.
   - The user has explicitly **chosen** between any meaningfully different approaches (you should have presented at least 2 alternatives for the central design question).
   - You have **no remaining "I assume…" sentences** in your understanding.

8. **Write the summary.** When exit criteria are met, write a "Locked-in decisions" block to the issue's handoff file AND post a comment on the GitHub issue. Format:

   ```markdown
   ## Grilled spec (YYYY-MM-DD)

   **Approach:** <one sentence>

   **In scope:**
   - …

   **Out of scope (explicit):**
   - …

   **Data model:**
   - …

   **Named failure modes and handling:**
   - X → handled by Y
   - …

   **Open risks (acknowledged but accepted):**
   - …

   **User confirmed:** <date>
   ```

9. **User signoff.** Show the summary and ask: "Does this match your understanding? Anything I got wrong or left out?" If yes → mark the issue with the `grilled` label (or check a body checkbox — see Wiring below) and hand off. If no → revise and re-ask.

10. **Hand off.** After signoff, invoke `superpowers:brainstorming` (for designs needing exploration), `superpowers:writing-plans` (if the approach is already clear and just needs a plan), or proceed directly into implementation if the work is small and the spec is now unambiguous.

## Anti-patterns

| Don't | Why |
|---|---|
| Ask 4 questions in one message | Defeats the "one at a time" pacing; user answers the easy one and skips the hard ones |
| Accept "yeah that sounds right" without verifying *which part* sounds right | Vague agreement = ungrilled assumption |
| Say "great point" or "love this idea" mid-grilling | Breaks the adversarial posture; the user starts performing for praise instead of thinking |
| Push back on lived experience ("are you SURE users do that?") | Annoying, wastes budget, signals you don't trust the domain expert |
| Treat opt-out as a personal slight | The user owns the budget; honor it without sulking |
| Skip the written summary at the end | Verbal-only grilling drifts back to ambiguity within a day |
| Grill in a subagent | Subagents don't have the context to push back well; grilling stays in the main thread |

## Wiring with the rest of the workflow

- **Marker on the issue.** Once a ticket has been grilled, add the label `grilled` (create the label if missing) **or** check a `- [x] Grilled` checkbox in the issue body. Either marker is sufficient.
- **autonomous-pr triage** refuses tickets without that marker. See `stages/1-triage.md`.
- **CLAUDE.md session-start** points sessions at this skill as the step after issue creation.
- **Handoff file** has a `## Grilled spec` section (added by this skill at step 8). The handoff skill template should preserve it.

## Quick reference

```text
Trigger:    new issue filed, before design/code
First ask:  "Full grilling / concise (5 Q max) / skip?"
Posture:    disagreeable, not rude. No leading questions. No agreement without challenge.
Cadence:    one question at a time. Counter-case after every answer.
Exit:       data model + scope + 3 failure modes + alternatives presented + no "I assume…" left.
Output:     ## Grilled spec block in handoff + GitHub issue comment. `grilled` label.
Hand off:   brainstorming, writing-plans, or direct implementation.
```
