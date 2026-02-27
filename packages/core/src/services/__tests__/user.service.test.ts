import { describe, it, expect, vi, beforeEach } from "vitest"
import { createUserService } from "../user.service"
import { NotFoundError } from "../../errors"
import { createTestDatabase } from "../../db/__tests__/test-helpers"
import { runMigrationsAsync } from "../../db/migrations"
import type { AsyncDatabase } from "../../db/async-database"

let db: AsyncDatabase

function mockDeps() {
  return {
    compare: vi.fn(),
    hash: vi.fn(),
  }
}

beforeEach(async () => {
  db = createTestDatabase()
  await runMigrationsAsync(db)
  await db.execute("INSERT INTO users (id, name, unit_system) VALUES (?, ?, ?)", ["u1", "Test User", "imperial"])
})

describe("userService", () => {
  describe("getSettings", () => {
    it("returns user settings", async () => {
      const service = createUserService(db, mockDeps())
      const result = await service.getSettings("u1")
      expect(result.name).toBe("Test User")
      expect(result.unitSystem).toBe("imperial")
    })

    it("throws NotFoundError for missing user", async () => {
      const service = createUserService(db, mockDeps())
      await expect(service.getSettings("missing")).rejects.toThrow(NotFoundError)
    })
  })

  describe("updateSettings", () => {
    it("updates user settings", async () => {
      const service = createUserService(db, mockDeps())
      const result = await service.updateSettings("u1", { unitSystem: "metric" })
      expect(result.unitSystem).toBe("metric")
    })
  })

  describe("changePassword", () => {
    it("changes password when current is correct", async () => {
      // Add hashed_password column for this test
      await db.execute("ALTER TABLE users ADD COLUMN hashed_password TEXT")
      await db.execute("UPDATE users SET hashed_password = ? WHERE id = ?", ["hashed-old", "u1"])

      const deps = mockDeps()
      deps.compare.mockResolvedValue(true)
      deps.hash.mockResolvedValue("hashed-new")

      const service = createUserService(db, deps)
      await service.changePassword("u1", {
        currentPassword: "oldpass",
        newPassword: "newpass123",
      })

      expect(deps.compare).toHaveBeenCalledWith("oldpass", "hashed-old")
      expect(deps.hash).toHaveBeenCalledWith("newpass123", 12)

      const row = await db.queryFirst<{ hashed_password: string }>(
        "SELECT hashed_password FROM users WHERE id = ?",
        ["u1"]
      )
      expect(row!.hashed_password).toBe("hashed-new")
    })

    it("throws when current password is incorrect", async () => {
      await db.execute("ALTER TABLE users ADD COLUMN hashed_password TEXT")
      await db.execute("UPDATE users SET hashed_password = ? WHERE id = ?", ["hashed", "u1"])

      const deps = mockDeps()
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
      await db.execute("ALTER TABLE users ADD COLUMN hashed_password TEXT")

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
      await db.execute("UPDATE users SET is_coach = 1 WHERE id = ?", ["u1"])
      await db.execute("INSERT INTO users (id, name) VALUES (?, ?)", ["coach-1", "Coach"])
      await db.execute(
        "INSERT INTO coach_clients (id, coach_id, client_id, status) VALUES (?, ?, ?, 'accepted')",
        ["cc-1", "coach-1", "u1"]
      )
      await db.execute("INSERT INTO users (id, name) VALUES (?, ?)", ["coach-2", "Coach 2"])
      await db.execute(
        "INSERT INTO coach_clients (id, coach_id, client_id, status) VALUES (?, ?, ?, 'pending')",
        ["cc-2", "coach-2", "u1"]
      )

      const service = createUserService(db, mockDeps())
      const result = await service.getRoles("u1")

      expect(result).toEqual({
        isCoach: true,
        isClient: true,
        pendingInvites: 1,
      })
    })

    it("returns defaults when user has no roles", async () => {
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
