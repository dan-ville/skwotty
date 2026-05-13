import { describe, it, expect } from "vitest"
import { formatRelativeTime } from "../relative-time"

const NOW = new Date("2026-05-13T12:00:00.000Z")

describe("formatRelativeTime", () => {
  it("returns 'just now' for less than 1 minute", () => {
    expect(formatRelativeTime(new Date("2026-05-13T11:59:30Z"), NOW)).toBe("just now")
  })

  it("returns minutes for under 1 hour", () => {
    expect(formatRelativeTime(new Date("2026-05-13T11:45:00Z"), NOW)).toBe("15m ago")
  })

  it("returns hours for under 1 day", () => {
    expect(formatRelativeTime(new Date("2026-05-13T09:00:00Z"), NOW)).toBe("3h ago")
  })

  it("returns days for under 7 days", () => {
    expect(formatRelativeTime(new Date("2026-05-11T12:00:00Z"), NOW)).toBe("2d ago")
  })

  it("returns weeks for 7–30 days", () => {
    expect(formatRelativeTime(new Date("2026-05-01T12:00:00Z"), NOW)).toBe("1w ago")
  })

  it("returns months for 30+ days", () => {
    expect(formatRelativeTime(new Date("2026-02-01T12:00:00Z"), NOW)).toBe("3mo ago")
  })

  it("returns 'never' for null input", () => {
    expect(formatRelativeTime(null, NOW)).toBe("never")
  })

  it("accepts ISO strings", () => {
    expect(formatRelativeTime("2026-05-13T09:00:00Z", NOW)).toBe("3h ago")
  })
})
