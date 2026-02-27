import { describe, it, expect, beforeEach } from "vitest"
import { createWorkoutService } from "../workout.service"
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
})

describe("workoutService", () => {
  describe("list", () => {
    it("excludes templates by default", async () => {
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status) VALUES (?, ?, ?, ?)",
        ["w1", "user-1", "Push Day", "completed"]
      )
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status) VALUES (?, ?, ?, ?)",
        ["w2", "user-1", "Template", "template"]
      )

      const service = createWorkoutService(db)
      const result = await service.list("user-1", {})

      expect(result.length).toBe(1)
      expect(result[0]!.name).toBe("Push Day")
    })

    it("filters by status when provided", async () => {
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status) VALUES (?, ?, ?, ?)",
        ["w1", "user-1", "Done", "completed"]
      )
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status) VALUES (?, ?, ?, ?)",
        ["w2", "user-1", "Active", "in_progress"]
      )

      const service = createWorkoutService(db)
      const result = await service.list("user-1", { status: "completed" })

      expect(result.length).toBe(1)
      expect(result[0]!.status).toBe("completed")
    })
  })

  describe("getById", () => {
    it("returns workout when found", async () => {
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status) VALUES (?, ?, ?, ?)",
        ["w1", "user-1", "Push Day", "in_progress"]
      )

      const service = createWorkoutService(db)
      const result = await service.getById("user-1", "w1")
      expect(result!.name).toBe("Push Day")
    })

    it("throws NotFoundError when not found", async () => {
      const service = createWorkoutService(db)
      await expect(service.getById("user-1", "missing")).rejects.toThrow(NotFoundError)
    })
  })

  describe("create", () => {
    it("creates empty workout with in_progress status", async () => {
      const service = createWorkoutService(db)
      const result = await service.create("user-1", {})

      expect(result!.name).toBe("Workout")
      expect(result!.status).toBe("in_progress")
      expect(result!.userId).toBe("user-1")
    })

    it("creates workout from source workout", async () => {
      // Create a source workout with exercise and set
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status) VALUES (?, ?, ?, ?)",
        ["source-1", "user-1", "Push Template", "completed"]
      )
      await db.execute(
        'INSERT INTO workout_exercises (id, workout_id, exercise_id, "order") VALUES (?, ?, ?, ?)',
        ["we-src", "source-1", "ex-1", 0]
      )
      await db.execute(
        "INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, weight) VALUES (?, ?, ?, ?, ?)",
        ["ws-src", "we-src", 1, "working", 135]
      )

      const service = createWorkoutService(db)
      const result = await service.create("user-1", { sourceWorkoutId: "source-1" })

      expect(result!.sourceWorkoutId).toBe("source-1")
      expect(result!.exercises.length).toBe(1)
      expect(result!.exercises[0].sets.length).toBe(1)

      // Check lastUsedAt was updated
      const source = await db.queryFirst<{ last_used_at: string | null }>(
        "SELECT last_used_at FROM workouts WHERE id = ?",
        ["source-1"]
      )
      expect(source!.last_used_at).not.toBeNull()
    })

    it("throws NotFoundError for missing source workout", async () => {
      const service = createWorkoutService(db)
      await expect(
        service.create("user-1", { sourceWorkoutId: "missing" }),
      ).rejects.toThrow(NotFoundError)
    })

    it("creates workout with exercises array", async () => {
      const service = createWorkoutService(db)
      const result = await service.create("user-1", {
        name: "Custom",
        exercises: [
          { exerciseId: "ex-1", order: 0, sets: [{ setNumber: 1, setType: "working" as const, weight: 100, reps: 10 }] },
        ],
      })

      expect(result!.name).toBe("Custom")
      expect(result!.exercises.length).toBe(1)
      expect(result!.exercises[0].sets[0].weight).toBe(100)
    })

    it("creates template when status is template", async () => {
      const service = createWorkoutService(db)
      const result = await service.create("user-1", { name: "PPL Push", status: "template" })

      expect(result!.status).toBe("template")
      expect(result!.startedAt).toBeNull()
    })
  })

  describe("update - completion with PR detection", () => {
    it("calculates duration on completion", async () => {
      const startedAt = "2026-01-01 10:00:00"
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status, started_at) VALUES (?, ?, ?, ?, ?)",
        ["w1", "user-1", "Push", "in_progress", startedAt]
      )

      const service = createWorkoutService(db)
      // Pass startedAt explicitly to avoid local-vs-UTC mismatch
      const result = await service.update("user-1", "w1", {
        status: "completed",
        startedAt: "2026-01-01T10:00:00Z",
        completedAt: "2026-01-01T11:00:00Z",
      })

      expect(result!.status).toBe("completed")
      expect(result!.durationSec).toBe(3600)
    })

    it("detects max_weight PR on completion", async () => {
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status, started_at) VALUES (?, ?, ?, ?, ?)",
        ["w1", "user-1", "Push", "in_progress", "2026-01-01 10:00:00"]
      )
      await db.execute(
        'INSERT INTO workout_exercises (id, workout_id, exercise_id, "order") VALUES (?, ?, ?, ?)',
        ["we-1", "w1", "ex-1", 0]
      )
      await db.execute(
        "INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, weight, reps, completed) VALUES (?, ?, ?, ?, ?, ?, 1)",
        ["ws-1", "we-1", 1, "working", 225, 5]
      )

      const service = createWorkoutService(db)
      await service.update("user-1", "w1", { status: "completed" })

      const prs = await db.query<{ record_type: string; value: number }>(
        "SELECT record_type, value FROM personal_records WHERE user_id = ? AND exercise_id = ?",
        ["user-1", "ex-1"]
      )

      const recordTypes = prs.map((p) => p.record_type)
      expect(recordTypes).toContain("max_weight")
      expect(recordTypes).toContain("estimated_1rm")
      expect(recordTypes).toContain("max_volume")
    })

    it("skips PR detection for incomplete sets", async () => {
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status, started_at) VALUES (?, ?, ?, ?, ?)",
        ["w1", "user-1", "Push", "in_progress", "2026-01-01 10:00:00"]
      )
      await db.execute(
        'INSERT INTO workout_exercises (id, workout_id, exercise_id, "order") VALUES (?, ?, ?, ?)',
        ["we-1", "w1", "ex-1", 0]
      )
      await db.execute(
        "INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, weight, reps, completed) VALUES (?, ?, ?, ?, ?, ?, 0)",
        ["ws-1", "we-1", 1, "working", 225, 5]
      )

      const service = createWorkoutService(db)
      await service.update("user-1", "w1", { status: "completed" })

      const prs = await db.query("SELECT * FROM personal_records WHERE user_id = ?", ["user-1"])
      expect(prs.length).toBe(0)
    })
  })

  describe("update - general", () => {
    it("throws NotFoundError for non-owned workout", async () => {
      const service = createWorkoutService(db)
      await expect(
        service.update("user-1", "missing", { name: "Updated" }),
      ).rejects.toThrow(NotFoundError)
    })
  })

  describe("delete", () => {
    it("deletes owned workout", async () => {
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status) VALUES (?, ?, ?, ?)",
        ["w1", "user-1", "To Delete", "in_progress"]
      )

      const service = createWorkoutService(db)
      await service.delete("user-1", "w1")

      const row = await db.queryFirst("SELECT * FROM workouts WHERE id = ?", ["w1"])
      expect(row).toBeNull()
    })

    it("throws NotFoundError for non-owned workout", async () => {
      const service = createWorkoutService(db)
      await expect(service.delete("user-1", "missing")).rejects.toThrow(NotFoundError)
    })
  })

  describe("addExercise", () => {
    it("adds exercise with auto-generated sets", async () => {
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status) VALUES (?, ?, ?, ?)",
        ["w1", "user-1", "Push", "in_progress"]
      )

      const service = createWorkoutService(db)
      const result = await service.addExercise("user-1", "w1", { exerciseId: "ex-1" })

      expect(result!.exerciseId).toBe("ex-1")
      expect(result!.sets.length).toBe(3)
      expect(result!.sets[0].setType).toBe("working")
    })

    it("throws NotFoundError for non-owned workout", async () => {
      const service = createWorkoutService(db)
      await expect(
        service.addExercise("user-1", "missing", { exerciseId: "ex-1" }),
      ).rejects.toThrow(NotFoundError)
    })

    it("throws NotFoundError for non-existent exercise", async () => {
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status) VALUES (?, ?, ?, ?)",
        ["w1", "user-1", "Push", "in_progress"]
      )

      const service = createWorkoutService(db)
      await expect(
        service.addExercise("user-1", "w1", { exerciseId: "missing" }),
      ).rejects.toThrow(NotFoundError)
    })
  })

  describe("addSet", () => {
    it("creates set with auto-incremented setNumber", async () => {
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status) VALUES (?, ?, ?, ?)",
        ["w1", "user-1", "Push", "in_progress"]
      )
      await db.execute(
        'INSERT INTO workout_exercises (id, workout_id, exercise_id, "order") VALUES (?, ?, ?, ?)',
        ["we-1", "w1", "ex-1", 0]
      )
      await db.execute(
        "INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, completed) VALUES (?, ?, 1, 'working', 0)",
        ["ws-1", "we-1"]
      )
      await db.execute(
        "INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, completed) VALUES (?, ?, 2, 'working', 0)",
        ["ws-2", "we-1"]
      )

      const service = createWorkoutService(db)
      const result = await service.addSet("user-1", "w1", "we-1", { weight: 135, reps: 10 })

      expect(result.setNumber).toBe(3)
      expect(result.weight).toBe(135)
      expect(result.reps).toBe(10)
    })
  })

  describe("updateSet", () => {
    it("marks set as completed with timestamp", async () => {
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status) VALUES (?, ?, ?, ?)",
        ["w1", "user-1", "Push", "in_progress"]
      )
      await db.execute(
        'INSERT INTO workout_exercises (id, workout_id, exercise_id, "order") VALUES (?, ?, ?, ?)',
        ["we-1", "w1", "ex-1", 0]
      )
      await db.execute(
        "INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, completed) VALUES (?, ?, 1, 'working', 0)",
        ["ws-1", "we-1"]
      )

      const service = createWorkoutService(db)
      const result = await service.updateSet("user-1", "w1", "we-1", "ws-1", { completed: true })

      expect(result.completed).toBe(true)
      expect(result.completedAt).not.toBeNull()
    })

    it("throws NotFoundError for missing set", async () => {
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status) VALUES (?, ?, ?, ?)",
        ["w1", "user-1", "Push", "in_progress"]
      )
      await db.execute(
        'INSERT INTO workout_exercises (id, workout_id, exercise_id, "order") VALUES (?, ?, ?, ?)',
        ["we-1", "w1", "ex-1", 0]
      )

      const service = createWorkoutService(db)
      await expect(
        service.updateSet("user-1", "w1", "we-1", "missing", { weight: 100 }),
      ).rejects.toThrow(NotFoundError)
    })
  })

  describe("deleteSet", () => {
    it("deletes existing set", async () => {
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status) VALUES (?, ?, ?, ?)",
        ["w1", "user-1", "Push", "in_progress"]
      )
      await db.execute(
        'INSERT INTO workout_exercises (id, workout_id, exercise_id, "order") VALUES (?, ?, ?, ?)',
        ["we-1", "w1", "ex-1", 0]
      )
      await db.execute(
        "INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, completed) VALUES (?, ?, 1, 'working', 0)",
        ["ws-1", "we-1"]
      )

      const service = createWorkoutService(db)
      await service.deleteSet("user-1", "w1", "we-1", "ws-1")

      const row = await db.queryFirst("SELECT * FROM workout_sets WHERE id = ?", ["ws-1"])
      expect(row).toBeNull()
    })
  })

  describe("getPreviousSets", () => {
    it("returns previous workout sets for exercise", async () => {
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status, completed_at) VALUES (?, ?, ?, 'completed', '2026-01-01 12:00:00')",
        ["w-prev", "user-1", "Previous"]
      )
      await db.execute(
        'INSERT INTO workout_exercises (id, workout_id, exercise_id, "order") VALUES (?, ?, ?, ?)',
        ["we-prev", "w-prev", "ex-1", 0]
      )
      await db.execute(
        "INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, weight, reps, rpe, completed) VALUES (?, ?, 1, 'working', 135, 10, 7, 1)",
        ["ws-prev-1", "we-prev"]
      )
      await db.execute(
        "INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, weight, reps, rpe, completed) VALUES (?, ?, 2, 'working', 135, 8, 8, 1)",
        ["ws-prev-2", "we-prev"]
      )

      const service = createWorkoutService(db)
      const result = await service.getPreviousSets("user-1", { exerciseId: "ex-1" })

      expect(result).toEqual([
        { setNumber: 1, weight: 135, reps: 10, rpe: 7 },
        { setNumber: 2, weight: 135, reps: 8, rpe: 8 },
      ])
    })

    it("returns empty array when no previous workout exists", async () => {
      const service = createWorkoutService(db)
      const result = await service.getPreviousSets("user-1", { exerciseId: "ex-1" })
      expect(result).toEqual([])
    })
  })
})
