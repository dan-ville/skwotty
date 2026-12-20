# Skwotty, a fork of openGym

Skwotty is a modified version of [openGym](https://github.com/DuarteSantos8/openGym) by
Duarte Santos, forked on 8 December 2026 from openGym v1.4.6 (commit `97f0c9192`).
Like openGym, it is free software under the GNU Affero General Public License v3.0
([LICENSE](LICENSE)).

Skwotty's first change is the screen you use during a workout: see
[docs/design/workout-screen.md](docs/design/workout-screen.md).

## What differs from openGym

- `docs/design/`: Skwotty's design docs and prototypes.
- `deploy/`: the script and instructions for running Skwotty on a DigitalOcean droplet.
- `docker-compose.override.yml`: builds the web app, the api and the mcp from this repository
  instead of pulling openGym's prebuilt images.
- `.github/dependabot.yml`: removed (dependency updates come in with openGym releases). openGym's
  other workflows except Tests are disabled in the repository's Actions settings.
- `frontend/.env.production`: sets `VITE_UPDATE_REPO` to this repository, so the Settings
  "Source code" link, bug reports and update checks point at Skwotty.
- `frontend/src/views/Settings.jsx`: the "Source code" link reads `VITE_UPDATE_REPO`.
- `mcp/src/day-tools.js` (+ `mcp/test/day-tools.test.js`): the `plan_days` tool, moving sessions
  between dates the way tapping a day on Home does. Registered in `mcp/src/server.js`;
  `writePlan` in `mcp/src/routine-tools.js` is exported for it.
- The **Set by set** workout layout (`'setbyset'`): one set at a time, last time beside today's
  target, rest on the same screen. New files: `frontend/src/views/SetBySet.jsx` and `.css`,
  `frontend/src/lib/set-by-set.ts` (+ test). It draws every kind of set (weight × reps, timed
  holds with their own Start, distance, cardio, per-side sets one side at a time, drop sets and
  bursts, bands, supersets one exercise at a time) under the header every layout shares. Only a
  circuit falls back to Focus. openGym files touched: `frontend/src/views/Workout.jsx` (the
  layout choice, and Set by set in place of the swipe cards), `frontend/src/views/Settings.jsx`
  (the layout option), `Workout.test.jsx` (layout lists, Set by set tests) and two strings in
  each `frontend/src/locales/*.js`.
- **Focus swipe preview** (an openGym bug, still in 1.4.7): in the Focus layout, the exercise a
  swipe slides in was drawn as a Cards layout card and turned into a Focus card only as it
  landed. `Workout.jsx` now draws the preview with `FocusView` in that layout (+ a test in
  `Workout.test.jsx`). Worth offering upstream.

Everything else is openGym's, unchanged. Keep changes to openGym's own files small, and put
new work in new files, so that openGym's releases keep merging cleanly.

## Taking a new openGym release

openGym's history is part of this repository, so a release is an ordinary merge:

```bash
git remote add upstream https://github.com/DuarteSantos8/openGym   # once
git fetch upstream
git merge upstream/main
```

## Running it on the owner's tailnet

The owner's droplet runs Skwotty from `/opt/opengym` (a checkout of this repository's `main`),
reachable only on the tailnet at `https://opengym.<tailnet>.ts.net`. A Tailscale sidecar there
lives in `docker-compose.tailnet.yml`, which is not in this repository; `.env` lists it in
`COMPOSE_FILE` next to `docker-compose.yml` and `docker-compose.override.yml`. To update:

```bash
cd /opt/opengym && tar czf /opt/opengym-backups/opengym-$(date +%F-%H%M).tar.gz data/
git pull && docker compose build && docker compose up -d
```

`deploy/setup-opengym-droplet.sh` is for a public server behind Caddy; don't run it on the
tailnet droplet.

## Exercise media

The exercise stills and animations in `catalogue/media/` are not under the AGPL. They are
licensed to openGym by Gym visual, and [NOTICE.md](NOTICE.md) sets the terms: a
**non-commercial** fork may keep the unmodified 180 px media together with that notice. A
commercial Skwotty would need its own licence from [gymvisual.com](https://gymvisual.com/)
or would have to remove the media.

## The phone apps

Skwotty changes the web app, which you can also install from the browser to your home
screen. openGym's iPhone and Android apps carry their own copy of the interface, so they
show openGym's screens even when connected to a Skwotty server.
