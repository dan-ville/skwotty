import { describe, it, expect } from "vitest"
import { updateSettingsDto, changePasswordDto } from "../user.dto"

describe("updateSettingsDto", () => {
  it("accepts empty object", () => {
    expect(updateSettingsDto.safeParse({}).success).toBe(true)
  })

  it("accepts valid unit systems", () => {
    expect(updateSettingsDto.safeParse({ unitSystem: "imperial" }).success).toBe(true)
    expect(updateSettingsDto.safeParse({ unitSystem: "metric" }).success).toBe(true)
  })

  it("rejects invalid unit system", () => {
    expect(updateSettingsDto.safeParse({ unitSystem: "stone" }).success).toBe(false)
  })

  it("rejects name when empty string", () => {
    expect(updateSettingsDto.safeParse({ name: "" }).success).toBe(false)
  })

  it("validates defaultRestSec range (0-600)", () => {
    expect(updateSettingsDto.safeParse({ defaultRestSec: -1 }).success).toBe(false)
    expect(updateSettingsDto.safeParse({ defaultRestSec: 601 }).success).toBe(false)
    expect(updateSettingsDto.safeParse({ defaultRestSec: 0 }).success).toBe(true)
    expect(updateSettingsDto.safeParse({ defaultRestSec: 600 }).success).toBe(true)
    expect(updateSettingsDto.safeParse({ defaultRestSec: 90 }).success).toBe(true)
  })

  it("validates defaultReps range (1-100)", () => {
    expect(updateSettingsDto.safeParse({ defaultRepsMin: 0 }).success).toBe(false)
    expect(updateSettingsDto.safeParse({ defaultRepsMin: 101 }).success).toBe(false)
    expect(updateSettingsDto.safeParse({ defaultRepsMin: 1 }).success).toBe(true)
    expect(updateSettingsDto.safeParse({ defaultRepsMax: 100 }).success).toBe(true)
  })

  it("validates defaultSets range (1-20)", () => {
    expect(updateSettingsDto.safeParse({ defaultSets: 0 }).success).toBe(false)
    expect(updateSettingsDto.safeParse({ defaultSets: 21 }).success).toBe(false)
    expect(updateSettingsDto.safeParse({ defaultSets: 3 }).success).toBe(true)
  })

  it("rejects non-positive bodyweight", () => {
    expect(updateSettingsDto.safeParse({ bodyweight: 0 }).success).toBe(false)
    expect(updateSettingsDto.safeParse({ bodyweight: -10 }).success).toBe(false)
    expect(updateSettingsDto.safeParse({ bodyweight: 185 }).success).toBe(true)
  })

  it("accepts null bodyweight", () => {
    expect(updateSettingsDto.safeParse({ bodyweight: null }).success).toBe(true)
  })

  it("accepts boolean fields", () => {
    const result = updateSettingsDto.safeParse({
      showRpe: true,
      showRir: false,
      isCoach: true,
    })
    expect(result.success).toBe(true)
  })
})

describe("changePasswordDto", () => {
  it("requires both fields", () => {
    expect(changePasswordDto.safeParse({}).success).toBe(false)
    expect(
      changePasswordDto.safeParse({ currentPassword: "old" }).success
    ).toBe(false)
    expect(
      changePasswordDto.safeParse({ newPassword: "newpass" }).success
    ).toBe(false)
  })

  it("rejects empty currentPassword", () => {
    expect(
      changePasswordDto.safeParse({ currentPassword: "", newPassword: "newpass" })
        .success
    ).toBe(false)
  })

  it("rejects newPassword shorter than 6 chars", () => {
    expect(
      changePasswordDto.safeParse({ currentPassword: "old", newPassword: "12345" })
        .success
    ).toBe(false)
  })

  it("accepts valid password change", () => {
    expect(
      changePasswordDto.safeParse({
        currentPassword: "oldpassword",
        newPassword: "newpassword",
      }).success
    ).toBe(true)
  })
})
