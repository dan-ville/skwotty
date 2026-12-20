import { describe, expect, it } from 'vitest'
import {
  clampSet, firstOpenSet, fitsSetBySet, holdSec, lastTimeFor, nextInSuperset, sideLetter, signed, summaryOf, supersetOrder,
} from './set-by-set.ts'

const fmt = n => String(n)
const bench = (sets, target = {}) => ({ id: 'barbell-bench-press', target, sets })
const rows = n => Array.from({ length: n }, () => ({ w: 185, r: 5 }))

describe('fitsSetBySet', () => {
  it('draws every kind of exercise itself: straight, timed, distance, cardio, per side, drops, supersets', () => {
    expect(fitsSetBySet([bench(rows(4))], [0])).toBe(true)
    for (const mode of ['time', 'cardio', 'distance']) expect(fitsSetBySet([bench(rows(2), { mode })], [0])).toBe(true)
    expect(fitsSetBySet([bench([{ sides: { L: { w: 20, r: 8 }, R: { w: 20, r: 8 } } }])], [0])).toBe(true)
    expect(fitsSetBySet([bench([{ w: 100, r: 8, drops: [{ w: 80, r: 6 }] }])], [0])).toBe(true)
    expect(fitsSetBySet([bench(rows(3)), bench(rows(3))], [0, 1])).toBe(true)
  })

  it('hands a circuit and an exercise with no sets to Focus', () => {
    expect(fitsSetBySet([bench(rows(3)), bench(rows(3))], [0, 1], { circuit: true })).toBe(false)
    expect(fitsSetBySet([bench([])], [0])).toBe(false)
    expect(fitsSetBySet([], [0])).toBe(false)
    expect(fitsSetBySet([bench(rows(1))], [])).toBe(false)
  })
})

describe('summaryOf', () => {
  it('reads each kind of set in a few characters', () => {
    expect(summaryOf('reps', { w: 180, r: 5 }, fmt)).toBe('180 × 5')
    expect(summaryOf('reps', { w: 0, r: 12 }, fmt)).toBe('× 12')
    expect(summaryOf('time', { sec: 45 }, fmt)).toBe('45s')
    expect(summaryOf('time', { w: 20, sec: 30 }, fmt)).toBe('20 × 30s')
    expect(summaryOf('distance', { w: 50, m: 40 }, fmt)).toBe('50 × 40 m')
    expect(summaryOf('cardio', { min: 20, speed: 9 }, fmt)).toBe('20 min')
  })

  it('reads a per-side set by its left side', () => {
    expect(summaryOf('reps', { sides: { L: { w: 20, r: 8 }, R: { w: 22, r: 7 } } }, fmt)).toBe('20 × 8')
  })

  it('shows a hold cut short at its plan, and a finished hold at what was held', () => {
    expect(summaryOf('time', { sec: 3, planSec: 30 }, fmt)).toBe('30s')
    expect(summaryOf('time', { sec: 28, planSec: 30, done: true }, fmt)).toBe('28s')
  })
})

describe('holdSec and sideLetter', () => {
  it('falls back to the plan the exercise gives when the row has no seconds', () => {
    expect(holdSec({}, 60)).toBe(60)
    expect(holdSec({ sec: 10 })).toBe(10)
  })

  it('names the side of a hold done one side at a time', () => {
    expect(sideLetter({ sec: 10, side: 'L' })).toBe('L')
    expect(sideLetter({ sec: 10 })).toBe(null)
  })
})

describe('supersetOrder and nextInSuperset', () => {
  const ss = [bench(rows(2)), bench(rows(3)), bench(rows(1))]

  it('goes round by round, each exercise in turn', () => {
    expect(supersetOrder(ss, [0, 1]).map(o => [o.entryIdx, o.setIdx])).toEqual([[0, 0], [1, 0], [0, 1], [1, 1], [1, 2]])
  })

  it('finds the next set not done, wrapping round, and nothing once all are done', () => {
    expect(nextInSuperset(ss, [0, 1], 0, 0)).toEqual({ entryIdx: 1, setIdx: 0 })
    const part = [bench([{ done: true }, {}]), bench([{ done: true }, { done: true }])]
    expect(nextInSuperset(part, [0, 1], 1, 1)).toEqual({ entryIdx: 0, setIdx: 1 })
    const all = [bench([{ done: true }]), bench([{ done: true }])]
    expect(nextInSuperset(all, [0, 1], 0, 0)).toBe(null)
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

  it('compares a hold, a carry and a cardio session in their own terms', () => {
    expect(lastTimeFor({ sets: [{ sec: 40 }] }, [{ sec: 45 }], 0, fmt, 'time')).toEqual({ text: '40s', delta: null })
    expect(lastTimeFor({ sets: [{ w: 50, m: 40 }] }, [{ w: 60, m: 40 }], 0, fmt, 'distance')).toEqual({ text: '50 × 40 m', delta: 10 })
    expect(lastTimeFor({ sets: [{ min: 20 }] }, [{ min: 25 }], 0, fmt, 'cardio')).toEqual({ text: '20 min', delta: null })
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
