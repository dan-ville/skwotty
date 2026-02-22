import { describe, it, expect } from "vitest"
import { inviteClientDto } from "../coaching.dto"

describe("inviteClientDto", () => {
  it("requires email", () => {
    expect(inviteClientDto.safeParse({}).success).toBe(false)
  })

  it("rejects invalid email", () => {
    expect(inviteClientDto.safeParse({ email: "" }).success).toBe(false)
    expect(inviteClientDto.safeParse({ email: "notanemail" }).success).toBe(false)
    expect(inviteClientDto.safeParse({ email: "@no-local.com" }).success).toBe(false)
  })

  it("accepts valid email", () => {
    expect(inviteClientDto.safeParse({ email: "user@example.com" }).success).toBe(true)
    expect(inviteClientDto.safeParse({ email: "coach+tag@gym.io" }).success).toBe(true)
  })
})
