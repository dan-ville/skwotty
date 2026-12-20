// The Set by set layout (Skwotty, views/SetBySet.jsx): which exercises it draws itself, and the
// numbers it shows beside the set you are doing. It draws every kind of set: weight × reps, timed
// holds, distance, cardio, per-side sets, drop sets and bursts, and supersets one exercise at a
// time. Only a circuit, which has its own player, is handed to the Focus layout.

import type { Entry, SetRow } from '../types/model.ts'
import { isSideSet, isWarmupRow } from './workout-model.js'

export interface FitOptions {
  /** The unit is a circuit (lib/circuit.js circuitOf): its clock and player belong to Focus. */
  circuit?: boolean
}

/** Whether Set by set draws this unit itself (true) or hands it to Focus (false). */
export function fitsSetBySet(entries: Entry[], unit: number[], opts: FitOptions = {}): boolean {
  if (opts.circuit || !unit.length) return false
  return unit.every(idx => {
    const entry = entries[idx]
    return !!entry && entry.sets.length > 0
  })
}

export type Mode = 'reps' | 'time' | 'distance' | 'cardio'

/** A number, or 0 for anything that isn't one. */
export const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/** A timed set's seconds: the plan it still carries if a hold was cut short, else its own. */
export const holdSec = (row: SetRow, fallback = 45): number =>
  (!row.done && num(row.planSec)) || num(row.sec) || fallback

/** A timed per-side row (a hold done one side at a time, one row per side): 'L', 'R' or null. */
export const sideLetter = (row: SetRow): 'L' | 'R' | null =>
  row.side === 'L' || row.side === 'R' ? row.side : null

/**
 * One set in a few characters, for the set chips, the Up next line and Last time:
 * "180 × 5", "× 12", "45s", "20 × 45s", "40 m", "20 min". A per-side set reads as its left side.
 */
export function summaryOf(mode: Mode, row: SetRow, fmt: (v: number) => string): string {
  const r = isSideSet(row) ? ((row.sides as Record<string, SetRow>).L ?? row) : row
  const w = num(r.w)
  const load = (rest: string) => (w > 0 ? `${fmt(w)} × ${rest}` : rest)
  if (mode === 'time') return load(`${fmt(holdSec(r, 0))}s`)
  if (mode === 'distance') return load(`${fmt(num(r.m))} m`)
  if (mode === 'cardio') return `${fmt(num(r.min))} min`
  return w > 0 ? `${fmt(w)} × ${fmt(num(r.r))}` : `× ${fmt(num(r.r))}`
}

/**
 * The order of a superset's sets: round by round, each exercise in turn, as Focus and the list do.
 * Each item is the exercise's index in the workout and the set's index in that exercise.
 */
export function supersetOrder(entries: Entry[], unit: number[]): { entryIdx: number; setIdx: number }[] {
  const rounds = Math.max(0, ...unit.map(idx => entries[idx]?.sets.length ?? 0))
  const out: { entryIdx: number; setIdx: number }[] = []
  for (let setIdx = 0; setIdx < rounds; setIdx++)
    for (const entryIdx of unit) if (entries[entryIdx]?.sets[setIdx]) out.push({ entryIdx, setIdx })
  return out
}

/** The first set not done after this one in a superset's order, wrapping round to the start. */
export function nextInSuperset(entries: Entry[], unit: number[], entryIdx: number, setIdx: number): { entryIdx: number; setIdx: number } | null {
  const order = supersetOrder(entries, unit)
  const at = order.findIndex(item => item.entryIdx === entryIdx && item.setIdx === setIdx)
  const after = order.slice(at + 1).concat(order.slice(0, Math.max(0, at)))
  return after.find(item => !entries[item.entryIdx]?.sets[item.setIdx]?.done) ?? null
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


/**
 * Last time's matching set: the same work set by position (warm-ups skipped on both sides), or
 * last time's final work set when today has more. A warm-up today compares with last time's
 * warm-up at the same position, if there was one.
 */
export function lastTimeFor(last: { sets?: SetRow[] } | null | undefined, today: SetRow[], index: number,
  fmt: (n: number) => string, mode: Mode = 'reps'): LastTime | null {
  const sets = (last?.sets || []).filter(row => row.done !== false)
  const row = today[index]
  if (!sets.length || !row) return null
  const warm = isWarmupRow(row)
  const pool = sets.filter(s => isWarmupRow(s) === warm)
  if (!pool.length) return null
  const position = today.slice(0, index).filter(s => isWarmupRow(s) === warm).length
  const match = pool[Math.min(position, pool.length - 1)]
  if (!match) return null
  const w = mode === 'cardio' ? 0 : num(match.w)
  const text = summaryOf(mode, match, fmt)
  const now = num(row.w)
  const delta = w > 0 && now > 0 && now !== w ? Math.round((now - w) * 100) / 100 : null
  return { text, delta }
}

/** A signed weight change for the "Last time" line: "+5", "−2.5" (a real minus sign). */
export const signed = (delta: number, fmt: (n: number) => string): string =>
  (delta > 0 ? '+' : '−') + fmt(Math.abs(delta))
