import { describe, it, expect } from "vitest"
import {
  createProgramDto,
  updateProgramDto,
  startWorkoutDto,
} from "../program.dto"

describe("createProgramDto", () => {
  it("requires name and startDate", () => {
    expect(createProgramDto.safeParse({}).success).toBe(false)
    expect(createProgramDto.safeParse({ name: "PPL" }).success).toBe(false)
    expect(
      createProgramDto.safeParse({ name: "PPL", startDate: "2026-03-01" }).success
    ).toBe(true)
  })

  it("rejects empty name", () => {
    expect(
      createProgramDto.safeParse({ name: "", startDate: "2026-03-01" }).success
    ).toBe(false)
  })

  it("rejects empty startDate", () => {
    expect(
      createProgramDto.safeParse({ name: "PPL", startDate: "" }).success
    ).toBe(false)
  })

  it("applies defaults", () => {
    const result = createProgramDto.parse({ name: "PPL", startDate: "2026-03-01" })
    expect(result.description).toBe("")
    expect(result.weeks).toBe(4)
    expect(result.clientId).toBeNull()
    expect(result.workouts).toEqual([])
  })

  it("rejects weeks outside 1-52", () => {
    const base = { name: "PPL", startDate: "2026-03-01" }
    expect(createProgramDto.safeParse({ ...base, weeks: 0 }).success).toBe(false)
    expect(createProgramDto.safeParse({ ...base, weeks: 53 }).success).toBe(false)
    expect(createProgramDto.safeParse({ ...base, weeks: 1 }).success).toBe(true)
    expect(createProgramDto.safeParse({ ...base, weeks: 52 }).success).toBe(true)
  })

  it("accepts workouts with valid day/week constraints", () => {
    const result = createProgramDto.safeParse({
      name: "PPL",
      startDate: "2026-03-01",
      workouts: [
        { name: "Push", dayOfWeek: 1, weekNumber: 1, order: 0 },
        { name: "Pull", dayOfWeek: 3, weekNumber: 1, order: 1 },
      ],
    })
    expect(result.success).toBe(true)
  })

  it("rejects dayOfWeek outside 0-6", () => {
    const result = createProgramDto.safeParse({
      name: "PPL",
      startDate: "2026-03-01",
      workouts: [{ name: "Push", dayOfWeek: 7, weekNumber: 1 }],
    })
    expect(result.success).toBe(false)
  })

  it("rejects weekNumber < 1", () => {
    const result = createProgramDto.safeParse({
      name: "PPL",
      startDate: "2026-03-01",
      workouts: [{ name: "Push", dayOfWeek: 1, weekNumber: 0 }],
    })
    expect(result.success).toBe(false)
  })
})

describe("updateProgramDto", () => {
  it("accepts empty object", () => {
    expect(updateProgramDto.safeParse({}).success).toBe(true)
  })

  it("accepts valid program statuses", () => {
    for (const status of ["draft", "active", "completed"]) {
      expect(updateProgramDto.safeParse({ status }).success).toBe(true)
    }
  })

  it("rejects invalid status", () => {
    expect(updateProgramDto.safeParse({ status: "paused" }).success).toBe(false)
  })
})

describe("startWorkoutDto", () => {
  it("requires programWorkoutId", () => {
    expect(startWorkoutDto.safeParse({}).success).toBe(false)
    expect(
      startWorkoutDto.safeParse({ programWorkoutId: "pw-1" }).success
    ).toBe(true)
  })

  it("rejects empty programWorkoutId", () => {
    expect(
      startWorkoutDto.safeParse({ programWorkoutId: "" }).success
    ).toBe(false)
  })
})
