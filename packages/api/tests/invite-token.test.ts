import { describe, it, expect } from "vitest"
import { generateInviteToken } from "../src/lib/invite-token"

describe("generateInviteToken", () => {
  it("returns a URL-safe string", () => {
    const token = generateInviteToken()
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/)
  })

  it("returns at least 32 characters", () => {
    const token = generateInviteToken()
    expect(token.length).toBeGreaterThanOrEqual(32)
  })

  it("returns a different token each call", () => {
    const a = generateInviteToken()
    const b = generateInviteToken()
    expect(a).not.toBe(b)
  })
})
