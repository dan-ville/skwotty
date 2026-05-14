import { describe, it, expect } from "vitest"
import {
  computeWeeklyCompletion,
  computeAdherence,
  computePRsThisMonth,
  computeAvgRpe,
  programWorkoutDate,
  programCurrentWeek,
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

describe("programWorkoutDate", () => {
  // dayOfWeek convention: 0 = Sun, 1 = Mon, ..., 6 = Sat (per createProgramWorkoutDto)

  it("anchors to the Sunday on or before startDate", () => {
    // 2026-05-13 is a Wednesday — anchor Sunday is 2026-05-10
    // A program workout with dayOfWeek=5 (Friday) in week 1 should be 2026-05-15, NOT
    // Wed + 5 days = 2026-05-18.
    const d = programWorkoutDate("2026-05-13", { weekNumber: 1, dayOfWeek: 5 })
    expect(d.toISOString().slice(0, 10)).toBe("2026-05-15")
  })

  it("dayOfWeek=0 (Sun) in week 1 returns the anchor Sunday, not startDate", () => {
    const d = programWorkoutDate("2026-05-13", { weekNumber: 1, dayOfWeek: 0 })
    expect(d.toISOString().slice(0, 10)).toBe("2026-05-10")
  })

  it("dayOfWeek=3 (Wed) in week 1 returns startDate when startDate is a Wednesday", () => {
    const d = programWorkoutDate("2026-05-13", { weekNumber: 1, dayOfWeek: 3 })
    expect(d.toISOString().slice(0, 10)).toBe("2026-05-13")
  })

  it("handles a startDate that is itself a Sunday", () => {
    const d = programWorkoutDate("2026-05-10", { weekNumber: 1, dayOfWeek: 0 })
    expect(d.toISOString().slice(0, 10)).toBe("2026-05-10")
    const d6 = programWorkoutDate("2026-05-10", { weekNumber: 1, dayOfWeek: 6 })
    expect(d6.toISOString().slice(0, 10)).toBe("2026-05-16")
  })

  it("week 2 is +7 days from week 1 for the same dayOfWeek", () => {
    const d1 = programWorkoutDate("2026-05-13", { weekNumber: 1, dayOfWeek: 3 })
    const d2 = programWorkoutDate("2026-05-13", { weekNumber: 2, dayOfWeek: 3 })
    const diffMs = d2.getTime() - d1.getTime()
    expect(diffMs).toBe(7 * 24 * 60 * 60 * 1000)
  })

  it("crosses month boundaries correctly", () => {
    // anchor Sunday is 2026-05-10; week 4 Sunday is 2026-05-31
    const d = programWorkoutDate("2026-05-13", { weekNumber: 4, dayOfWeek: 1 })
    expect(d.toISOString().slice(0, 10)).toBe("2026-06-01")
  })

  it("returns a UTC-anchored Date (midnight UTC)", () => {
    const d = programWorkoutDate("2026-05-10", { weekNumber: 1, dayOfWeek: 0 })
    expect(d.getUTCHours()).toBe(0)
    expect(d.getUTCMinutes()).toBe(0)
    expect(d.getUTCSeconds()).toBe(0)
    expect(d.getUTCMilliseconds()).toBe(0)
  })
})

describe("programCurrentWeek", () => {
  it("returns 1 when today is in the same Sunday-anchored week as startDate", () => {
    // startDate Wed 2026-05-13 → anchor Sunday 2026-05-10. Today Wed 2026-05-13 is in week 1.
    expect(programCurrentWeek("2026-05-13", new Date("2026-05-13T12:00:00Z"))).toBe(1)
  })

  it("returns 1 when today is the anchor Sunday itself", () => {
    expect(programCurrentWeek("2026-05-13", new Date("2026-05-10T12:00:00Z"))).toBe(1)
  })

  it("returns 2 the Sunday after the anchor week", () => {
    expect(programCurrentWeek("2026-05-13", new Date("2026-05-17T00:00:00Z"))).toBe(2)
  })

  it("returns 4 mid-program", () => {
    expect(programCurrentWeek("2026-05-10", new Date("2026-06-01T12:00:00Z"))).toBe(4)
  })

  it("does NOT drift when startDate is a Wednesday and today is a Saturday in the same week", () => {
    // The buggy implementation calculated weekDiff from a Monday-anchored startOfWeek minus
    // a raw Wednesday startDate, yielding -1. This must return 1.
    expect(programCurrentWeek("2026-05-13", new Date("2026-05-16T12:00:00Z"))).toBe(1)
  })

  it("returns 0 when today is strictly before the anchor Sunday (caller can clamp)", () => {
    // Caller-side clamping; helper returns the raw signed week number.
    expect(programCurrentWeek("2026-05-13", new Date("2026-05-09T00:00:00Z"))).toBe(0)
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
