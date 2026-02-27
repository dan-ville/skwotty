import { describe, it, expect, beforeEach } from "vitest"
import { createAnalyticsService } from "../analytics.service"
import { createTestDatabase } from "../../db/__tests__/test-helpers"
import { runMigrationsAsync } from "../../db/migrations"
import type { AsyncDatabase } from "../../db/async-database"

let db: AsyncDatabase

function toIso(d: Date): string {
  return d.toISOString().replace("T", " ").replace("Z", "").slice(0, 19)
}

beforeEach(async () => {
  db = createTestDatabase()
  await runMigrationsAsync(db)
  await db.execute("INSERT INTO users (id, name) VALUES (?, ?)", ["user-1", "Test User"])
  await db.execute(
    "INSERT INTO exercises (id, user_id, name, category, primary_muscles, secondary_muscles) VALUES (?, NULL, ?, ?, ?, ?)",
    ["ex-1", "Bench Press", "compound", '["Chest"]', '["Triceps"]']
  )
})

describe("analyticsService", () => {
  describe("getAnalytics", () => {
    it("returns analytics structure with empty data", async () => {
      const service = createAnalyticsService(db)
      const result = await service.getAnalytics("user-1")

      expect(result).toHaveProperty("volumeOverTime")
      expect(result).toHaveProperty("personalRecords")
      expect(result).toHaveProperty("frequency")
      expect(result).toHaveProperty("muscleDistribution")
      expect(result.volumeOverTime).toEqual([])
      expect(result.personalRecords).toEqual([])
      expect(result.frequency.totalWorkouts).toBe(0)
    })

    it("calculates volume per workout", async () => {
      const recentDate = toIso(new Date())
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status, started_at, duration_sec) VALUES (?, ?, ?, 'completed', ?, 3600)",
        ["w1", "user-1", "Push Day", recentDate]
      )
      await db.execute(
        'INSERT INTO workout_exercises (id, workout_id, exercise_id, "order") VALUES (?, ?, ?, ?)',
        ["we-1", "w1", "ex-1", 0]
      )
      await db.execute(
        "INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, weight, reps, completed) VALUES (?, ?, 1, 'working', 135, 10, 1)",
        ["ws-1", "we-1"]
      )
      await db.execute(
        "INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, weight, reps, completed) VALUES (?, ?, 2, 'working', 135, 8, 1)",
        ["ws-2", "we-1"]
      )
      await db.execute(
        "INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, weight, reps, completed) VALUES (?, ?, 3, 'working', 135, 0, 0)",
        ["ws-3", "we-1"]
      )

      const service = createAnalyticsService(db)
      const result = await service.getAnalytics("user-1")

      // 135*10 + 135*8 = 1350 + 1080 = 2430
      expect(result.volumeOverTime[0].totalVolume).toBe(2430)
    })

    it("groups personal records by exercise", async () => {
      await db.execute(
        "INSERT INTO personal_records (id, user_id, exercise_id, record_type, value, achieved_at) VALUES (?, ?, ?, ?, ?, ?)",
        ["pr1", "user-1", "ex-1", "max_weight", 225, "2026-01-01 12:00:00"]
      )
      await db.execute(
        "INSERT INTO personal_records (id, user_id, exercise_id, record_type, value, achieved_at) VALUES (?, ?, ?, ?, ?, ?)",
        ["pr2", "user-1", "ex-1", "estimated_1rm", 250, "2026-01-01 12:00:00"]
      )

      const service = createAnalyticsService(db)
      const result = await service.getAnalytics("user-1")

      expect(result.personalRecords).toHaveLength(1)
      expect(result.personalRecords[0].exerciseName).toBe("Bench Press")
      expect(result.personalRecords[0].records).toHaveLength(2)
    })
  })

  describe("getPersonalRecords", () => {
    it("returns PRs grouped by exercise", async () => {
      await db.execute(
        "INSERT INTO personal_records (id, user_id, exercise_id, record_type, value, achieved_at) VALUES (?, ?, ?, ?, ?, ?)",
        ["pr1", "user-1", "ex-1", "max_weight", 315, "2026-01-01 12:00:00"]
      )

      const service = createAnalyticsService(db)
      const result = await service.getPersonalRecords("user-1")

      expect(result).toHaveLength(1)
      expect(result[0].exerciseName).toBe("Bench Press")
      expect(result[0].records[0].value).toBe(315)
    })

    it("returns empty array when no PRs exist", async () => {
      const service = createAnalyticsService(db)
      const result = await service.getPersonalRecords("user-1")
      expect(result).toEqual([])
    })
  })
})
