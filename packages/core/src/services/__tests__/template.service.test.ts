import { describe, it, expect, vi } from "vitest"
import { createTemplateService } from "../template.service"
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
      deleteMany: vi.fn(),
    },
  } as any
}

describe("templateService", () => {
  describe("list", () => {
    it("lists only templates for user", async () => {
      const db = mockDb()
      db.workout.findMany.mockResolvedValue([])

      const service = createTemplateService(db)
      await service.list("user-1")

      expect(db.workout.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: "user-1", status: "template" },
          orderBy: { name: "asc" },
        }),
      )
    })
  })

  describe("getById", () => {
    it("returns template when found", async () => {
      const db = mockDb()
      db.workout.findFirst.mockResolvedValue({ id: "t1", status: "template" })

      const service = createTemplateService(db)
      const result = await service.getById("user-1", "t1")
      expect(result.id).toBe("t1")
    })

    it("throws NotFoundError when not found", async () => {
      const db = mockDb()
      db.workout.findFirst.mockResolvedValue(null)

      const service = createTemplateService(db)
      await expect(service.getById("user-1", "missing")).rejects.toThrow(NotFoundError)
    })
  })

  describe("create", () => {
    it("creates template with status 'template'", async () => {
      const db = mockDb()
      db.workout.create.mockResolvedValue({ id: "t1", status: "template" })

      const service = createTemplateService(db)
      await service.create("user-1", {
        name: "PPL Push",
        description: "Chest and triceps",
        exercises: [],
      })

      expect(db.workout.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            name: "PPL Push",
            status: "template",
          }),
        }),
      )
    })

    it("creates default sets when exercises have no sets", async () => {
      const db = mockDb()
      db.workout.create.mockResolvedValue({ id: "t1" })

      const service = createTemplateService(db)
      await service.create("user-1", {
        name: "Test",
        description: "",
        exercises: [{ exerciseId: "ex-1", order: 0 }],
      })

      const createCall = db.workout.create.mock.calls[0][0]
      const exerciseCreate = createCall.data.exercises.create[0]
      // Should create 3 default sets when none provided
      expect(exerciseCreate.sets.create).toHaveLength(3)
    })
  })

  describe("update", () => {
    it("replaces exercises when provided", async () => {
      const db = mockDb()
      db.workout.findFirst.mockResolvedValue({ id: "t1", status: "template" })
      db.workout.update.mockResolvedValue({ id: "t1" })

      const service = createTemplateService(db)
      await service.update("user-1", "t1", {
        exercises: [{ exerciseId: "ex-2", order: 0 }],
      })

      // Should delete old exercises first
      expect(db.workoutExercise.deleteMany).toHaveBeenCalledWith({
        where: { workoutId: "t1" },
      })
    })

    it("throws NotFoundError for non-owned template", async () => {
      const db = mockDb()
      db.workout.findFirst.mockResolvedValue(null)

      const service = createTemplateService(db)
      await expect(
        service.update("user-1", "missing", { name: "Updated" }),
      ).rejects.toThrow(NotFoundError)
    })
  })

  describe("delete", () => {
    it("deletes owned template", async () => {
      const db = mockDb()
      db.workout.findFirst.mockResolvedValue({ id: "t1", status: "template" })

      const service = createTemplateService(db)
      await service.delete("user-1", "t1")

      expect(db.workout.delete).toHaveBeenCalledWith({ where: { id: "t1" } })
    })
  })
})
