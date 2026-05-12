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
