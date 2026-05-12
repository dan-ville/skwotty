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

function startOfIsoWeek(d: Date): Date {
  const date = new Date(d)
  const day = date.getUTCDay() || 7
  if (day !== 1) date.setUTCDate(date.getUTCDate() - day + 1)
  date.setUTCHours(0, 0, 0, 0)
  return date
}

type KpiInput = { coachId: string; clientId: string }

async function loadKpisForClient(
  db: ReturnType<typeof createDb>,
  args: KpiInput,
) {
  const now = new Date()
  const startOfWeek = startOfIsoWeek(now)
  const endOfWeek = new Date(startOfWeek.getTime() + 7 * 24 * 60 * 60 * 1000)
  const thirtyAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
  const sixtyAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000)
  const sevenAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  const fourteenAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000)
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

  // Find the active program for this pair (active or paused — not archived)
  const [program] = await db.select().from(programs).where(and(
    eq(programs.coachId, args.coachId),
    eq(programs.clientId, args.clientId),
    ne(programs.status, "archived"),
  )).limit(1)

  if (!program) {
    return {
      weeklyCompletion: { completed: 0, planned: 0, ratio: 0 },
      adherence: { current: 0, prior: 0, delta: 0 },
      prs: { count: 0, exercises: [] as string[] },
      avgRpe: { current: null, prior: null, delta: 0 },
    }
  }

  // Linked completed workouts in the last 60 days (covers current + prior 30-day windows + current week)
  const linkedWorkouts = await db.select({
    id: workouts.id,
    completedAt: workouts.completedAt,
    status: workouts.status,
    programWorkoutId: workouts.programWorkoutId,
  }).from(workouts).where(and(
    eq(workouts.userId, args.clientId),
    gte(workouts.completedAt, sixtyAgo),
    eq(workouts.status, "completed"),
  ))

  // Parse startDate as UTC midnight so all subsequent UTC arithmetic stays consistent
  // with startOfIsoWeek/thirtyAgo/sixtyAgo (which are UTC-anchored).
  const startDate = program.startDate
    ? new Date(`${program.startDate}T00:00:00.000Z`)
    : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  const allProgramWorkouts = await db.select().from(programWorkouts)
    .where(eq(programWorkouts.programId, program.id))

  // dayOfWeek convention: 0 = Sunday … 6 = Saturday (per createProgramWorkoutDto schema).
  function dateForPw(pw: { weekNumber: number; dayOfWeek: number }): Date {
    const d = new Date(startDate)
    d.setUTCDate(d.getUTCDate() + (pw.weekNumber - 1) * 7 + pw.dayOfWeek)
    return d
  }

  let currentPlanned = 0
  let currentCompleted = 0
  let priorPlanned = 0
  let priorCompleted = 0
  let weeklyPlanned = 0
  let weeklyCompleted = 0

  const completedByPwId = new Set(
    linkedWorkouts.map(w => w.programWorkoutId).filter((id): id is string => id !== null),
  )

  for (const pw of allProgramWorkouts) {
    const d = dateForPw(pw)
    if (d >= thirtyAgo && d <= now) {
      currentPlanned++
      if (completedByPwId.has(pw.id)) currentCompleted++
    } else if (d >= sixtyAgo && d < thirtyAgo) {
      priorPlanned++
      if (completedByPwId.has(pw.id)) priorCompleted++
    }
    if (d >= startOfWeek && d < endOfWeek) {
      weeklyPlanned++
      if (completedByPwId.has(pw.id)) weeklyCompleted++
    }
  }

  // PRs this month
  const prsRows = await db.select({
    achievedAt: personalRecords.achievedAt,
    exerciseName: exercises.name,
  }).from(personalRecords)
    .innerJoin(exercises, eq(exercises.id, personalRecords.exerciseId))
    .where(and(
      eq(personalRecords.userId, args.clientId),
      gte(personalRecords.achievedAt, startOfMonth),
    ))

  // Avg RPE — current 7d vs prior 7d (last 14 days total)
  const rpeRows = await db.select({
    rpe: workoutSets.rpe,
    completedAt: workoutSets.completedAt,
  }).from(workoutSets)
    .innerJoin(workoutExercises, eq(workoutExercises.id, workoutSets.workoutExerciseId))
    .innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId))
    .where(and(
      eq(workouts.userId, args.clientId),
      eq(workoutSets.completed, true),
      gte(workoutSets.completedAt, fourteenAgo),
    ))

  const currentRpes: number[] = []
  const priorRpes: number[] = []
  for (const r of rpeRows) {
    if (r.rpe == null || r.completedAt == null) continue
    if (r.completedAt >= sevenAgo) currentRpes.push(r.rpe)
    else if (r.completedAt >= fourteenAgo) priorRpes.push(r.rpe)
  }

  return {
    weeklyCompletion: computeWeeklyCompletion({ planned: weeklyPlanned, completed: weeklyCompleted }),
    adherence: computeAdherence({ currentPlanned, currentCompleted, priorPlanned, priorCompleted }),
    prs: computePRsThisMonth(prsRows),
    avgRpe: computeAvgRpe({ currentRpes, priorRpes }),
  }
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

// ── Coach-client roster ──

coachingRoutes.get("/clients", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)

  const rows = await db.select({
    cc: coachClients,
    client: users,
  }).from(coachClients)
    .innerJoin(users, eq(users.id, coachClients.clientId))
    .where(and(
      eq(coachClients.coachId, userId),
      ne(coachClients.status, "ended"),
    ))

  // Last-logged per client (batched, single query)
  const clientIds = rows.map(r => r.client.id)
  const lastLogged: Record<string, Date | null> = {}
  if (clientIds.length > 0) {
    const lastWorkouts = await db.select({
      userId: workouts.userId,
      completedAt: workouts.completedAt,
    }).from(workouts)
      .where(and(
        inArray(workouts.userId, clientIds),
        eq(workouts.status, "completed"),
      ))
      .orderBy(desc(workouts.completedAt))

    for (const w of lastWorkouts) {
      if (!lastLogged[w.userId] && w.completedAt) lastLogged[w.userId] = w.completedAt
    }
  }

  const clients = []
  for (const row of rows) {
    const kpis = await loadKpisForClient(db, { coachId: userId, clientId: row.client.id })
    clients.push({
      coachClient: row.cc,
      client: { id: row.client.id, email: row.client.email, name: row.client.name },
      lastLoggedAt: lastLogged[row.client.id] ?? null,
      kpis,
    })
  }

  return success(c, { clients })
})

coachingRoutes.get("/clients/:clientId", async (c) => {
  const userId = c.get("userId")
  const clientId = c.req.param("clientId")
  const db = createDb(c.env.DATABASE_URL)

  const [cc] = await db.select().from(coachClients).where(and(
    eq(coachClients.coachId, userId),
    eq(coachClients.clientId, clientId),
  )).limit(1)
  if (!cc) return error(c, "not_found", "Client not found", 404)

  const [client] = await db.select({
    id: users.id, email: users.email, name: users.name,
  }).from(users).where(eq(users.id, clientId)).limit(1)
  if (!client) return error(c, "not_found", "Client not found", 404)

  const [program] = await db.select().from(programs).where(and(
    eq(programs.coachId, userId),
    eq(programs.clientId, clientId),
    ne(programs.status, "archived"),
  )).limit(1)

  const kpis = await loadKpisForClient(db, { coachId: userId, clientId })

  return success(c, { coachClient: cc, client, program: program ?? null, kpis })
})

// ── Program ──

coachingRoutes.get("/clients/:clientId/program", async (c) => {
  const userId = c.get("userId")
  const clientId = c.req.param("clientId")
  const db = createDb(c.env.DATABASE_URL)

  const [program] = await db.select().from(programs).where(and(
    eq(programs.coachId, userId),
    eq(programs.clientId, clientId),
    ne(programs.status, "archived"),
  )).limit(1)
  if (!program) return error(c, "not_found", "Program not found", 404)

  return success(c, { program })
})

coachingRoutes.put("/programs/:programId", async (c) => {
  const userId = c.get("userId")
  const programId = c.req.param("programId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = updateProgramDto.parse(body)

  const [existing] = await db.select().from(programs).where(eq(programs.id, programId)).limit(1)
  if (!existing) return error(c, "not_found", "Program not found", 404)
  if (existing.coachId !== userId) return error(c, "forbidden", "Forbidden", 403)

  // Whitelist fields the coach can update on the program directly. `weeks`, `clientId`,
  // and the workouts array are managed by other endpoints.
  const patch: Partial<typeof existing> = {}
  if (input.name !== undefined) patch.name = input.name
  if (input.description !== undefined) patch.description = input.description
  if (input.status !== undefined) patch.status = input.status
  if (input.startDate !== undefined) patch.startDate = input.startDate

  if (Object.keys(patch).length > 0) {
    await db.update(programs).set(patch).where(eq(programs.id, programId))
  }

  const [program] = await db.select().from(programs).where(eq(programs.id, programId)).limit(1)
  return success(c, { program })
})

coachingRoutes.post("/programs/:programId/expand", async (c) => {
  const userId = c.get("userId")
  const programId = c.req.param("programId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json().catch(() => ({}))
  const input = expandProgramDto.parse(body)

  const [existing] = await db.select().from(programs).where(eq(programs.id, programId)).limit(1)
  if (!existing) return error(c, "not_found", "Program not found", 404)
  if (existing.coachId !== userId) return error(c, "forbidden", "Forbidden", 403)

  const newWeeks = existing.weeks + input.additionalWeeks
  await db.update(programs).set({ weeks: newWeeks }).where(eq(programs.id, programId))

  const [program] = await db.select().from(programs).where(eq(programs.id, programId)).limit(1)
  return success(c, { program })
})

// ── Coach-client lifecycle ──

coachingRoutes.put("/clients/:clientId/pause", async (c) => {
  const userId = c.get("userId")
  const clientId = c.req.param("clientId")
  const db = createDb(c.env.DATABASE_URL)

  const [cc] = await db.select().from(coachClients).where(and(
    eq(coachClients.coachId, userId),
    eq(coachClients.clientId, clientId),
  )).limit(1)
  if (!cc) return error(c, "not_found", "Client not found", 404)
  if (cc.status === "ended") return error(c, "invalid_state", "Relationship already ended", 400)

  await db.update(coachClients)
    .set({ status: "paused", pausedAt: new Date() })
    .where(eq(coachClients.id, cc.id))

  const [updated] = await db.select().from(coachClients).where(eq(coachClients.id, cc.id)).limit(1)
  return success(c, { coachClient: updated })
})

coachingRoutes.put("/clients/:clientId/resume", async (c) => {
  const userId = c.get("userId")
  const clientId = c.req.param("clientId")
  const db = createDb(c.env.DATABASE_URL)

  const [cc] = await db.select().from(coachClients).where(and(
    eq(coachClients.coachId, userId),
    eq(coachClients.clientId, clientId),
  )).limit(1)
  if (!cc) return error(c, "not_found", "Client not found", 404)
  if (cc.status !== "paused") return error(c, "invalid_state", "Relationship is not paused", 400)

  await db.update(coachClients)
    .set({ status: "active", pausedAt: null })
    .where(eq(coachClients.id, cc.id))

  const [updated] = await db.select().from(coachClients).where(eq(coachClients.id, cc.id)).limit(1)
  return success(c, { coachClient: updated })
})

coachingRoutes.delete("/clients/:clientId", async (c) => {
  const userId = c.get("userId")
  const clientId = c.req.param("clientId")
  const db = createDb(c.env.DATABASE_URL)

  const [cc] = await db.select().from(coachClients).where(and(
    eq(coachClients.coachId, userId),
    eq(coachClients.clientId, clientId),
  )).limit(1)
  if (!cc) return error(c, "not_found", "Client not found", 404)

  await db.update(coachClients)
    .set({ status: "ended", endedAt: new Date() })
    .where(eq(coachClients.id, cc.id))

  // Archive the program for this pair so the unique partial index frees up
  await db.update(programs)
    .set({ status: "archived" })
    .where(and(
      eq(programs.coachId, userId),
      eq(programs.clientId, clientId),
      ne(programs.status, "archived"),
    ))

  return noContent(c)
})
