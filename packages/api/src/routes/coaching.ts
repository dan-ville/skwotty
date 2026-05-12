import { Hono } from "hono"
import { and, desc, eq, gte, inArray, isNull, lte, ne, or, sql } from "drizzle-orm"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import {
  workouts,
  workoutExercises,
  workoutSets,
  programs,
  programWorkouts,
  coachClients,
  coachingInvites,
  users,
  personalRecords,
  exercises,
} from "../db/schema"
import { success, error, noContent } from "../lib/response"
import {
  createInviteDto,
  updateProgramDto,
  expandProgramDto,
  createProgramWorkoutDto,
  updateProgramWorkoutDto,
  copyProgramWorkoutDto,
} from "@skwotty/core"
import { generateInviteToken } from "../lib/invite-token"
import { sendInviteEmail } from "../lib/email"
import {
  computeWeeklyCompletion,
  computeAdherence,
  computePRsThisMonth,
  computeAvgRpe,
} from "../lib/coaching-kpis"
import { computeDeviation } from "../lib/coaching-deviation"

// Auth-guarded coaching routes — mounted under /v1/coaching after authMiddleware.
export const coachingRoutes = new Hono<AppEnv>()

// Public coaching routes — mounted under /v1/coaching-public BEFORE authMiddleware.
// Currently just the invite landing lookup so the SPA can render coach name pre-signin.
export const coachingPublicRoutes = new Hono<AppEnv>()

function appPublicUrl(env: { APP_PUBLIC_URL?: string }): string {
  return env.APP_PUBLIC_URL ?? "https://app.skwotty.com"
}

// ── Invites ──

coachingRoutes.post("/invites", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = createInviteDto.parse(body)

  const [coach] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  if (!coach) return error(c, "not_found", "User not found", 404)

  const token = generateInviteToken()
  const now = new Date()
  const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
  const invite = {
    id: crypto.randomUUID(),
    coachId: userId,
    email: input.email.toLowerCase(),
    token,
    message: input.message,
    expiresAt,
    claimedAt: null,
    claimedByUserId: null,
    createdAt: now,
  }
  await db.insert(coachingInvites).values(invite)

  const link = `${appPublicUrl(c.env)}/coaching/invite/${token}`

  await sendInviteEmail({
    to: invite.email,
    coachName: coach.name ?? coach.email,
    coachEmail: coach.email,
    inviteLink: link,
    message: input.message,
  })

  return success(c, { invite, link }, 201)
})

coachingRoutes.delete("/invites/:id", async (c) => {
  const userId = c.get("userId")
  const id = c.req.param("id")
  const db = createDb(c.env.DATABASE_URL)

  const [invite] = await db.select().from(coachingInvites).where(eq(coachingInvites.id, id)).limit(1)
  if (!invite) return error(c, "not_found", "Invite not found", 404)
  if (invite.coachId !== userId) return error(c, "forbidden", "Forbidden", 403)
  if (invite.claimedAt) return error(c, "already_claimed", "Cannot cancel a claimed invite", 400)

  await db.delete(coachingInvites).where(eq(coachingInvites.id, id))
  return noContent(c)
})

// Public invite landing lookup — no auth required.
coachingPublicRoutes.get("/invites/:token", async (c) => {
  const token = c.req.param("token")
  const db = createDb(c.env.DATABASE_URL)

  const [invite] = await db.select().from(coachingInvites).where(eq(coachingInvites.token, token)).limit(1)
  if (!invite) return error(c, "not_found", "Invite not found", 404)
  if (invite.expiresAt < new Date()) return error(c, "expired", "Invite has expired", 410)
  if (invite.claimedAt) return error(c, "already_claimed", "Invite already claimed", 410)

  const [coach] = await db.select({
    id: users.id,
    email: users.email,
    name: users.name,
  }).from(users).where(eq(users.id, invite.coachId)).limit(1)
  if (!coach) return error(c, "not_found", "Coach not found", 404)

  return success(c, {
    invite: { token: invite.token, email: invite.email, message: invite.message, expiresAt: invite.expiresAt },
    coach,
  })
})

// List invites: coach-side = invites I sent; client-side = unclaimed invites for my email
coachingRoutes.get("/invites", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)

  const sent = await db
    .select()
    .from(coachingInvites)
    .where(eq(coachingInvites.coachId, userId))
    .orderBy(desc(coachingInvites.createdAt))

  const [me] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1)
  const received = me
    ? await db
        .select()
        .from(coachingInvites)
        .where(and(
          eq(coachingInvites.email, me.email.toLowerCase()),
          isNull(coachingInvites.claimedAt),
        ))
        .orderBy(desc(coachingInvites.createdAt))
    : []

  return success(c, { sent, received })
})

// Resend an invite — re-fires the email stub with the same token/link.
coachingRoutes.post("/invites/:id/resend", async (c) => {
  const userId = c.get("userId")
  const id = c.req.param("id")
  const db = createDb(c.env.DATABASE_URL)

  const [invite] = await db.select().from(coachingInvites).where(eq(coachingInvites.id, id)).limit(1)
  if (!invite) return error(c, "not_found", "Invite not found", 404)
  if (invite.coachId !== userId) return error(c, "forbidden", "Forbidden", 403)
  if (invite.claimedAt) return error(c, "already_claimed", "Invite already claimed", 400)

  const [coach] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  if (!coach) return error(c, "not_found", "Coach not found", 404)

  const link = `${appPublicUrl(c.env)}/coaching/invite/${invite.token}`
  await sendInviteEmail({
    to: invite.email,
    coachName: coach.name ?? coach.email,
    coachEmail: coach.email,
    inviteLink: link,
    message: invite.message,
  })

  return success(c, { invite, link })
})

// Claim an invite — the authenticated user becomes the client of the coach who issued it.
coachingRoutes.post("/invites/:token/claim", async (c) => {
  const userId = c.get("userId")
  const token = c.req.param("token")
  const db = createDb(c.env.DATABASE_URL)

  const [invite] = await db.select().from(coachingInvites).where(eq(coachingInvites.token, token)).limit(1)
  if (!invite) return error(c, "not_found", "Invite not found", 404)
  if (invite.expiresAt < new Date()) return error(c, "expired", "Invite has expired", 410)
  if (invite.claimedAt) return error(c, "already_claimed", "Invite already claimed", 410)
  if (invite.coachId === userId) return error(c, "invalid", "Cannot claim your own invite", 400)

  // Check that this pair doesn't already have an active relationship
  const [existing] = await db.select().from(coachClients).where(and(
    eq(coachClients.coachId, invite.coachId),
    eq(coachClients.clientId, userId),
    or(eq(coachClients.status, "active"), eq(coachClients.status, "paused")),
  )).limit(1)
  if (existing) return error(c, "conflict", "You already have an active coaching relationship with this coach", 409)

  const now = new Date()
  const coachClientId = crypto.randomUUID()
  const programId = crypto.randomUUID()

  // Best-effort sequence: insert coach_client, insert program, mark invite claimed.
  // Neon HTTP driver does not support multi-statement transactions in a single request.
  await db.insert(coachClients).values({
    id: coachClientId,
    coachId: invite.coachId,
    clientId: userId,
    status: "active",
    acceptedAt: now,
    createdAt: now,
  })
  await db.insert(programs).values({
    id: programId,
    coachId: invite.coachId,
    clientId: userId,
    name: "Coaching Program",
    description: "",
    status: "active",
    startDate: now.toISOString().slice(0, 10),
    weeks: 0,
    createdAt: now,
  })
  await db.update(coachingInvites)
    .set({ claimedAt: now, claimedByUserId: userId })
    .where(eq(coachingInvites.id, invite.id))

  const [program] = await db.select().from(programs).where(eq(programs.id, programId)).limit(1)
  const [coachClient] = await db.select().from(coachClients).where(eq(coachClients.id, coachClientId)).limit(1)

  return success(c, { coachClient, program })
})
