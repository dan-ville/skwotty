# Skwotty: the live workout screen

Skwotty is a fork of [openGym](https://github.com/DuarteSantos8/openGym) (AGPL-3.0) whose
first change is the screen you use while training. This document says what is wrong with
the screen openGym ships, what Skwotty's should do instead, and how to build it so the fork
can keep taking openGym's releases.

The designs are in [`prototypes/skwotty-v2.html`](prototypes/skwotty-v2.html), a
self-contained clickable prototype (open it in a browser; the yellow bar switches between
the Today and Session screens and between the four session variants).

## The problem

What you actually do between sets is short: see the target, change the weight or reps if
you need to, mark the set done, rest. openGym's workout screen (as of v1.4.6) puts every
feature at the same level as those four steps.

**On every set row**, with the default settings:

> set number · **−** weight **+** · **−** reps **+** · RIR/RPE · ✓

That is eight tap targets per set, plus a plate-loading line under it. Four sets is about
thirty controls in one card.

**Around the sets**, each exercise card can also show: an animation, a row of tags (muscle,
equipment, "Best: …", gym), up to six kinds of note line (the routine's note, a standing
note, a note pinned at this gym, a note pinned from last time, today's note, and a note
about where today's targets came from), a progression hint and a "next step" suggestion.

**The header** holds up to ten items (minimize, name, timer, set count, live heart rate,
gym switcher, a small body map, a ⋮ menu, Finish), then a progress bar with a running
volume total, then a row of numbered chips, one per exercise.

**The menus** behind ⋯ (exercise), the set number (set) and ⋮ (workout) hold about 20, 15
and 10 items.

Much of this can be switched off in openGym's settings (Settings → Modules, Settings →
During a workout → Workout controls, the Compact and Focus layouts), but the default is
everything on, and switching it off only hides parts of a layout that was designed with
all of them in it.

## Principles

1. **One set has controls: the one you are doing now.** Finished and upcoming sets are
   plain read-only lines. Tapping one makes it the current set.
2. **One primary button.** "Set done" is the biggest thing on screen and always in the same
   place, under the thumb.
3. **Last time is the only context shown by default.** The number you are trying to beat,
   next to the number you are about to lift ("Last time 180 × 5 · +5 lb").
4. **Rest belongs to the flow, not to a separate widget.** Marking a set done starts the
   rest; the rest shows what comes next and offers +time and Skip.
5. **Everything else is one tap away, not on screen.** Notes, swap, history, how-to, plate
   loading, effort, video, set types: in one menu per exercise.
6. **The header shows where you are, nothing more**: workout name, sets done out of total,
   elapsed time, and a way out.

## The prototypes

Each variant follows the principles above; they differ in how much of the workout is on
screen at once. The prototype opens on D.

### Today

The day's plan before you start: the week strip, the session name with its size and
expected length, each exercise's target next to what you did last time, and one Start
button.

<img src="img/today.png" width="260" alt="Today screen: week strip, Push A, plan against last time, Start workout">

### A: One set at a time

The whole screen is the current set: big weight and reps with +/−, last time, and Set done.
Rest appears as a bar above the button.

<img src="img/a-one-set.png" width="260" alt="Variant A: one set at a time"> <img src="img/a-one-set-resting.png" width="260" alt="Variant A while resting">

### B: Whole workout board

The current exercise is a card: the active set has controls, the other sets are lines
beside last time's numbers, and the rest of the workout is listed below. A bottom bar holds
a rest ring (tap to skip) and the done button.

<img src="img/b-board.png" width="260" alt="Variant B: whole workout board"> <img src="img/b-board-resting.png" width="260" alt="Variant B while resting">

### C: Work / rest screens

Work and rest are two different screens. Work lists today's sets against last time with
large steppers docked at the bottom and one button, "Done · rest 2:30". Rest is a full-screen
timer that names the next set.

<img src="img/c-work.png" width="260" alt="Variant C: work screen"> <img src="img/c-rest.png" width="260" alt="Variant C: rest screen">

### D: Focus + board

A's single-set focus, plus a strip of set chips for the current exercise and a list button
that opens the whole workout.

<img src="img/d-focus-board.png" width="260" alt="Variant D: focus plus board"> <img src="img/d-focus-board-resting.png" width="260" alt="Variant D while resting">

## Building it in the fork

openGym's workout screen already switches between layouts (`cards`, `list`, `compact`,
`focus`; see `workoutView` in `frontend/src/views/Workout.jsx`). Skwotty's screen should be
added as another layout rather than by rewriting that file:

- Put the new layout in its own files (for example `frontend/src/views/SkwottySession.jsx`
  and its CSS), and make it the default `workoutView`.
- Reuse openGym's state and actions for ticking sets, editing values, rest timers, adding
  and removing sets, and finishing; only what is rendered changes. `FocusView.jsx` is the
  closest existing layout to A and D and the best one to start from.
- Keep the edits to openGym's own files to the few lines that register the new layout and
  its setting. `Workout.jsx` is over 3,000 lines and changes in most openGym releases: the
  less of it the fork touches, the easier each upstream merge stays.
- Open everything that is not the current set from one per-exercise menu, reusing openGym's
  existing menu items.

This changes the web app and the installable web app (PWA) only. openGym's iPhone and
Android apps ship their own copy of the interface and would not show it.
