import { describe, it, expect, vi } from "vitest"
import { createCoachingService } from "../coaching.service"
import { NotFoundError } from "../../errors"

function mockDb() {
  return {
    coachClient: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    coachingInvite: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
  } as any
}

function mockDeps() {
  return {
    sendCoachingInviteEmail: vi.fn().mockResolvedValue(undefined),
  }
}

describe("coachingService", () => {
  describe("listClients", () => {
    it("lists accepted clients for coach", async () => {
      const db = mockDb()
      db.coachClient.findMany.mockResolvedValue([])

      const service = createCoachingService(db, mockDeps())
      await service.listClients("coach-1")

      expect(db.coachClient.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { coachId: "coach-1", status: "accepted" },
        }),
      )
    })
  })

  describe("acceptInvite", () => {
    it("accepts a pending invite", async () => {
      const db = mockDb()
      db.coachClient.findUnique.mockResolvedValue({
        id: "inv-1",
        clientId: "user-1",
        status: "pending",
      })
      db.coachClient.update.mockResolvedValue({})

      const service = createCoachingService(db, mockDeps())
      await service.acceptInvite("user-1", "inv-1")

      expect(db.coachClient.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "inv-1" },
          data: expect.objectContaining({ status: "accepted" }),
        }),
      )
    })

    it("throws NotFoundError for wrong user", async () => {
      const db = mockDb()
      db.coachClient.findUnique.mockResolvedValue({
        id: "inv-1",
        clientId: "other-user",
        status: "pending",
      })

      const service = createCoachingService(db, mockDeps())
      await expect(service.acceptInvite("user-1", "inv-1")).rejects.toThrow(
        NotFoundError,
      )
    })

    it("throws for already responded invite", async () => {
      const db = mockDb()
      db.coachClient.findUnique.mockResolvedValue({
        id: "inv-1",
        clientId: "user-1",
        status: "accepted",
      })

      const service = createCoachingService(db, mockDeps())
      await expect(service.acceptInvite("user-1", "inv-1")).rejects.toThrow(
        "Invite already responded to",
      )
    })
  })

  describe("inviteClient", () => {
    it("creates invite for existing user", async () => {
      const db = mockDb()
      const deps = mockDeps()
      db.user.findUnique
        .mockResolvedValueOnce({ name: "Coach", email: "coach@test.com" }) // coach lookup
        .mockResolvedValueOnce({ id: "client-1", email: "client@test.com" }) // client lookup
      db.coachClient.findUnique.mockResolvedValue(null) // no existing relationship
      db.coachClient.create.mockResolvedValue({ id: "inv-1" })

      const service = createCoachingService(db, deps)
      await service.inviteClient("coach-1", { email: "client@test.com" })

      expect(db.coachClient.create).toHaveBeenCalled()
      expect(deps.sendCoachingInviteEmail).toHaveBeenCalledWith(
        "client@test.com",
        "Coach",
        false,
      )
    })

    it("throws when inviting self", async () => {
      const db = mockDb()
      db.user.findUnique
        .mockResolvedValueOnce({ name: "Coach" })
        .mockResolvedValueOnce({ id: "coach-1" })

      const service = createCoachingService(db, mockDeps())
      await expect(
        service.inviteClient("coach-1", { email: "self@test.com" }),
      ).rejects.toThrow("You cannot invite yourself")
    })

    it("creates email invite for non-existing user", async () => {
      const db = mockDb()
      const deps = mockDeps()
      db.user.findUnique
        .mockResolvedValueOnce({ name: "Coach" })
        .mockResolvedValueOnce(null) // user doesn't exist
      db.coachingInvite.findFirst.mockResolvedValue(null)
      db.coachingInvite.create.mockResolvedValue({
        id: "einv-1",
        email: "new@test.com",
        token: "tok-123",
      })

      const service = createCoachingService(db, deps)
      await service.inviteClient("coach-1", { email: "new@test.com" })

      expect(db.coachingInvite.create).toHaveBeenCalled()
      expect(deps.sendCoachingInviteEmail).toHaveBeenCalledWith(
        "new@test.com",
        "Coach",
        true,
        "tok-123",
      )
    })
  })
})
