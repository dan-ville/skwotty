import { describe, it, expect } from 'vitest'
import { cleanPrepMove, prepOf, sessionPrep, prepOpen, prepIndex, prepAfterDone, prepClock, PREP_MAX } from './prep.ts'

describe('cleanPrepMove', () => {
  it('keeps a reps move with its side and note', () => {
    expect(cleanPrepMove({ name: ' Hip CARs ', reps: 5, side: true, note: ' slow ' })).toEqual({ name: 'Hip CARs', reps: 5, side: true, note: 'slow' })
  })
  it('makes a hold from sec, which wins over reps', () => {
    expect(cleanPrepMove({ name: 'Deep squat hold', sec: 30, reps: 5 })).toEqual({ name: 'Deep squat hold', sec: 30 })
  })
  it('gives a move without an amount 10 reps', () => {
    expect(cleanPrepMove({ name: 'Good mornings' })).toEqual({ name: 'Good mornings', reps: 10 })
  })
  it('drops a move without a name, and clamps the numbers', () => {
    expect(cleanPrepMove({ name: '  ', reps: 5 })).toBeNull()
    expect(cleanPrepMove(null)).toBeNull()
    expect(cleanPrepMove({ name: 'x', reps: 500 }).reps).toBe(100)
    expect(cleanPrepMove({ name: 'x', sec: 9999 }).sec).toBe(600)
  })
})

describe('prepOf and sessionPrep', () => {
  const squat = { id: 'sq', prep: [{ name: 'Bird dog', reps: 5, side: true }, { name: '' }, { name: 'Deep squat hold', sec: 30 }] }
  const press = { id: 'pr', prep: [{ name: 'Pass-throughs', reps: 10 }] }
  it('cleans a routine’s list and caps it', () => {
    expect(prepOf(squat).map(m => m.name)).toEqual(['Bird dog', 'Deep squat hold'])
    expect(prepOf({ prep: Array.from({ length: 20 }, (_, i) => ({ name: 'm' + i })) })).toHaveLength(PREP_MAX)
    expect(prepOf({})).toEqual([])
  })
  it('joins the moves of a combined session in its routines’ order', () => {
    expect(sessionPrep([squat, press], { routineIds: ['pr', 'sq'] }).map(m => m.name)).toEqual(['Pass-throughs', 'Bird dog', 'Deep squat hold'])
  })
  it('has none when logging a past workout or for a freestyle session', () => {
    expect(sessionPrep([squat], { routineIds: ['sq'], backfill: {} })).toEqual([])
    expect(sessionPrep([squat], { routineIds: [] })).toEqual([])
  })
})

describe('the warm-up in a session', () => {
  const moves = [{ name: 'a', reps: 5 }, { name: 'b', sec: 30 }, { name: 'c', reps: 5 }]
  const fresh = { entries: [{ sets: [{ done: false }] }] }
  it('comes first until it closes or a set is done', () => {
    expect(prepOpen(fresh, moves)).toBe(true)
    expect(prepOpen({ ...fresh, prep: { closed: true } }, moves)).toBe(false)
    expect(prepOpen({ entries: [{ sets: [{ done: true }] }] }, moves)).toBe(false)
    expect(prepOpen(fresh, [])).toBe(false)
  })
  it('keeps the saved place inside the list', () => {
    expect(prepIndex({ prep: { i: 7 } }, moves)).toBe(2)
    expect(prepIndex({}, moves)).toBe(0)
  })
  it('moves on to the next open move, wrapping to one skipped, and closes when all are done', () => {
    expect(prepAfterDone({}, 0, 3)).toEqual({ done: { 0: true }, i: 1 })
    expect(prepAfterDone({ done: { 0: true } }, 2, 3)).toEqual({ done: { 0: true, 2: true }, i: 1 })
    expect(prepAfterDone({ done: { 0: true, 1: true } }, 2, 3)).toEqual({ done: { 0: true, 1: true, 2: true }, i: 2, closed: true })
  })
  it('shows a hold as a clock', () => {
    expect(prepClock(30)).toBe('0:30')
    expect(prepClock(65)).toBe('1:05')
  })
})
