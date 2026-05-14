import { describe, it, expect } from "vitest"
import { currentWeekNumber } from "../current-week-number"

describe("currentWeekNumber", () => {
  it("returns 1 when startDate is null", () => {
    expect(currentWeekNumber(null, 4, new Date("2026-05-13"))).toBe(1)
  })

  it("returns 1 when today is the startDate week", () => {
    expect(currentWeekNumber("2026-05-10", 4, new Date("2026-05-13T12:00:00Z"))).toBe(1)
  })

  it("returns the right week mid-program", () => {
    expect(currentWeekNumber("2026-05-10", 8, new Date("2026-06-01T12:00:00Z"))).toBe(4)
  })

  it("clamps to 1 if today is before startDate", () => {
    expect(currentWeekNumber("2026-05-10", 4, new Date("2026-04-01T12:00:00Z"))).toBe(1)
  })

  it("clamps to totalWeeks if today is past the program end", () => {
    expect(currentWeekNumber("2026-05-10", 4, new Date("2026-08-01T12:00:00Z"))).toBe(4)
  })

  it("returns 1 if totalWeeks is 0", () => {
    expect(currentWeekNumber("2026-05-10", 0, new Date("2026-05-13"))).toBe(1)
  })
})
