import { describe, it, expect } from "vitest"
import {
  listExercisesQuery,
  createExerciseDto,
  updateExerciseDto,
} from "../exercise.dto"

describe("listExercisesQuery", () => {
  it("accepts empty object", () => {
    expect(listExercisesQuery.safeParse({}).success).toBe(true)
  })

  it("accepts all filter fields", () => {
    const result = listExercisesQuery.safeParse({
      category: "compound",
      muscle: "chest",
      equipment: "barbell",
      search: "bench",
    })
    expect(result.success).toBe(true)
  })
})

describe("createExerciseDto", () => {
  it("requires name and category", () => {
    expect(createExerciseDto.safeParse({}).success).toBe(false)
    expect(createExerciseDto.safeParse({ name: "Squat" }).success).toBe(false)
    expect(
      createExerciseDto.safeParse({ name: "Squat", category: "compound" }).success
    ).toBe(true)
  })

  it("rejects empty name", () => {
    expect(
      createExerciseDto.safeParse({ name: "", category: "compound" }).success
    ).toBe(false)
  })

  it("accepts all valid categories", () => {
    for (const category of ["compound", "isolation", "cardio", "bodyweight"]) {
      expect(
        createExerciseDto.safeParse({ name: "Test", category }).success
      ).toBe(true)
    }
  })

  it("rejects invalid category", () => {
    expect(
      createExerciseDto.safeParse({ name: "Test", category: "stretching" }).success
    ).toBe(false)
  })

  it("accepts all valid equipment types", () => {
    for (const equipment of [
      "barbell", "dumbbell", "machine", "cable",
      "bodyweight", "band", "kettlebell", "other",
    ]) {
      expect(
        createExerciseDto.safeParse({ name: "Test", category: "compound", equipment })
          .success
      ).toBe(true)
    }
  })

  it("rejects invalid equipment", () => {
    expect(
      createExerciseDto.safeParse({
        name: "Test",
        category: "compound",
        equipment: "sword",
      }).success
    ).toBe(false)
  })

  it("applies defaults for optional fields", () => {
    const result = createExerciseDto.parse({ name: "Squat", category: "compound" })
    expect(result.primaryMuscles).toEqual([])
    expect(result.secondaryMuscles).toEqual([])
    expect(result.equipment).toBe("other")
    expect(result.instructions).toBe("")
    expect(result.isBodyweight).toBe(false)
  })

  it("accepts muscle arrays", () => {
    const result = createExerciseDto.safeParse({
      name: "Bench Press",
      category: "compound",
      primaryMuscles: ["chest"],
      secondaryMuscles: ["triceps", "shoulders"],
    })
    expect(result.success).toBe(true)
  })
})

describe("updateExerciseDto", () => {
  it("accepts empty object", () => {
    expect(updateExerciseDto.safeParse({}).success).toBe(true)
  })

  it("rejects empty name when provided", () => {
    expect(updateExerciseDto.safeParse({ name: "" }).success).toBe(false)
  })

  it("accepts partial updates", () => {
    expect(
      updateExerciseDto.safeParse({ name: "Barbell Squat" }).success
    ).toBe(true)
    expect(
      updateExerciseDto.safeParse({ isBodyweight: true }).success
    ).toBe(true)
  })
})
