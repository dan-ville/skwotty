import { describe, it, expect } from "vitest"
import { createTemplateDto, updateTemplateDto } from "../template.dto"

describe("createTemplateDto", () => {
  it("requires name", () => {
    expect(createTemplateDto.safeParse({}).success).toBe(false)
    expect(createTemplateDto.safeParse({ name: "PPL Push" }).success).toBe(true)
  })

  it("rejects empty name", () => {
    expect(createTemplateDto.safeParse({ name: "" }).success).toBe(false)
  })

  it("applies defaults", () => {
    const result = createTemplateDto.parse({ name: "Push Day" })
    expect(result.description).toBe("")
    expect(result.exercises).toEqual([])
  })

  it("accepts exercises with sets", () => {
    const result = createTemplateDto.safeParse({
      name: "Full Body",
      exercises: [
        {
          exerciseId: "ex-1",
          order: 0,
          restSeconds: 90,
          sets: [
            { setNumber: 1, weight: 135, reps: 10, rpe: 7 },
            { setNumber: 2, weight: 135, reps: 8 },
          ],
        },
      ],
    })
    expect(result.success).toBe(true)
  })

  it("rejects set rpe outside 1-10", () => {
    const result = createTemplateDto.safeParse({
      name: "Test",
      exercises: [
        {
          exerciseId: "ex-1",
          order: 0,
          sets: [{ setNumber: 1, rpe: 11 }],
        },
      ],
    })
    expect(result.success).toBe(false)
  })
})

describe("updateTemplateDto", () => {
  it("accepts empty object", () => {
    expect(updateTemplateDto.safeParse({}).success).toBe(true)
  })

  it("rejects empty name when provided", () => {
    expect(updateTemplateDto.safeParse({ name: "" }).success).toBe(false)
  })

  it("accepts partial update", () => {
    expect(
      updateTemplateDto.safeParse({ description: "Updated description" }).success
    ).toBe(true)
  })
})
