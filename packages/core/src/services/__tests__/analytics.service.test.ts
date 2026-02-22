import { describe, it, expect, vi } from "vitest"
import { createAnalyticsService } from "../analytics.service"

function mockDb() {
  return {
    workout: {
      findMany: vi.fn(),
    },
    personalRecord: {
      findMany: vi.fn(),
    },
    exercise: {
      findUnique: vi.fn(),
    },
  } as any
}

describe("analyticsService", () => {
  describe("getAnalytics", () => {
    it("returns analytics structure with empty data", async () => {
      const db = mockDb()
      db.workout.findMany.mockResolvedValue([])
      db.personalRecord.findMany.mockResolvedValue([])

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
      const db = mockDb()
      db.workout.findMany.mockResolvedValue([
        {
          id: "w1",
          name: "Push Day",
          startedAt: new Date(),
          durationSec: 3600,
          exercises: [
            {
              exerciseId: "ex-1",
              sets: [
                { completed: true, weight: 135, reps: 10 },
                { completed: true, weight: 135, reps: 8 },
                { completed: false, weight: 135, reps: 0 }, // incomplete — should be excluded
              ],
            },
          ],
        },
      ])
      db.personalRecord.findMany.mockResolvedValue([])
      db.exercise.findUnique.mockResolvedValue({
        primaryMuscles: "[]",
        secondaryMuscles: "[]",
      })

      const service = createAnalyticsService(db)
      const result = await service.getAnalytics("user-1")

      // 135*10 + 135*8 = 1350 + 1080 = 2430
      expect(result.volumeOverTime[0].totalVolume).toBe(2430)
    })

    it("groups personal records by exercise", async () => {
      const db = mockDb()
      db.workout.findMany.mockResolvedValue([])
      db.personalRecord.findMany.mockResolvedValue([
        {
          id: "pr1",
          exerciseId: "ex-1",
          recordType: "max_weight",
          value: 225,
          exercise: { name: "Bench Press" },
        },
        {
          id: "pr2",
          exerciseId: "ex-1",
          recordType: "estimated_1rm",
          value: 250,
          exercise: { name: "Bench Press" },
        },
      ])

      const service = createAnalyticsService(db)
      const result = await service.getAnalytics("user-1")

      expect(result.personalRecords).toHaveLength(1)
      expect(result.personalRecords[0].exerciseName).toBe("Bench Press")
      expect(result.personalRecords[0].records).toHaveLength(2)
    })
  })

  describe("getPersonalRecords", () => {
    it("returns PRs grouped by exercise", async () => {
      const db = mockDb()
      db.personalRecord.findMany.mockResolvedValue([
        {
          id: "pr1",
          exerciseId: "ex-1",
          recordType: "max_weight",
          value: 315,
          achievedAt: new Date(),
          exercise: { name: "Squat" },
        },
      ])

      const service = createAnalyticsService(db)
      const result = await service.getPersonalRecords("user-1")

      expect(result).toHaveLength(1)
      expect(result[0].exerciseName).toBe("Squat")
      expect(result[0].records[0].value).toBe(315)
    })

    it("returns empty array when no PRs exist", async () => {
      const db = mockDb()
      db.personalRecord.findMany.mockResolvedValue([])

      const service = createAnalyticsService(db)
      const result = await service.getPersonalRecords("user-1")

      expect(result).toEqual([])
    })
  })
})
