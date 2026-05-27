# Supersets UX rebuild — design

**Date:** 2026-05-23
**Issues:** #14 (Ticket A, rewritten), #52 (Ticket B)
**Author:** Daniel Villegas + Claude (grilled per `.claude/skills/grilling/SKILL.md`)
**Status:** spec ready for user review

---

## 1. Problem

The current superset feature is broken at two layers:

1. **Data layer.** `toggleSuperset` in `packages/web/src/components/workout/workout-builder/index.tsx:404-413` reads a single counter `nextSupersetGroup` and bumps it after every press. Toggling on Exercise A → group 1; toggling on Exercise B → group 2. The two exercises never share a group, so no superset is ever actually created.
2. **UX layer.** Even if the data layer worked, the link-icon toggle gives no affordance for "which exercises will be joined together." There's no selection mode, no grouping confirmation, no visual story for "these are a unit."

Live workouts with supersets currently provide no behavioral support — exercises do not alternate, the rest timer has no group awareness, and there's no way to edit a superset mid-workout.

## 2. Scope

Two tickets, one design.

### Ticket A — Authoring + data fix (batch modes only)

- Replace the buggy counter logic with a pure group-id assignment function.
- Add Selection Mode authoring: tap link icon (or letter badge) → select other cards → commit/cancel.
- Add adjacency rules: members of a group are kept visually adjacent; drag-out leaves the group; drag-between-members joins the group.
- Add Skip action on individual sets (used in both modes but most relevant in Ticket B's rotation).
- Add the bracket overlay visual that joins members.
- **Modes covered:** `template`, `planned`, `log`. (`live` keeps current read-only display.)

### Ticket B — Live runtime

- Smart scrolling / auto-advance: after a set is completed in a group member, focus the next pending set across the group in adjacency order.
- Group-aware rest timer label.
- Edit-superset mid-workout (selection mode available in live).
- **Mode covered:** `live`.

### Out of scope (explicit)

- Per-round rest semantics (rest "between A→B" vs. per-exercise). Punted; if it becomes a complaint, follow-up.
- Accessibility audit beyond color+letter (current code already uses both — colorblind users can still distinguish groups via letter).
- Global "auto-advance off" setting. Auto-advance is always on inside an active group. Filing as a potential follow-up if requested.

## 3. Locked-in decisions (grilled summary)

| Decision | Choice | Why |
|---|---|---|
| Approach | Selection Mode (Hevy-adjacent) | Clearest mental model, mobile-friendly, single CTA |
| Group size | Unlimited; always called "superset" | Single copy + UX path for pair, tri-set, circuit |
| Adjacency | Required, auto-arrange on commit | Strongest visual story; matches Hevy |
| Modes for Ticket A | `template`, `planned`, `log` | Live runtime is Ticket B |
| Modes for Ticket B | `live` | Smart scrolling + edit-during-live |
| Auto-advance | Always on inside a group | User picked option without toggle |
| Rest within group | Per-exercise (existing model) | No schema change; matches Hevy |
| Skip action | Schema field (`sets.skipped: boolean`) | Derived UI fails for bodyweight (`weight === null` is normal). One nullable column is cheap. |
| Auto-join in selection mode | Yes — picker adds while in mode → group | Replaces the picker-time "Add as superset" toggle |
| Mobile vs. desktop UI | Sticky bottom bar (mobile) / header bar (desktop) | Native pattern per breakpoint |
| Tap target for edit | Full left colored border, not just the badge | Generous mobile target |
| Ticket structure | A (#14 rewritten) + B (new) — same spec | Lower regression risk vs. single PR |

## 4. Data model fix (Ticket A)

`WorkoutExercise.supersetGroup: number | null` already exists in DTOs (`packages/core/src/dto/workout.dto.ts:23,67,77`), the API schema, and the sync layer. No schema work for the group itself.

### One new column: `sets.skipped`

Add `skipped: boolean` (default `false`, NOT NULL) to the `sets` table. Drizzle migration in `packages/api/drizzle/`:

```sql
ALTER TABLE sets ADD COLUMN skipped BOOLEAN NOT NULL DEFAULT FALSE;
```

Mirror in:

- `packages/api/src/db/schema.ts` — add the column
- `packages/core/src/dto/workout.dto.ts` — add `skipped: z.boolean().optional().default(false)` to set schemas
- `packages/web/src/lib/sync/conflict-resolution.ts` — extend `TABLE_COLUMNS.sets` whitelist
- `packages/mobile/` — corresponding SQLite schema column

Reason for schema-over-derived: derived-from-UI ("completed without values = skip") breaks for bodyweight exercises where `weight === null` is the normal state. One nullable boolean is cheap and unambiguous.

### Replace the counter

Delete `nextSupersetGroup` state from `WorkoutBuilder` (`packages/web/src/components/workout/workout-builder/index.tsx`). Replace `toggleSuperset` with a pure assignment function:

```ts
function assignGroupId(exercises: WorkoutBuilderFormData["exercises"]): number {
  const used = new Set(
    exercises
      .map((e) => e.supersetGroup)
      .filter((g): g is number => g != null),
  )
  let id = 1
  while (used.has(id)) id++
  return id
}
```

This is the smallest unused positive integer in the current workout. It survives ungrouping (re-using freed ids) and is deterministic.

### Group operations (pure functions on the form values)

These live in `packages/web/src/components/workout/workout-builder/superset-ops.ts` (new file):

- `commitGroup(exercises, seedUid, memberUids[]): exercises'` — assigns a new group id; auto-arranges members adjacent to seed in `memberUids` order; returns new list.
- `editGroup(exercises, groupId, newMemberUids[]): exercises'` — diffs existing members against new selection: removes departing members from group; auto-arranges; if newMembers.length < 2, ungroups entirely.
- `ungroupExercise(exercises, uid): exercises'` — clears `supersetGroup` on that exercise. If remaining group size < 2, clears the lone member too.
- `joinGroupByPosition(exercises, draggedUid, dropIndex): exercises'` — called after drag; if drop position is between two members of the same group, sets dragged's `supersetGroup` to that group's id; otherwise no-op.
- `splitOnDragOut(exercises, draggedUid): exercises'` — called after drag; if dragged was in a group but its new position is no longer between group members, clear its `supersetGroup`; auto-ungroup the lone-remaining member if size <2.

All operations return new arrays — never mutate. Unit-testable in isolation; no React, no RHF.

## 5. Authoring UX — Selection Mode (Ticket A)

### Entry points

- Tap `Link2` icon on a non-grouped card → enters **create mode** with that card as seed (auto-selected, cannot be deselected without exiting).
- Tap the colored left border / letter badge on a grouped card → enters **edit mode** with the group's current members preselected.
- Tap `Link2` icon on an already-grouped card → same as tapping the badge (enters edit mode for *that* group, not a new one).

### While in mode

- Header banner: `Building superset · N selected` + `X` close icon.
- Cards become tap-to-select. Other interactions on cards are suppressed: drag handle disabled, settings/duplicate/trash buttons hidden, NotesTextarea read-only.
- Cards belonging to a *different* group are dimmed and disabled. Tap → toast `Already in superset B · ungroup first`.
- "+ Add Exercise" button **remains active**. Picking exercises from the picker while in mode → those exercises are inserted (at workout end) AND auto-selected as group members.
- Action bar:
  - **Mobile (`<md`):** sticky bottom: `[Cancel] [Group as superset]`.
  - **Desktop (`md+`):** anchored to the workout-builder header: `[Cancel] [Group as superset]`.
  - CTA enabled when total selected ≥ 2.
  - In edit mode, the CTA reads `[Save changes]` instead. If selection drops to ≤1 (deselected too many), CTA becomes `[Ungroup]`.

### On commit (create)

- Compute new group id via `assignGroupId`.
- Move all non-seed selected cards to be immediately after the seed, in **selection order** (the order the user tapped them during the session).
- Assign `supersetGroup = newId` to all members.
- Animate the rearrangement with a 200ms cross-fade so the user can see what moved.
- Toast: `Grouped N exercises into superset C`.

### On commit (edit)

- Compute the diff between current and new members.
- Departed members lose `supersetGroup`. Joining members get `supersetGroup`.
- Auto-arrange: all members of the group are kept contiguous, ordered by their existing index where stable, with new members appended after the last existing.
- If size < 2, ungroup entirely.

### On cancel / X

- Discard selection. Reset form to pre-mode state. No toast.

### Auto-arrange specifics

The seed card stays in its current position. Non-seed members are spliced into the array immediately after the seed's index, in selection order. Cards previously between them shift down. This is implemented in `commitGroup` (§4) — the UI does not move cards itself; it re-renders from the new array.

## 6. Visual system (Ticket A)

Existing primitives kept:

- Left border: 4px, colored from `supersetColors[(groupId - 1) % supersetColors.length]` (`packages/web/src/components/workout/constants.ts`).
- Letter badge: `String.fromCharCode(64 + groupId)` → `A`/`B`/`C`. For groupIds 27+, fall back to `AA`/`AB`/… (`(id-1) / 26` and `(id-1) % 26` decomposition).

New primitives:

- **Group bracket overlay.** An absolutely-positioned 4px-wide div drawn behind the left borders of all members of a contiguous group, with rounded top/bottom corners only on the first/last member. Visually merges the individual left borders into a single bracket spanning the group.
- **Selection-mode card affordance.** Top-right corner: an empty circle (◯) when unselected, a filled checkmark (✓) when selected. Subtle bg tint on selected cards. Implemented as an overlay element on `BatchExerciseCard` gated by a new `selectionMode` prop.
- **Mode banner.** A thin sticky banner at the top of the workout builder content area while in mode. Contains the count, mode label, and a close `X`.

## 7. Adjacency rules and edge cases (Ticket A)

Cross-cutting rules enforced via `splitOnDragOut` + `joinGroupByPosition` (§4) on every drag-end:

| Action | Result |
|---|---|
| Drag a member to a position not between members of its group | Leaves the group. If group size < 2 after, lone member ungroups. |
| Drag a non-member between two members of group A | Joins group A. Toast: `Added to superset B`. |
| Drag a member of group A between members of group B | Leaves A, joins B. If A's remaining size < 2, A's lone member ungroups. |
| Trash a member (delete) | Same as drag-out: leaves group; group auto-ungroups if size <2. |
| Duplicate a member | Duplicate inherits `supersetGroup` only if dropped adjacent to other members. By default (append after source), duplicate is non-grouped — explicit drag is required to join. |
| Insert via "+ Add Exercise" picker outside selection mode | New exercise appended to end; never auto-joins anything. |
| Insert via picker while in selection mode | New exercise appended AND auto-selected as group member. |

### Named failure modes

- **F1 (solo after edit):** User enters edit mode on group B, deselects until 1 remains, taps Save → since size <2, group is dissolved entirely. CTA copy at this point says `[Ungroup]` to telegraph the outcome.
- **F2 (solo after drag/delete):** Drag-out or trash leaves a group with 1 member. That lone member silently loses its `supersetGroup` (auto-cleanup in `splitOnDragOut` / `ungroupExercise`).
- **F3 (link-icon on already-grouped card):** Routed to edit mode for that group. No new group created.
- **F4 (leave builder while in mode):** Mode discarded silently; selection state is component-local and unmounted with the page. No warning toast — the cost of accidental dismissal is low (re-entry is trivial).
- **F5 (double-tap commit):** CTA disabled for 200ms after click via local `isCommitting` state. Standard project pattern.

## 8. Live runtime UX (Ticket B)

### Smart scrolling / auto-advance

When a set in exercise A inside group G is completed (or skipped):

1. Read G's members in adjacency order: `[A, B, C, …]`.
2. Walk forward from A's position in G to find the next member with a pending set (`completed === false`); wrap around to A if needed.
3. Start the rest timer using the *just-completed exercise's* `restSeconds`.
4. Scroll the next member's next pending set into view; apply an "active" highlight (2px ring + subtle bg) on that set row.
5. If no pending sets remain across all G members, emit toast `Superset C complete` and let focus fall to the next workout item (next non-grouped exercise, or first pending set of another group).

### Rest timer label

The existing rest-timer component gets an extra label when firing inside a group:

- Standard: `Rest: 1m 30s`
- During superset: `Rest: 1m 30s · Next: Bent-over Row (set 2)`

The "Next" label is derived from the smart-scrolling rotation, not from any new state.

### Edit-superset mid-workout

In live mode, the `Link2` icon becomes available on `LiveExerciseCard` (capability flag `showSupersetToggle` extends to live). Tapping it (or the colored border / badge) → enters Selection Mode with the same UX as batch (Section 5), with these live-specific rules:

- The workout duration timer keeps running.
- The active rest timer keeps running.
- Smart-scrolling pauses (no auto-advance fires while in mode).
- Set completion controls disabled while in mode.
- Adding a *not-started* exercise to a group: straightforward.
- Adding a *partially-completed* exercise to a group: already-completed sets stay completed; only its pending sets join the rotation.
- Ungrouping mid-workout: clean. Rotation recomputes on exit.

### Set skip action (cross-cutting, ships in A but consumed by B)

A "Skip" affordance is added to each `SetRow`'s row actions cluster (next to Duplicate / Remove) — gated by capability flag `showSkipAction`, which is on for `log`, `live`, and `completed` modes (i.e., runtime/retrospective only, not for template/planned authoring where the right action is "remove the set"):

- Tap Skip → set is updated with `{ skipped: true, completed: true }`. Existing `weight`/`reps` values (if any) are preserved (for the case where the user partially entered values then realized they didn't actually do the set).
- Row gets a "skipped" visual: struck-through values, neutral grey, a small "skipped" badge.
- Smart-scrolling rotation treats `completed === true` as out-of-rotation (regardless of `skipped`).
- Undo Skip: tap the row's status indicator → `{ skipped: false, completed: false }`, values preserved. Set is back in rotation.
- Schema: backed by the new `sets.skipped` boolean column (§4).

### Capability-flag updates

| Flag | Old | New |
|---|---|---|
| `showSupersetToggle` | `isBatch` | `isBatch \|\| isLive` |
| `liveAutoAdvance` (new) | n/a | `isLive` |
| `showNextExerciseInRest` (new) | n/a | `isLive && hasActiveGroup` |
| `showSkipAction` (new) | n/a | `isLog \|\| isLive \|\| isCompletedEdit` (skip is runtime/retrospective, not authoring) |

### Named failure modes

- **L1 (group complete):** Last pending set of last member completes → toast, focus moves to next workout item.
- **L2 (mid-workout add):** New exercise added via picker while NOT in selection mode → appended at workout end, no auto-join even if there's an active group. While in selection mode, auto-join applies (same rule as authoring).
- **L3 (remove focused exercise from group):** Selection-mode edit removes the currently focused exercise → on exit, focus recomputed from current pending sets.
- **L4 (rest alarm during selection mode):** Audio/notification fires as normal. Selection mode does not gate the alarm — wall-clock events are decoupled from UI mode.
- **L5 (phone backgrounded mid-mode):** App resumes from background while in selection mode → mode state preserved if React tree is alive; lost if Vite/PWA reloaded the bundle. Acceptable — selection is cheap to re-enter.

## 9. Open risks

- **Per-exercise rest doesn't match real superset training.** Lifters usually rest between rounds, not between A→B. Acknowledged; following-up only if users complain.
- **Auto-arrange shifts cards under the user's finger** on mobile. Mitigation: 200ms cross-fade. Fallback: adjacent-required-no-auto-arrange (Option B from grilling) if disorienting.
- **Bracket overlay z-index** could clash with drag handle visuals or `isDragging` opacity treatment. Will need a render test.
- **Live workout state machine regressions** — Ticket B touches a code path with three open bugs (#18 save loop, #20 unit display, #21 Start button does nothing). Verify those don't worsen in B's PR. Test path: a planned workout that includes a superset, complete in live mode, verify save+redirect work.
- **`sets.skipped` is a small migration** but still requires coordinated rollout across web SQLite, mobile SQLite, and the Neon Postgres schema. Drizzle migration must run on the API first; web/mobile schemas updated in the same release. Sync layer's `TABLE_COLUMNS.sets` whitelist must include the new column or sync will silently drop it.

## 10. Testing strategy

### Unit tests

- `assignGroupId` — covers empty, contiguous, with-gaps, max id, ungroup-then-recompute.
- `commitGroup` — auto-arrange order, seed-stays-put, multi-member arrangement.
- `editGroup` — diff cases (add only, remove only, both), size<2 collapse.
- `splitOnDragOut` — within-group reorder (no-op), out-of-group drag, between-different-groups, last-two becomes-one.
- `joinGroupByPosition` — non-member dropped between members, non-member dropped at boundary, member of A dropped between members of B.

### E2E tests (Playwright)

- **Ticket A — authoring:** Open template builder → add 3 exercises → tap Link2 on first → tap second + third → commit → assert all three have `supersetGroup` set, are adjacent, colored border + bracket overlay visible.
- **Ticket A — edit:** Open the above → tap badge on second exercise → deselect third → save → assert third lost group, first+second still grouped.
- **Ticket A — drag-out:** Drag second exercise to position 5 → assert second lost group; if first becomes lone, first also lost group.
- **Ticket A — picker-while-in-mode:** Enter selection mode → tap "+ Add Exercise" → pick "Lat pulldown" → commit picker → assert Lat pulldown is selected and appended; commit group → assert it's in the group.
- **Ticket B — auto-advance:** Start live workout with a 2-exercise superset, complete A's set 1 → assert B's set 1 row gets the active-set ring + scrolled into view, rest timer fires with `Next: <B's name>` label.
- **Ticket B — alternation:** Complete A1, B1, A2, B2, A3, B3 (assume 3 sets each) → assert order is enforced; on B3 completion, toast `Superset complete`.
- **Ticket B — skip rotation:** A1 complete, A2 skip, B1 complete → assert next focus is A3 (skip ignored, no return to A2).
- **Ticket B — edit-during-live:** Complete A1, tap badge → enter mode → deselect B → save → continue workout → assert no further alternation, only A's pending sets remain.

## 11. Implementation order

### Ticket A (one PR)

1. Drizzle migration adding `sets.skipped` + update web/mobile schemas + DTO + sync `TABLE_COLUMNS`.
2. Add `superset-ops.ts` with the five pure functions + unit tests.
3. Refactor `WorkoutBuilder` to use `assignGroupId` instead of `nextSupersetGroup` counter.
4. Add `selectionMode` state to `WorkoutBuilder` and `BatchExerciseCard` consumes it as a prop.
5. Wire the mode banner + sticky/header action bar.
6. Wire link-icon and badge tap handlers to enter mode.
7. Wire "+ Add Exercise" picker auto-join while in mode.
8. Add drag-end handlers calling `splitOnDragOut` / `joinGroupByPosition`.
9. Add bracket overlay component (`packages/web/src/components/workout/workout-builder/superset-bracket.tsx`).
10. Add Skip action to `SetRow` (gated by `showSkipAction`).
11. E2E tests.

### Ticket B (separate PR, after A merges)

1. Extend `getExerciseCardCapabilities` to enable `showSupersetToggle` in live and add three new flags.
2. Add `useSupersetRotation(exercise, group, members)` hook that, given the just-completed exercise and the group, returns the next focus target.
3. Wire `LiveExerciseCard` to call `useSupersetRotation` on set-completion transition; emit scroll + active-set ring on the target row.
4. Extend rest-timer component to display the `Next:` label when an active group is in play.
5. Wire selection mode in live (reuses Ticket A's selection-mode code with the `live` capability adjustments).
6. E2E tests.

---

## 12. User signoff

After spec is approved:

1. Rewrite issue #14 body to reflect Ticket A scope; add `grilled` label.
2. File Ticket B issue, linked to #14, with the Ticket B scope; add `grilled` label.
3. Update the handoff for #14 with locked-in decisions.
4. Invoke `superpowers:writing-plans` for Ticket A's implementation plan.

## 13. Grilled spec block (for handoff + issue comment)

```markdown
## Grilled spec (2026-05-23)

**Approach:** Selection Mode authoring (Hevy-adjacent, auto-arrange) + smart-scrolling live runtime + visual bracket overlay.

**In scope:**
- Ticket A: data-model bug fix, Selection Mode authoring in batch modes, adjacency rules, bracket overlay, Skip action.
- Ticket B: live smart scrolling + auto-advance, rest-timer Next-label, edit-superset mid-workout.

**Out of scope (explicit):**
- Per-round rest semantics
- Global auto-advance off setting
- A11y audit beyond color+letter (already in place)

**Data model:**
- `supersetGroup: number | null` already exists end-to-end — no change.
- One new column: `sets.skipped: boolean NOT NULL DEFAULT false`. Drizzle migration + DTO + web/mobile SQLite + sync whitelist.
- New file `superset-ops.ts` with five pure functions: `assignGroupId`, `commitGroup`, `editGroup`, `ungroupExercise`, `joinGroupByPosition`, `splitOnDragOut`.

**Named failure modes and handling:**
- F1 (solo after edit) → ungroup
- F2 (solo after drag/delete) → ungroup remaining
- F3 (link-icon on grouped card) → edit mode for that group
- F4 (leave builder while in mode) → silent discard
- F5 (double-tap commit) → 200ms debounce
- L1 (group complete) → toast + focus to next item
- L2 (mid-workout add) → no auto-join outside selection mode
- L3 (remove focused from group) → recompute on exit
- L4 (rest alarm during mode) → fires normally
- L5 (phone backgrounded) → mode state preserved or cheap to re-enter

**Open risks (acknowledged but accepted):**
- Per-exercise rest doesn't match real-world superset programming
- Auto-arrange shifts cards under the user's finger on mobile
- Bracket overlay z-index needs render testing
- Live runtime touches code paths with open bugs #18 / #20 / #21
- `sets.skipped` migration must roll out coordinated across API + web + mobile + sync whitelist

**User confirmed:** _pending_
```
