import { describe, it, expect, beforeEach } from "vitest"
import { createExerciseService } from "../exercise.service"
import { NotFoundError } from "../../errors"
import { createTestDatabase } from "../../db/__tests__/test-helpers"
import { runMigrationsAsync } from "../../db/migrations"
import type { AsyncDatabase } from "../../db/async-database"

let db: AsyncDatabase

beforeEach(async () => {
  db = createTestDatabase()
  await runMigrationsAsync(db)
  // Create a test user
  await db.execute(
    "INSERT INTO users (id, name) VALUES (?, ?)",
    ["user-1", "Test User"]
  )
  // Seed a library exercise (no user_id)
  await db.execute(
    "INSERT INTO exercises (id, user_id, name, category, primary_muscles, secondary_muscles, equipment) VALUES (?, NULL, ?, ?, ?, ?, ?)",
    ["lib-1", "Barbell Squat", "compound", '["Quadriceps"]', '["Glutes"]', "barbell"]
  )
})

describe("exerciseService", () => {
  describe("list", () => {
    it("returns library + custom exercises for user", async () => {
      await db.execute(
        "INSERT INTO exercises (id, user_id, name, category, is_custom) VALUES (?, ?, ?, ?, 1)",
        ["custom-1", "user-1", "Custom Press", "compound"]
      )

      const service = createExerciseService(db)
      const result = await service.list("user-1", {})

      expect(result.length).toBeGreaterThanOrEqual(2)
      const names = result.map((r: any) => r.name)
      expect(names).toContain("Barbell Squat")
      expect(names).toContain("Custom Press")
    })

    it("applies category filter", async () => {
      await db.execute(
        "INSERT INTO exercises (id, user_id, name, category) VALUES (?, NULL, ?, ?)",
        ["lib-2", "Bicep Curl", "isolation"]
      )

      const service = createExerciseService(db)
      const result = await service.list("user-1", { category: "isolation" })

      expect(result.every((r: any) => r.category === "isolation")).toBe(true)
    })

    it("applies equipment filter", async () => {
      const service = createExerciseService(db)
      const result = await service.list("user-1", { equipment: "barbell" })

      expect(result.every((r: any) => r.equipment === "barbell")).toBe(true)
    })

    it("applies search filter", async () => {
      const service = createExerciseService(db)
      const result = await service.list("user-1", { search: "Squat" })

      expect(result.length).toBeGreaterThanOrEqual(1)
      expect(result[0].name).toContain("Squat")
    })
  })

  describe("getById", () => {
    it("returns exercise when found", async () => {
      const service = createExerciseService(db)
      const result = await service.getById("user-1", "lib-1")
      expect(result.name).toBe("Barbell Squat")
    })

    it("throws NotFoundError when exercise not found", async () => {
      const service = createExerciseService(db)
      await expect(service.getById("user-1", "missing")).rejects.toThrow(NotFoundError)
    })
  })

  describe("create", () => {
    it("creates custom exercise with userId", async () => {
      const service = createExerciseService(db)
      const result = await service.create("user-1", {
        name: "Hip Thrust",
        category: "compound",
        primaryMuscles: ["Glutes"],
        secondaryMuscles: ["Hamstrings"],
        equipment: "barbell",
        instructions: "Thrust hips upward",
        isBodyweight: false,
      })

      expect(result.name).toBe("Hip Thrust")
      expect(result.isCustom).toBe(true)
      expect(result.userId).toBe("user-1")
      expect(result.primaryMuscles).toBe(JSON.stringify(["Glutes"]))
    })
  })

  describe("update", () => {
    it("updates existing custom exercise", async () => {
      await db.execute(
        "INSERT INTO exercises (id, user_id, name, category, is_custom) VALUES (?, ?, ?, ?, 1)",
        ["custom-1", "user-1", "Old Name", "compound"]
      )

      const service = createExerciseService(db)
      const result = await service.update("user-1", "custom-1", { name: "Updated Name" })

      expect(result.name).toBe("Updated Name")
    })

    it("throws NotFoundError for non-owned exercise", async () => {
      const service = createExerciseService(db)
      await expect(
        service.update("user-1", "lib-1", { name: "Hack" }),
      ).rejects.toThrow(NotFoundError)
    })
  })

  describe("delete", () => {
    it("deletes owned exercise", async () => {
      await db.execute(
        "INSERT INTO exercises (id, user_id, name, category, is_custom) VALUES (?, ?, ?, ?, 1)",
        ["custom-1", "user-1", "To Delete", "compound"]
      )

      const service = createExerciseService(db)
      await service.delete("user-1", "custom-1")

      const row = await db.queryFirst("SELECT * FROM exercises WHERE id = ?", ["custom-1"])
      expect(row).toBeNull()
    })

    it("throws NotFoundError for non-owned exercise", async () => {
      const service = createExerciseService(db)
      await expect(service.delete("user-1", "missing")).rejects.toThrow(NotFoundError)
    })
  })
})
