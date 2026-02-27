import { describe, it, expect, vi, beforeEach } from "vitest"
import { createCoachingService } from "../coaching.service"
import { NotFoundError } from "../../errors"
import { createTestDatabase } from "../../db/__tests__/test-helpers"
import { runMigrationsAsync } from "../../db/migrations"
import type { AsyncDatabase } from "../../db/async-database"

let db: AsyncDatabase

function mockDeps() {
  return {
    sendCoachingInviteEmail: vi.fn().mockResolvedValue(undefined),
  }
}

beforeEach(async () => {
  db = createTestDatabase()
  await runMigrationsAsync(db)
  // Add email column for coaching tests (not in base schema)
  await db.execute("ALTER TABLE users ADD COLUMN email TEXT")
  await db.execute("INSERT INTO users (id, name, email) VALUES (?, ?, ?)", ["coach-1", "Coach", "coach@test.com"])
  await db.execute("INSERT INTO users (id, name, email) VALUES (?, ?, ?)", ["client-1", "Client", "client@test.com"])
})

describe("coachingService", () => {
  describe("listClients", () => {
    it("lists accepted clients for coach", async () => {
      await db.execute(
        "INSERT INTO coach_clients (id, coach_id, client_id, status, accepted_at) VALUES (?, ?, ?, 'accepted', datetime('now'))",
        ["cc-1", "coach-1", "client-1"]
      )

      const service = createCoachingService(db, mockDeps())
      const result = await service.listClients("coach-1")

      expect(result.length).toBe(1)
      expect(result[0].client!.email).toBe("client@test.com")
    })
  })

  describe("acceptInvite", () => {
    it("accepts a pending invite", async () => {
      await db.execute(
        "INSERT INTO coach_clients (id, coach_id, client_id, status) VALUES (?, ?, ?, 'pending')",
        ["inv-1", "coach-1", "client-1"]
      )

      const service = createCoachingService(db, mockDeps())
      const result = await service.acceptInvite("client-1", "inv-1")

      expect(result.status).toBe("accepted")
      expect(result.acceptedAt).not.toBeNull()
    })

    it("throws NotFoundError for wrong user", async () => {
      await db.execute(
        "INSERT INTO coach_clients (id, coach_id, client_id, status) VALUES (?, ?, ?, 'pending')",
        ["inv-1", "coach-1", "client-1"]
      )

      const service = createCoachingService(db, mockDeps())
      await expect(service.acceptInvite("coach-1", "inv-1")).rejects.toThrow(NotFoundError)
    })

    it("throws for already responded invite", async () => {
      await db.execute(
        "INSERT INTO coach_clients (id, coach_id, client_id, status, accepted_at) VALUES (?, ?, ?, 'accepted', datetime('now'))",
        ["inv-1", "coach-1", "client-1"]
      )

      const service = createCoachingService(db, mockDeps())
      await expect(service.acceptInvite("client-1", "inv-1")).rejects.toThrow(
        "Invite already responded to",
      )
    })
  })

  describe("inviteClient", () => {
    it("creates invite for existing user", async () => {
      const deps = mockDeps()
      const service = createCoachingService(db, deps)
      const result = await service.inviteClient("coach-1", { email: "client@test.com" })

      expect(result).toBeDefined()
      expect(deps.sendCoachingInviteEmail).toHaveBeenCalledWith(
        "client@test.com",
        "Coach",
        false,
      )
    })

    it("throws when inviting self", async () => {
      const service = createCoachingService(db, mockDeps())
      await expect(
        service.inviteClient("coach-1", { email: "coach@test.com" }),
      ).rejects.toThrow("You cannot invite yourself")
    })

    it("creates email invite for non-existing user", async () => {
      const deps = mockDeps()
      const service = createCoachingService(db, deps)
      const result = await service.inviteClient("coach-1", { email: "new@test.com" })

      expect(result.type).toBe("email_invite")
      expect(deps.sendCoachingInviteEmail).toHaveBeenCalledWith(
        "new@test.com",
        "Coach",
        true,
        expect.any(String),
      )
    })
  })
})
