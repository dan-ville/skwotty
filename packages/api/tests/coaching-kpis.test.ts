import { describe, it, expect } from "vitest"
import {
  computeWeeklyCompletion,
  computeAdherence,
  computePRsThisMonth,
  computeAvgRpe,
} from "../src/lib/coaching-kpis"

describe("computeWeeklyCompletion", () => {
  it("returns 0/0 when there are no planned workouts", () => {
    expect(computeWeeklyCompletion({ planned: 0, completed: 0 })).toEqual({
      completed: 0,
      planned: 0,
      ratio: 0,
    })
  })
  it("returns a clean ratio for partial completion", () => {
    expect(computeWeeklyCompletion({ planned: 4, completed: 2 })).toEqual({
      completed: 2,
      planned: 4,
      ratio: 0.5,
    })
  })
})

describe("computeAdherence", () => {
  it("returns 0 when planned is 0", () => {
    expect(
      computeAdherence({ currentPlanned: 0, currentCompleted: 0, priorPlanned: 0, priorCompleted: 0 }),
    ).toEqual({ current: 0, prior: 0, delta: 0 })
  })
  it("computes percent and delta", () => {
    const r = computeAdherence({
      currentPlanned: 20,
      currentCompleted: 17,
      priorPlanned: 20,
      priorCompleted: 16,
    })
    expect(r.current).toBeCloseTo(0.85, 5)
    expect(r.prior).toBeCloseTo(0.8, 5)
    expect(r.delta).toBeCloseTo(0.05, 5)
  })
})

describe("computePRsThisMonth", () => {
  it("counts PRs and returns top exercise names", () => {
    const result = computePRsThisMonth([
      { exerciseName: "Squat", achievedAt: new Date("2026-05-05") },
      { exerciseName: "Bench", achievedAt: new Date("2026-05-08") },
      { exerciseName: "Squat", achievedAt: new Date("2026-05-12") },
    ])
    expect(result.count).toBe(3)
    expect(result.exercises).toContain("Squat")
    expect(result.exercises).toContain("Bench")
  })
  it("returns at most 3 distinct exercises, most recent first", () => {
    const result = computePRsThisMonth([
      { exerciseName: "A", achievedAt: new Date("2026-05-01") },
      { exerciseName: "B", achievedAt: new Date("2026-05-02") },
      { exerciseName: "C", achievedAt: new Date("2026-05-03") },
      { exerciseName: "D", achievedAt: new Date("2026-05-04") },
    ])
    expect(result.exercises).toEqual(["D", "C", "B"])
  })
})

describe("computeAvgRpe", () => {
  it("returns null when there are no RPE values", () => {
    expect(computeAvgRpe({ currentRpes: [], priorRpes: [] })).toEqual({
      current: null,
      prior: null,
      delta: 0,
    })
  })
  it("averages and computes delta", () => {
    const r = computeAvgRpe({ currentRpes: [7, 8, 8, 7], priorRpes: [6, 7, 7] })
    expect(r.current).toBeCloseTo(7.5)
    expect(r.prior).toBeCloseTo(6.6666, 3)
    expect(r.delta).toBeCloseTo(0.8333, 3)
  })
})
