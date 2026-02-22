import { describe, it, expect, vi, beforeEach } from "vitest"
import { createWorkoutService } from "../workout.service"
import { NotFoundError } from "../../errors"

function mockDb() {
  return {
    workout: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    workoutExercise: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    workoutSet: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    exercise: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
    },
    personalRecord: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    $transaction: vi.fn((operations: any[]) => Promise.all(operations)),
  } as any
}

describe("workoutService", () => {
  describe("list", () => {
    it("excludes templates by default", async () => {
      const db = mockDb()
      db.workout.findMany.mockResolvedValue([])

      const service = createWorkoutService(db)
      await service.list("user-1", {})

      expect(db.workout.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: "user-1", status: { not: "template" } },
        }),
      )
    })

    it("filters by status when provided", async () => {
      const db = mockDb()
      db.workout.findMany.mockResolvedValue([])

      const service = createWorkoutService(db)
      await service.list("user-1", { status: "completed" })

      expect(db.workout.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: "user-1", status: "completed" },
        }),
      )
    })

    it("applies date range filters", async () => {
      const db = mockDb()
      db.workout.findMany.mockResolvedValue([])

      const service = createWorkoutService(db)
      await service.list("user-1", { from: "2026-01-01", to: "2026-02-01" })

      expect(db.workout.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            startedAt: {
              gte: new Date("2026-01-01"),
              lte: new Date("2026-02-01"),
            },
          }),
        }),
      )
    })
  })

  describe("getById", () => {
    it("returns workout when found", async () => {
      const db = mockDb()
      const workout = { id: "w1", name: "Push Day" }
      db.workout.findFirst.mockResolvedValue(workout)

      const service = createWorkoutService(db)
      const result = await service.getById("user-1", "w1")
      expect(result).toEqual(workout)
    })

    it("throws NotFoundError when not found", async () => {
      const db = mockDb()
      db.workout.findFirst.mockResolvedValue(null)

      const service = createWorkoutService(db)
      await expect(service.getById("user-1", "missing")).rejects.toThrow(NotFoundError)
    })
  })

  describe("create", () => {
    it("creates empty workout with in_progress status", async () => {
      const db = mockDb()
      const created = { id: "w1", name: "Workout", status: "in_progress" }
      db.workout.create.mockResolvedValue(created)

      const service = createWorkoutService(db)
      const result = await service.create("user-1", {})

      expect(db.workout.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            name: "Workout",
            status: "in_progress",
            user: { connect: { id: "user-1" } },
          }),
        }),
      )
      expect(result).toEqual(created)
    })

    it("creates workout from source workout", async () => {
      const db = mockDb()
      const source = {
        id: "source-1",
        name: "Push Day Template",
        description: "Chest/Triceps",
        exercises: [
          {
            exerciseId: "ex-1",
            order: 0,
            supersetGroup: null,
            notes: "",
            restSeconds: 90,
            sets: [{ setNumber: 1, setType: "working", weight: 135, isBodyweight: false }],
          },
        ],
      }
      db.workout.findFirst.mockResolvedValue(source)
      db.workout.create.mockResolvedValue({ id: "w1", sourceWorkoutId: "source-1" })
      db.workout.update.mockResolvedValue({})

      const service = createWorkoutService(db)
      await service.create("user-1", { sourceWorkoutId: "source-1" })

      expect(db.workout.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            sourceWorkoutId: "source-1",
            exercises: expect.objectContaining({ create: expect.any(Array) }),
          }),
        }),
      )
      // Should update lastUsedAt on source
      expect(db.workout.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "source-1" },
          data: { lastUsedAt: expect.any(Date) },
        }),
      )
    })

    it("throws NotFoundError for missing source workout", async () => {
      const db = mockDb()
      db.workout.findFirst.mockResolvedValue(null)

      const service = createWorkoutService(db)
      await expect(
        service.create("user-1", { sourceWorkoutId: "missing" }),
      ).rejects.toThrow(NotFoundError)
    })

    it("creates workout with exercises array", async () => {
      const db = mockDb()
      db.workout.create.mockResolvedValue({ id: "w1" })

      const service = createWorkoutService(db)
      await service.create("user-1", {
        name: "Custom",
        exercises: [
          { exerciseId: "ex-1", order: 0, sets: [{ setNumber: 1, weight: 100, reps: 10 }] },
        ],
      })

      expect(db.workout.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            name: "Custom",
            exercises: expect.objectContaining({ create: expect.any(Array) }),
          }),
        }),
      )
    })

    it("creates template when status is template", async () => {
      const db = mockDb()
      db.workout.create.mockResolvedValue({ id: "w1", status: "template" })

      const service = createWorkoutService(db)
      await service.create("user-1", { name: "PPL Push", status: "template" })

      expect(db.workout.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "template",
            startedAt: undefined,
          }),
        }),
      )
    })
  })

  describe("update — completion with PR detection", () => {
    it("calculates duration on completion", async () => {
      const db = mockDb()
      const startedAt = new Date("2026-01-01T10:00:00Z")
      db.workout.findFirst
        .mockResolvedValueOnce({ id: "w1", status: "in_progress", startedAt })
        .mockResolvedValueOnce({ id: "w1", exercises: [] }) // checkPersonalRecords lookup
      db.workout.update.mockResolvedValue({ id: "w1", status: "completed" })

      const service = createWorkoutService(db)
      const completedAt = "2026-01-01T11:00:00Z"
      await service.update("user-1", "w1", {
        status: "completed",
        completedAt,
      })

      expect(db.workout.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "completed",
            completedAt: new Date(completedAt),
            durationSec: 3600,
          }),
        }),
      )
    })

    it("detects max_weight PR on completion", async () => {
      const db = mockDb()
      db.workout.findFirst
        .mockResolvedValueOnce({ id: "w1", status: "in_progress", startedAt: new Date() })
        .mockResolvedValueOnce({
          id: "w1",
          exercises: [
            {
              exerciseId: "ex-1",
              exercise: { id: "ex-1" },
              sets: [{ completed: true, weight: 225, reps: 5 }],
            },
          ],
        })
      db.workout.update.mockResolvedValue({ id: "w1", status: "completed" })
      db.personalRecord.findFirst.mockResolvedValue(null) // no existing PRs
      db.personalRecord.create.mockResolvedValue({})

      const service = createWorkoutService(db)
      await service.update("user-1", "w1", { status: "completed" })

      // Should create 3 PRs: max_weight, estimated_1rm, max_volume
      expect(db.personalRecord.create).toHaveBeenCalledTimes(3)

      const calls = db.personalRecord.create.mock.calls
      const recordTypes = calls.map((c: any) => c[0].data.recordType)
      expect(recordTypes).toContain("max_weight")
      expect(recordTypes).toContain("estimated_1rm")
      expect(recordTypes).toContain("max_volume")
    })

    it("skips PR detection for incomplete sets", async () => {
      const db = mockDb()
      db.workout.findFirst
        .mockResolvedValueOnce({ id: "w1", status: "in_progress", startedAt: new Date() })
        .mockResolvedValueOnce({
          id: "w1",
          exercises: [
            {
              exerciseId: "ex-1",
              sets: [{ completed: false, weight: 225, reps: 5 }],
            },
          ],
        })
      db.workout.update.mockResolvedValue({})

      const service = createWorkoutService(db)
      await service.update("user-1", "w1", { status: "completed" })

      expect(db.personalRecord.create).not.toHaveBeenCalled()
    })

    it("does not create PR if existing value is higher", async () => {
      const db = mockDb()
      db.workout.findFirst
        .mockResolvedValueOnce({ id: "w1", status: "in_progress", startedAt: new Date() })
        .mockResolvedValueOnce({
          id: "w1",
          exercises: [
            {
              exerciseId: "ex-1",
              sets: [{ completed: true, weight: 100, reps: 5 }],
            },
          ],
        })
      db.workout.update.mockResolvedValue({})
      // Existing PRs are all higher
      db.personalRecord.findFirst.mockResolvedValue({ value: 500 })

      const service = createWorkoutService(db)
      await service.update("user-1", "w1", { status: "completed" })

      expect(db.personalRecord.create).not.toHaveBeenCalled()
    })
  })

  describe("update — general", () => {
    it("throws NotFoundError for non-owned workout", async () => {
      const db = mockDb()
      db.workout.findFirst.mockResolvedValue(null)

      const service = createWorkoutService(db)
      await expect(
        service.update("user-1", "missing", { name: "Updated" }),
      ).rejects.toThrow(NotFoundError)
    })
  })

  describe("delete", () => {
    it("deletes owned workout", async () => {
      const db = mockDb()
      db.workout.findFirst.mockResolvedValue({ id: "w1" })

      const service = createWorkoutService(db)
      await service.delete("user-1", "w1")

      expect(db.workout.delete).toHaveBeenCalledWith({ where: { id: "w1" } })
    })

    it("throws NotFoundError for non-owned workout", async () => {
      const db = mockDb()
      db.workout.findFirst.mockResolvedValue(null)

      const service = createWorkoutService(db)
      await expect(service.delete("user-1", "missing")).rejects.toThrow(NotFoundError)
    })
  })

  describe("addExercise", () => {
    it("adds exercise with auto-generated sets", async () => {
      const db = mockDb()
      db.workout.findFirst.mockResolvedValue({ id: "w1", exercises: [{ order: 0 }] })
      db.exercise.findFirst.mockResolvedValue({ id: "ex-1", isBodyweight: false })
      db.workoutExercise.create.mockResolvedValue({ id: "we-1" })

      const service = createWorkoutService(db)
      await service.addExercise("user-1", "w1", { exerciseId: "ex-1" })

      expect(db.workoutExercise.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            order: 1, // maxOrder (0) + 1
            sets: expect.objectContaining({
              create: expect.arrayContaining([
                expect.objectContaining({ setNumber: 1, setType: "working" }),
                expect.objectContaining({ setNumber: 2, setType: "working" }),
                expect.objectContaining({ setNumber: 3, setType: "working" }),
              ]),
            }),
          }),
        }),
      )
    })

    it("throws NotFoundError for non-owned workout", async () => {
      const db = mockDb()
      db.workout.findFirst.mockResolvedValue(null)

      const service = createWorkoutService(db)
      await expect(
        service.addExercise("user-1", "missing", { exerciseId: "ex-1" }),
      ).rejects.toThrow(NotFoundError)
    })

    it("throws NotFoundError for non-existent exercise", async () => {
      const db = mockDb()
      db.workout.findFirst.mockResolvedValue({ id: "w1", exercises: [] })
      db.exercise.findFirst.mockResolvedValue(null)

      const service = createWorkoutService(db)
      await expect(
        service.addExercise("user-1", "w1", { exerciseId: "missing" }),
      ).rejects.toThrow(NotFoundError)
    })
  })

  describe("addSet", () => {
    it("creates set with auto-incremented setNumber", async () => {
      const db = mockDb()
      db.workout.findFirst.mockResolvedValue({ id: "w1" })
      db.workoutExercise.findFirst.mockResolvedValue({
        id: "we-1",
        sets: [{ setNumber: 1 }, { setNumber: 2 }],
      })
      db.workoutSet.create.mockResolvedValue({ id: "s1" })

      const service = createWorkoutService(db)
      await service.addSet("user-1", "w1", "we-1", { weight: 135, reps: 10 })

      expect(db.workoutSet.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            setNumber: 3,
            weight: 135,
            reps: 10,
            completed: false,
          }),
        }),
      )
    })
  })

  describe("updateSet", () => {
    it("marks set as completed with timestamp", async () => {
      const db = mockDb()
      db.workout.findFirst.mockResolvedValue({ id: "w1" })
      db.workoutExercise.findFirst.mockResolvedValue({ id: "we-1" })
      db.workoutSet.findFirst.mockResolvedValue({ id: "s1" })
      db.workoutSet.update.mockResolvedValue({ id: "s1", completed: true })

      const service = createWorkoutService(db)
      await service.updateSet("user-1", "w1", "we-1", "s1", { completed: true })

      expect(db.workoutSet.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            completed: true,
            completedAt: expect.any(Date),
          }),
        }),
      )
    })

    it("throws NotFoundError for missing set", async () => {
      const db = mockDb()
      db.workout.findFirst.mockResolvedValue({ id: "w1" })
      db.workoutExercise.findFirst.mockResolvedValue({ id: "we-1" })
      db.workoutSet.findFirst.mockResolvedValue(null)

      const service = createWorkoutService(db)
      await expect(
        service.updateSet("user-1", "w1", "we-1", "missing", { weight: 100 }),
      ).rejects.toThrow(NotFoundError)
    })
  })

  describe("deleteSet", () => {
    it("deletes existing set", async () => {
      const db = mockDb()
      db.workout.findFirst.mockResolvedValue({ id: "w1" })
      db.workoutExercise.findFirst.mockResolvedValue({ id: "we-1" })
      db.workoutSet.findFirst.mockResolvedValue({ id: "s1" })

      const service = createWorkoutService(db)
      await service.deleteSet("user-1", "w1", "we-1", "s1")

      expect(db.workoutSet.delete).toHaveBeenCalledWith({ where: { id: "s1" } })
    })
  })

  describe("getPreviousSets", () => {
    it("returns previous workout sets for exercise", async () => {
      const db = mockDb()
      db.workoutExercise.findFirst.mockResolvedValue({
        sets: [
          { setNumber: 1, weight: 135, reps: 10, rpe: 7 },
          { setNumber: 2, weight: 135, reps: 8, rpe: 8 },
        ],
      })

      const service = createWorkoutService(db)
      const result = await service.getPreviousSets("user-1", { exerciseId: "ex-1" })

      expect(result).toEqual([
        { setNumber: 1, weight: 135, reps: 10, rpe: 7 },
        { setNumber: 2, weight: 135, reps: 8, rpe: 8 },
      ])
    })

    it("returns empty array when no previous workout exists", async () => {
      const db = mockDb()
      db.workoutExercise.findFirst.mockResolvedValue(null)

      const service = createWorkoutService(db)
      const result = await service.getPreviousSets("user-1", { exerciseId: "ex-1" })

      expect(result).toEqual([])
    })
  })
})
