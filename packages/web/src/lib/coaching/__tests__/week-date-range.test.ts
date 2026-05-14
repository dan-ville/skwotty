import { describe, it, expect } from "vitest"
import { weekDateRange } from "../week-date-range"

describe("weekDateRange", () => {
  it("returns 7 nulls when startDate is null", () => {
    const result = weekDateRange(null, 1)
    expect(result).toHaveLength(7)
    expect(result.every((d) => d === null)).toBe(true)
  })

  it("returns 7 dates Sun..Sat anchored to the Sunday on or before startDate", () => {
    // 2026-05-13 is a Wednesday — anchor Sunday is 2026-05-10
    const result = weekDateRange("2026-05-13", 1)
    expect(result).toHaveLength(7)
    expect(result[0]?.toISOString().slice(0, 10)).toBe("2026-05-10")
    expect(result[3]?.toISOString().slice(0, 10)).toBe("2026-05-13")
    expect(result[6]?.toISOString().slice(0, 10)).toBe("2026-05-16")
  })

  it("week 2 is +7 days from week 1", () => {
    const result = weekDateRange("2026-05-13", 2)
    expect(result[0]?.toISOString().slice(0, 10)).toBe("2026-05-17")
    expect(result[6]?.toISOString().slice(0, 10)).toBe("2026-05-23")
  })

  it("handles startDate that is itself a Sunday", () => {
    const result = weekDateRange("2026-05-10", 1)
    expect(result[0]?.toISOString().slice(0, 10)).toBe("2026-05-10")
  })

  it("week 3 anchors correctly across a month boundary", () => {
    const result = weekDateRange("2026-05-10", 4)
    expect(result[0]?.toISOString().slice(0, 10)).toBe("2026-05-31")
  })
})
