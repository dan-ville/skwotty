// A routine's own warm-up (Skwotty): the moves done before the first lift, written for that day
// (hip CARs and a deep squat hold before squats, pass-throughs before a press). It is not the
// warm-up SETS of an exercise (lib/warmup-ramp.js builds those from the work weight): these are
// other movements, so they are never entries of the workout. Nothing here is logged as a set,
// counted as volume, read as a PR or fed to progression.
//
//   routine.prep   [{ name, reps? | sec?, side?, note? }]   what the routine editor writes
//   A.prep         { i, done: { [index]: true }, closed }   where the session is in it
//
// A move is reps (`reps`) or a hold (`sec`), never both; `side` means "per side" (per leg, per
// arm). The session reads the moves from its routines when it draws them, so an edit to the
// routine shows in a workout already running.

export type PrepMove = { name: string, reps?: number, sec?: number, side?: boolean, note?: string }
export type PrepState = { i?: number, done?: Record<string, boolean>, closed?: boolean }
type RoutineLike = { id?: string, prep?: unknown }
type SessionLike = { routineIds?: string[] | string, prep?: PrepState, backfill?: unknown, entries?: { sets?: { done?: boolean }[] }[] }

export const PREP_MAX = 10
export const PREP_NAME_MAX = 60
export const PREP_NOTE_MAX = 140

const whole = (v: unknown, lo: number, hi: number): number => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : 0
}

/** One move as stored, or null when it has no name. A hold wins over reps when both are given. */
export function cleanPrepMove(m: unknown): PrepMove | null {
  if (!m || typeof m !== 'object') return null
  const o = m as Record<string, unknown>
  const name = String(o.name ?? '').trim().slice(0, PREP_NAME_MAX)
  if (!name) return null
  const out: PrepMove = { name }
  const sec = whole(o.sec, 0, 600)
  if (sec > 0) out.sec = sec
  else out.reps = whole(o.reps, 0, 100) || 10
  if (o.side === true) out.side = true
  const note = String(o.note ?? '').trim().slice(0, PREP_NOTE_MAX)
  if (note) out.note = note
  return out
}

/** A routine's warm-up, cleaned: at most PREP_MAX moves, nameless ones dropped. */
export function prepOf(routine: RoutineLike | null | undefined): PrepMove[] {
  const list = Array.isArray(routine?.prep) ? routine.prep : []
  return list.map(cleanPrepMove).filter((m): m is PrepMove => m !== null).slice(0, PREP_MAX)
}

/** The session's warm-up: its routines' moves in order. None when logging a past workout. */
export function sessionPrep(routines: RoutineLike[] | null | undefined, A: SessionLike | null | undefined): PrepMove[] {
  if (!A || A.backfill) return []
  const ids = ([] as string[]).concat(A.routineIds ?? [])
  return ids.flatMap(id => prepOf((routines || []).find(r => r?.id === id)))
}

/** Whether the warm-up still comes first: it has moves, it was not finished or skipped, and no set
 *  of the workout is done yet (a set ticked means the lifting has started). */
export function prepOpen(A: SessionLike | null | undefined, moves: PrepMove[]): boolean {
  if (!A || !moves.length || A.prep?.closed) return false
  return !(A.entries || []).some(e => (e?.sets || []).some(s => s?.done))
}

/** The move on screen: the saved place, kept inside the list. */
export function prepIndex(A: SessionLike | null | undefined, moves: PrepMove[]): number {
  const i = Math.round(Number(A?.prep?.i) || 0)
  return Math.max(0, Math.min(moves.length - 1, i))
}

/** The state after the move at `i` is done: it is ticked and the next open move comes up; with
 *  every move done the warm-up closes. */
export function prepAfterDone(state: PrepState | undefined, i: number, count: number): PrepState {
  const done: Record<string, boolean> = { ...(state?.done || {}), [i]: true }
  for (let k = 1; k <= count; k++) {
    const j = (i + k) % count
    if (!done[j]) return { ...state, done, i: j }
  }
  return { ...state, done, i, closed: true }
}

/** A hold's clock: 0:30, 1:05. */
export const prepClock = (sec: number): string => Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')
