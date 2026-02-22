import { describe, it, expect, vi } from "vitest"
import { createExerciseService } from "../exercise.service"
import { NotFoundError } from "../../errors"

function mockDb() {
  return {
    exercise: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  } as any
}

describe("exerciseService", () => {
  describe("list", () => {
    it("returns exercises for user (library + custom)", async () => {
      const db = mockDb()
      db.exercise.findMany.mockResolvedValue([
        { id: "1", name: "Squat", category: "compound" },
        { id: "2", name: "Custom Press", category: "compound", userId: "user-1" },
      ])

      const service = createExerciseService(db)
      const result = await service.list("user-1", {})

      expect(db.exercise.findMany).toHaveBeenCalledWith({
        where: { OR: [{ userId: null }, { userId: "user-1" }] },
        orderBy: { name: "asc" },
      })
      expect(result).toHaveLength(2)
    })

    it("applies category filter", async () => {
      const db = mockDb()
      db.exercise.findMany.mockResolvedValue([])

      const service = createExerciseService(db)
      await service.list("user-1", { category: "compound" })

      expect(db.exercise.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ category: "compound" }),
        }),
      )
    })

    it("applies equipment filter", async () => {
      const db = mockDb()
      db.exercise.findMany.mockResolvedValue([])

      const service = createExerciseService(db)
      await service.list("user-1", { equipment: "barbell" })

      expect(db.exercise.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ equipment: "barbell" }),
        }),
      )
    })

    it("applies search filter", async () => {
      const db = mockDb()
      db.exercise.findMany.mockResolvedValue([])

      const service = createExerciseService(db)
      await service.list("user-1", { search: "bench" })

      expect(db.exercise.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            name: { contains: "bench", mode: "insensitive" },
          }),
        }),
      )
    })
  })

  describe("getById", () => {
    it("returns exercise when found", async () => {
      const db = mockDb()
      const exercise = { id: "1", name: "Squat" }
      db.exercise.findFirst.mockResolvedValue(exercise)

      const service = createExerciseService(db)
      const result = await service.getById("user-1", "1")

      expect(result).toEqual(exercise)
    })

    it("throws NotFoundError when exercise not found", async () => {
      const db = mockDb()
      db.exercise.findFirst.mockResolvedValue(null)

      const service = createExerciseService(db)
      await expect(service.getById("user-1", "missing")).rejects.toThrow(NotFoundError)
    })
  })

  describe("create", () => {
    it("creates custom exercise with userId", async () => {
      const db = mockDb()
      const created = { id: "new-1", name: "Hip Thrust", isCustom: true }
      db.exercise.create.mockResolvedValue(created)

      const service = createExerciseService(db)
      const result = await service.create("user-1", {
        name: "Hip Thrust",
        category: "compound",
        primaryMuscles: ["glutes"],
        secondaryMuscles: ["hamstrings"],
        equipment: "barbell",
        instructions: "Thrust hips upward",
        isBodyweight: false,
      })

      expect(db.exercise.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          name: "Hip Thrust",
          category: "compound",
          isCustom: true,
          primaryMuscles: JSON.stringify(["glutes"]),
          secondaryMuscles: JSON.stringify(["hamstrings"]),
        }),
      })
      expect(result).toEqual(created)
    })
  })

  describe("update", () => {
    it("updates existing custom exercise", async () => {
      const db = mockDb()
      db.exercise.findFirst.mockResolvedValue({ id: "1", userId: "user-1" })
      db.exercise.update.mockResolvedValue({ id: "1", name: "Updated" })

      const service = createExerciseService(db)
      await service.update("user-1", "1", { name: "Updated" })

      expect(db.exercise.update).toHaveBeenCalledWith({
        where: { id: "1" },
        data: { name: "Updated" },
      })
    })

    it("throws NotFoundError for non-owned exercise", async () => {
      const db = mockDb()
      db.exercise.findFirst.mockResolvedValue(null)

      const service = createExerciseService(db)
      await expect(
        service.update("user-1", "library-exercise", { name: "Hack" }),
      ).rejects.toThrow(NotFoundError)
    })
  })

  describe("delete", () => {
    it("deletes owned exercise", async () => {
      const db = mockDb()
      db.exercise.findFirst.mockResolvedValue({ id: "1", userId: "user-1" })

      const service = createExerciseService(db)
      await service.delete("user-1", "1")

      expect(db.exercise.delete).toHaveBeenCalledWith({ where: { id: "1" } })
    })

    it("throws NotFoundError for non-owned exercise", async () => {
      const db = mockDb()
      db.exercise.findFirst.mockResolvedValue(null)

      const service = createExerciseService(db)
      await expect(service.delete("user-1", "missing")).rejects.toThrow(NotFoundError)
    })
  })
})
