// The Set by set layout (Skwotty, views/SetBySet.tsx): which exercises it draws itself, and the
// numbers it shows beside the set you are doing. It draws straight sets of weight × reps; anything
// else (a superset, cardio, a timed hold, per-side sets, drop sets and bursts, bands) has no design
// yet, so the screen falls back to the Focus layout for that exercise.

import type { Entry, SetRow } from '../types/model.ts'
import { modeOf } from './history.js'
import { clustersOf, dropsOf, isSideSet, isWarmupRow } from './workout-model.js'

export interface FitOptions {
  /** Editing a saved workout or logging a past one: no rest, nothing live, so Focus does it. */
  editing?: boolean
  backfill?: boolean
  /** The exercise loads bands per set (lib/bands.js usesBands), which this layout can't pick. */
  bands?: boolean
}

type Target = { intensifier?: { type?: string } | null } & Record<string, unknown>

const targetOf = (entry: Entry): Target => (entry.target && typeof entry.target === 'object' ? entry.target as Target : {})

const plainRow = (row: SetRow): boolean =>
  !isSideSet(row) && !dropsOf(row).length && !clustersOf(row).length &&
  !(Array.isArray(row.drops) && row.drops.length) && !(Array.isArray(row.clusters) && row.clusters.length)

/** Whether Set by set draws this unit itself (true) or hands it to Focus (false). */
export function fitsSetBySet(entries: Entry[], unit: number[], opts: FitOptions = {}): boolean {
  if (opts.editing || opts.backfill || opts.bands) return false
  if (unit.length !== 1) return false
  const entry = entries[unit[0] ?? -1]
  if (!entry || !entry.sets.length) return false
  const target = targetOf(entry)
  if (modeOf({ ...target, id: entry.id }) !== 'reps') return false
  if (target.intensifier?.type) return false
  return entry.sets.every(plainRow)
}

/** The set to show when nothing was tapped: the first one not done, or the last one. */
export function firstOpenSet(entry: Entry): number {
  const index = entry.sets.findIndex(row => !row.done)
  return index < 0 ? Math.max(0, entry.sets.length - 1) : index
}

export const clampSet = (entry: Entry, index: number): number =>
  Math.min(Math.max(index, 0), Math.max(0, entry.sets.length - 1))

export interface LastTime {
  /** "180 × 5", or "× 12" for a set logged without weight. */
  text: string
  /** Today's weight against last time's, "+5" or "−2.5", when both have one and they differ. */
  delta: number | null
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/**
 * Last time's matching set: the same work set by position (warm-ups skipped on both sides), or
 * last time's final work set when today has more. A warm-up today compares with last time's
 * warm-up at the same position, if there was one.
 */
export function lastTimeFor(last: { sets?: SetRow[] } | null | undefined, today: SetRow[], index: number,
  fmt: (n: number) => string): LastTime | null {
  const sets = (last?.sets || []).filter(row => row.done !== false)
  const row = today[index]
  if (!sets.length || !row) return null
  const warm = isWarmupRow(row)
  const pool = sets.filter(s => isWarmupRow(s) === warm)
  if (!pool.length) return null
  const position = today.slice(0, index).filter(s => isWarmupRow(s) === warm).length
  const match = pool[Math.min(position, pool.length - 1)]
  if (!match) return null
  const w = num(match.w)
  const r = num(match.r)
  const text = w > 0 ? `${fmt(w)} × ${fmt(r)}` : `× ${fmt(r)}`
  const now = num(row.w)
  const delta = w > 0 && now > 0 && now !== w ? Math.round((now - w) * 100) / 100 : null
  return { text, delta }
}

/** A signed weight change for the "Last time" line: "+5", "−2.5" (a real minus sign). */
export const signed = (delta: number, fmt: (n: number) => string): string =>
  (delta > 0 ? '+' : '−') + fmt(Math.abs(delta))
