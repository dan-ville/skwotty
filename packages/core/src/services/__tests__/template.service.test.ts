import { describe, it, expect, beforeEach } from "vitest"
import { createTemplateService } from "../template.service"
import { NotFoundError } from "../../errors"
import { createTestDatabase } from "../../db/__tests__/test-helpers"
import { runMigrationsAsync } from "../../db/migrations"
import type { AsyncDatabase } from "../../db/async-database"

let db: AsyncDatabase

beforeEach(async () => {
  db = createTestDatabase()
  await runMigrationsAsync(db)
  await db.execute("INSERT INTO users (id, name) VALUES (?, ?)", ["user-1", "Test User"])
  await db.execute(
    "INSERT INTO exercises (id, user_id, name, category) VALUES (?, NULL, ?, ?)",
    ["ex-1", "Bench Press", "compound"]
  )
  await db.execute(
    "INSERT INTO exercises (id, user_id, name, category) VALUES (?, NULL, ?, ?)",
    ["ex-2", "Squat", "compound"]
  )
})

describe("templateService", () => {
  describe("list", () => {
    it("lists only templates for user", async () => {
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status) VALUES (?, ?, ?, 'template')",
        ["t1", "user-1", "Push Template"]
      )
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status) VALUES (?, ?, ?, 'completed')",
        ["w1", "user-1", "Regular Workout"]
      )

      const service = createTemplateService(db)
      const result = await service.list("user-1")

      expect(result.length).toBe(1)
      expect(result[0]!.name).toBe("Push Template")
    })
  })

  describe("getById", () => {
    it("returns template when found", async () => {
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status) VALUES (?, ?, ?, 'template')",
        ["t1", "user-1", "Push Template"]
      )

      const service = createTemplateService(db)
      const result = await service.getById("user-1", "t1")
      expect(result!.id).toBe("t1")
    })

    it("throws NotFoundError when not found", async () => {
      const service = createTemplateService(db)
      await expect(service.getById("user-1", "missing")).rejects.toThrow(NotFoundError)
    })
  })

  describe("create", () => {
    it("creates template with status 'template'", async () => {
      const service = createTemplateService(db)
      const result = await service.create("user-1", {
        name: "PPL Push",
        description: "Chest and triceps",
        exercises: [],
      })

      expect(result!.name).toBe("PPL Push")
      expect(result!.status).toBe("template")
    })

    it("creates default sets when exercises have no sets", async () => {
      const service = createTemplateService(db)
      const result = await service.create("user-1", {
        name: "Test",
        description: "",
        exercises: [{ exerciseId: "ex-1", order: 0 }],
      })

      expect(result!.exercises.length).toBe(1)
      expect(result!.exercises[0].sets.length).toBe(3)
    })
  })

  describe("update", () => {
    it("replaces exercises when provided", async () => {
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status) VALUES (?, ?, ?, 'template')",
        ["t1", "user-1", "Push Template"]
      )
      await db.execute(
        'INSERT INTO workout_exercises (id, workout_id, exercise_id, "order") VALUES (?, ?, ?, ?)',
        ["we-1", "t1", "ex-1", 0]
      )

      const service = createTemplateService(db)
      const result = await service.update("user-1", "t1", {
        exercises: [{ exerciseId: "ex-2", order: 0 }],
      })

      expect(result!.exercises.length).toBe(1)
      expect(result!.exercises[0].exerciseId).toBe("ex-2")
    })

    it("throws NotFoundError for non-owned template", async () => {
      const service = createTemplateService(db)
      await expect(
        service.update("user-1", "missing", { name: "Updated" }),
      ).rejects.toThrow(NotFoundError)
    })
  })

  describe("delete", () => {
    it("deletes owned template", async () => {
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status) VALUES (?, ?, ?, 'template')",
        ["t1", "user-1", "Push Template"]
      )

      const service = createTemplateService(db)
      await service.delete("user-1", "t1")

      const row = await db.queryFirst("SELECT * FROM workouts WHERE id = ?", ["t1"])
      expect(row).toBeNull()
    })
  })
})
