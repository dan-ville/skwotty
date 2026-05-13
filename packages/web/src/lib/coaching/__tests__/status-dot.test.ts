import { describe, it, expect } from "vitest"
import { lastLoggedDotColor } from "../status-dot"

const NOW = new Date("2026-05-13T12:00:00.000Z")

describe("lastLoggedDotColor", () => {
  it("returns gray for null (never logged)", () => {
    expect(lastLoggedDotColor(null, NOW)).toBe("gray")
  })

  it("returns green if logged in last 7 days", () => {
    expect(lastLoggedDotColor(new Date("2026-05-10T12:00:00Z"), NOW)).toBe("green")
  })

  it("returns amber if logged 7–14 days ago", () => {
    expect(lastLoggedDotColor(new Date("2026-05-04T12:00:00Z"), NOW)).toBe("amber")
  })

  it("returns red if logged >14 days ago", () => {
    expect(lastLoggedDotColor(new Date("2026-04-20T12:00:00Z"), NOW)).toBe("red")
  })

  it("accepts ISO strings", () => {
    expect(lastLoggedDotColor("2026-05-10T12:00:00Z", NOW)).toBe("green")
  })
})
