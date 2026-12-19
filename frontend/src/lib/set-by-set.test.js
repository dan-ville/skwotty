import { describe, expect, it } from 'vitest'
import { clampSet, firstOpenSet, fitsSetBySet, lastTimeFor, signed } from './set-by-set.ts'

const fmt = n => String(n)
const bench = (sets, target = {}) => ({ id: 'barbell-bench-press', target, sets })
const rows = n => Array.from({ length: n }, () => ({ w: 185, r: 5 }))

describe('fitsSetBySet', () => {
  it('draws straight weight × reps sets itself', () => {
    expect(fitsSetBySet([bench(rows(4))], [0])).toBe(true)
  })

  it('draws warm-ups in front of the work sets too', () => {
    expect(fitsSetBySet([bench([{ w: 95, r: 5, phase: 'warmup' }, ...rows(3)])], [0])).toBe(true)
  })

  it('hands a superset to Focus', () => {
    expect(fitsSetBySet([bench(rows(3)), bench(rows(3))], [0, 1])).toBe(false)
  })

  it('hands timed holds, cardio and distance to Focus', () => {
    for (const mode of ['time', 'cardio', 'distance']) expect(fitsSetBySet([bench(rows(2), { mode })], [0])).toBe(false)
  })

  it('hands per-side sets, drop sets and bursts to Focus', () => {
    const side = { sides: { L: { w: 20, r: 8 }, R: { w: 20, r: 8 } } }
    expect(fitsSetBySet([bench([side])], [0])).toBe(false)
    expect(fitsSetBySet([bench([{ w: 100, r: 8, drops: [{ w: 80, r: 6 }] }])], [0])).toBe(false)
    expect(fitsSetBySet([bench([{ w: 100, r: 8, clusters: [{ r: 3, restSec: 15 }] }])], [0])).toBe(false)
    expect(fitsSetBySet([bench(rows(2), { intensifier: { type: 'dropset', pct: 20 } })], [0])).toBe(false)
  })

  it('hands editing, a past workout, bands and an empty exercise to Focus', () => {
    expect(fitsSetBySet([bench(rows(2))], [0], { editing: true })).toBe(false)
    expect(fitsSetBySet([bench(rows(2))], [0], { backfill: true })).toBe(false)
    expect(fitsSetBySet([bench(rows(2))], [0], { bands: true })).toBe(false)
    expect(fitsSetBySet([bench([])], [0])).toBe(false)
    expect(fitsSetBySet([], [0])).toBe(false)
  })
})

describe('firstOpenSet and clampSet', () => {
  it('starts on the first set not done, or the last set once all are done', () => {
    expect(firstOpenSet(bench([{ done: true }, { done: false }, {}]))).toBe(1)
    expect(firstOpenSet(bench([{ done: true }, { done: true }]))).toBe(1)
  })

  it('keeps a pointer inside the sets', () => {
    expect(clampSet(bench(rows(3)), 7)).toBe(2)
    expect(clampSet(bench(rows(3)), -1)).toBe(0)
  })
})

describe('lastTimeFor', () => {
  const last = { sets: [{ w: 95, r: 5, phase: 'warmup' }, { w: 180, r: 5 }, { w: 180, r: 5 }, { w: 175, r: 6 }] }

  it('compares a work set with last time’s work set at the same place, warm-ups skipped', () => {
    const today = [{ w: 95, r: 5, phase: 'warmup' }, { w: 185, r: 5 }, { w: 185, r: 5 }, { w: 185, r: 5 }]
    expect(lastTimeFor(last, today, 1, fmt)).toEqual({ text: '180 × 5', delta: 5 })
    expect(lastTimeFor(last, today, 3, fmt)).toEqual({ text: '175 × 6', delta: 10 })
  })

  it('uses last time’s final work set when today has more sets', () => {
    expect(lastTimeFor(last, rows(5), 4, fmt)).toEqual({ text: '175 × 6', delta: 10 })
  })

  it('compares a warm-up with a warm-up, and says nothing when last time had none', () => {
    const today = [{ w: 95, r: 5, phase: 'warmup' }, { w: 135, r: 3, phase: 'warmup' }]
    expect(lastTimeFor(last, today, 0, fmt)).toEqual({ text: '95 × 5', delta: null })
    expect(lastTimeFor({ sets: [{ w: 180, r: 5 }] }, today, 0, fmt)).toBe(null)
  })

  it('shows reps alone for a set without weight, and no change when the weight is the same', () => {
    expect(lastTimeFor({ sets: [{ w: 0, r: 12 }] }, [{ w: 0, r: 10 }], 0, fmt)).toEqual({ text: '× 12', delta: null })
    expect(lastTimeFor({ sets: [{ w: 180, r: 5 }] }, [{ w: 180, r: 5 }], 0, fmt)).toEqual({ text: '180 × 5', delta: null })
  })

  it('is empty without a last time', () => {
    expect(lastTimeFor(null, rows(1), 0, fmt)).toBe(null)
    expect(lastTimeFor({ sets: [] }, rows(1), 0, fmt)).toBe(null)
  })
})

describe('signed', () => {
  it('signs a change with plus or a real minus', () => {
    expect(signed(5, fmt)).toBe('+5')
    expect(signed(-2.5, fmt)).toBe('−2.5')
  })
})
