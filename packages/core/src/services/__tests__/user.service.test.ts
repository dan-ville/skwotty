import { describe, it, expect, vi } from "vitest"
import { createUserService } from "../user.service"
import { NotFoundError } from "../../errors"

function mockDb() {
  return {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    coachClient: {
      count: vi.fn(),
    },
  } as any
}

function mockDeps() {
  return {
    compare: vi.fn(),
    hash: vi.fn(),
  }
}

describe("userService", () => {
  describe("getSettings", () => {
    it("returns user settings", async () => {
      const db = mockDb()
      const user = { id: "u1", name: "Test", unitSystem: "imperial" }
      db.user.findUnique.mockResolvedValue(user)

      const service = createUserService(db, mockDeps())
      const result = await service.getSettings("u1")
      expect(result).toEqual(user)
    })

    it("throws NotFoundError for missing user", async () => {
      const db = mockDb()
      db.user.findUnique.mockResolvedValue(null)

      const service = createUserService(db, mockDeps())
      await expect(service.getSettings("missing")).rejects.toThrow(NotFoundError)
    })
  })

  describe("updateSettings", () => {
    it("updates user settings", async () => {
      const db = mockDb()
      db.user.update.mockResolvedValue({ unitSystem: "metric" })

      const service = createUserService(db, mockDeps())
      await service.updateSettings("u1", { unitSystem: "metric" })

      expect(db.user.update).toHaveBeenCalledWith({
        where: { id: "u1" },
        data: { unitSystem: "metric" },
        select: expect.any(Object),
      })
    })
  })

  describe("changePassword", () => {
    it("changes password when current is correct", async () => {
      const db = mockDb()
      const deps = mockDeps()
      db.user.findUnique.mockResolvedValue({ hashedPassword: "hashed-old" })
      deps.compare.mockResolvedValue(true)
      deps.hash.mockResolvedValue("hashed-new")

      const service = createUserService(db, deps)
      await service.changePassword("u1", {
        currentPassword: "oldpass",
        newPassword: "newpass123",
      })

      expect(deps.compare).toHaveBeenCalledWith("oldpass", "hashed-old")
      expect(deps.hash).toHaveBeenCalledWith("newpass123", 12)
      expect(db.user.update).toHaveBeenCalledWith({
        where: { id: "u1" },
        data: { hashedPassword: "hashed-new" },
      })
    })

    it("throws when current password is incorrect", async () => {
      const db = mockDb()
      const deps = mockDeps()
      db.user.findUnique.mockResolvedValue({ hashedPassword: "hashed" })
      deps.compare.mockResolvedValue(false)

      const service = createUserService(db, deps)
      await expect(
        service.changePassword("u1", {
          currentPassword: "wrong",
          newPassword: "newpass123",
        }),
      ).rejects.toThrow("Current password is incorrect")
    })

    it("throws NotFoundError for missing user", async () => {
      const db = mockDb()
      db.user.findUnique.mockResolvedValue(null)

      const service = createUserService(db, mockDeps())
      await expect(
        service.changePassword("missing", {
          currentPassword: "old",
          newPassword: "new123",
        }),
      ).rejects.toThrow(NotFoundError)
    })
  })

  describe("getRoles", () => {
    it("returns user roles", async () => {
      const db = mockDb()
      db.user.findUnique.mockResolvedValue({ isCoach: true })
      db.coachClient.count
        .mockResolvedValueOnce(2) // clientCount
        .mockResolvedValueOnce(1) // pendingInvites

      const service = createUserService(db, mockDeps())
      const result = await service.getRoles("u1")

      expect(result).toEqual({
        isCoach: true,
        isClient: true,
        pendingInvites: 1,
      })
    })

    it("returns defaults when user has no roles", async () => {
      const db = mockDb()
      db.user.findUnique.mockResolvedValue({ isCoach: false })
      db.coachClient.count.mockResolvedValue(0)

      const service = createUserService(db, mockDeps())
      const result = await service.getRoles("u1")

      expect(result).toEqual({
        isCoach: false,
        isClient: false,
        pendingInvites: 0,
      })
    })
  })
})
