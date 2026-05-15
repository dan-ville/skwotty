import { Hono } from "hono"
import { and, desc, eq, gte, inArray, isNull, lte, ne, or, sql } from "drizzle-orm"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import {
  workouts,
  workoutExercises,
  workoutSets,
  workoutBlueprints,
  blueprintExercises,
  blueprintSets,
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
  updateClientNotesDto,
} from "@skwotty/core"
import { generateInviteToken } from "../lib/invite-token"
import { sendInviteEmail } from "../lib/email"
import {
  computeWeeklyCompletion,
  computeAdherence,
  computePRsThisMonth,
  computeAvgRpe,
  programWorkoutDate,
  programCurrentWeek,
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

  // When startDate is null, fall back to today's UTC midnight as the anchor. The
  // programWorkoutDate helper anchors week 1 to the Sunday on or before startDate, so
  // dayOfWeek is a real weekday (0=Sun..6=Sat), not an offset from startDate.
  const startDateStr = program.startDate
    ?? `${now.getUTCFullYear().toString().padStart(4, "0")}-${(now.getUTCMonth() + 1).toString().padStart(2, "0")}-${now.getUTCDate().toString().padStart(2, "0")}`
  const allProgramWorkouts = await db.select().from(programWorkouts)
    .where(eq(programWorkouts.programId, program.id))

  function dateForPw(pw: { weekNumber: number; dayOfWeek: number }): Date {
    return programWorkoutDate(startDateStr, pw)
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

// Duplicate a blueprint (used for the copy-program-workout flow). Returns the new blueprint id.
async function cloneBlueprint(
  db: ReturnType<typeof createDb>,
  sourceBlueprintId: string,
  newOwnerId: string,
  options: {
    isProgramSource: boolean
  },
): Promise<string> {
  const [src] = await db.select().from(workoutBlueprints).where(eq(workoutBlueprints.id, sourceBlueprintId)).limit(1)
  if (!src) throw new Error(`Source blueprint ${sourceBlueprintId} not found`)

  const newBlueprintId = crypto.randomUUID()
  const now = new Date()
  await db.insert(workoutBlueprints).values({
    id: newBlueprintId,
    userId: newOwnerId,
    name: src.name,
    description: src.description,
    notes: src.notes,
    workoutType: src.workoutType,
    isProgramSource: options.isProgramSource,
    createdAt: now,
  })

  const srcEx = await db.select().from(blueprintExercises).where(eq(blueprintExercises.blueprintId, sourceBlueprintId))
  for (const be of srcEx) {
    const newBeId = crypto.randomUUID()
    await db.insert(blueprintExercises).values({
      id: newBeId,
      blueprintId: newBlueprintId,
      exerciseId: be.exerciseId,
      order: be.order,
      supersetGroup: be.supersetGroup,
      notes: be.notes,
      isWarmup: be.isWarmup,
      restSeconds: be.restSeconds,
      weightUnit: be.weightUnit,
      isBodyweight: be.isBodyweight,
      trackDuration: be.trackDuration,
    })
    const srcSets = await db.select().from(blueprintSets).where(eq(blueprintSets.blueprintExerciseId, be.id))
    for (const s of srcSets) {
      await db.insert(blueprintSets).values({
        id: crypto.randomUUID(),
        blueprintExerciseId: newBeId,
        setNumber: s.setNumber,
        setType: s.setType,
        weight: s.weight,
        reps: s.reps,
        rpe: s.rpe,
        rir: s.rir,
        isBodyweight: s.isBodyweight,
      })
    }
  }
  return newBlueprintId
}

// Materialize a blueprint into a new in-progress workout instance for the given user.
// Returns the new workout id.
async function startWorkoutFromBlueprint(
  db: ReturnType<typeof createDb>,
  sourceBlueprintId: string,
  newOwnerId: string,
  options: {
    programWorkoutId?: string | null
    bodyweight?: number | null
  },
): Promise<string> {
  const [src] = await db.select().from(workoutBlueprints).where(eq(workoutBlueprints.id, sourceBlueprintId)).limit(1)
  if (!src) throw new Error(`Source blueprint ${sourceBlueprintId} not found`)

  const newWorkoutId = crypto.randomUUID()
  const now = new Date()
  await db.insert(workouts).values({
    id: newWorkoutId,
    userId: newOwnerId,
    name: src.name,
    description: src.description,
    status: "in_progress",
    startedAt: now,
    notes: src.notes,
    bodyweight: options.bodyweight ?? null,
    sourceBlueprintId: src.id,
    workoutType: src.workoutType,
    programWorkoutId: options.programWorkoutId ?? null,
    createdAt: now,
  })

  const srcEx = await db.select().from(blueprintExercises).where(eq(blueprintExercises.blueprintId, sourceBlueprintId))
  for (const be of srcEx) {
    const newWeId = crypto.randomUUID()
    await db.insert(workoutExercises).values({
      id: newWeId,
      workoutId: newWorkoutId,
      exerciseId: be.exerciseId,
      order: be.order,
      supersetGroup: be.supersetGroup,
      notes: be.notes,
      isWarmup: be.isWarmup,
      restSeconds: be.restSeconds,
      weightUnit: be.weightUnit,
      isBodyweight: be.isBodyweight,
      trackDuration: be.trackDuration,
    })
    const srcSets = await db.select().from(blueprintSets).where(eq(blueprintSets.blueprintExerciseId, be.id))
    for (const s of srcSets) {
      await db.insert(workoutSets).values({
        id: crypto.randomUUID(),
        workoutExerciseId: newWeId,
        setNumber: s.setNumber,
        setType: s.setType,
        weight: s.weight,
        reps: s.reps,
        rpe: s.rpe,
        rir: s.rir,
        completed: false,
        isBodyweight: s.isBodyweight,
      })
    }
  }
  return newWorkoutId
}

async function getExerciseCountsForWorkouts(
  db: ReturnType<typeof createDb>,
  workoutIds: string[],
): Promise<Map<string, number>> {
  if (workoutIds.length === 0) return new Map()
  const rows = await db.select({
    workoutId: workoutExercises.workoutId,
    count: sql<number>`COUNT(*)::int`,
  }).from(workoutExercises)
    .where(inArray(workoutExercises.workoutId, workoutIds))
    .groupBy(workoutExercises.workoutId)
  return new Map(rows.map(r => [r.workoutId, r.count]))
}

async function getExerciseCountsForBlueprints(
  db: ReturnType<typeof createDb>,
  blueprintIds: string[],
): Promise<Map<string, number>> {
  if (blueprintIds.length === 0) return new Map()
  const rows = await db.select({
    blueprintId: blueprintExercises.blueprintId,
    count: sql<number>`COUNT(*)::int`,
  }).from(blueprintExercises)
    .where(inArray(blueprintExercises.blueprintId, blueprintIds))
    .groupBy(blueprintExercises.blueprintId)
  return new Map(rows.map(r => [r.blueprintId, r.count]))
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

  try {
    await sendInviteEmail({
      to: invite.email,
      coachName: coach.name ?? coach.email,
      coachEmail: coach.email,
      inviteLink: link,
      message: input.message,
    }, c.env)
  } catch (e) {
    // Email is best-effort. The invite was created and the link is in the response;
    // the coach can copy/share it from the success modal even if delivery failed.
    console.error("[POST /invites] email send failed:", e)
  }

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
  const baseUrl = appPublicUrl(c.env)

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

  const withLink = <T extends { token: string }>(inv: T) => ({ ...inv, link: `${baseUrl}/coaching/invite/${inv.token}` })
  return success(c, { sent: sent.map(withLink), received: received.map(withLink) })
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
  try {
    await sendInviteEmail({
      to: invite.email,
      coachName: coach.name ?? coach.email,
      coachEmail: coach.email,
      inviteLink: link,
      message: invite.message,
    }, c.env)
  } catch (e) {
    console.error("[POST /invites/:id/resend] email send failed:", e)
    return error(c, "email_failed", e instanceof Error ? e.message : "Email send failed", 500)
  }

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

// ── Client-side landing ──

coachingRoutes.get("/my-coach", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)

  const [cc] = await db.select().from(coachClients).where(and(
    eq(coachClients.clientId, userId),
    or(eq(coachClients.status, "active"), eq(coachClients.status, "paused")),
  )).limit(1)
  if (!cc) return error(c, "not_found", "No active coaching relationship", 404)

  const [coach] = await db.select({
    id: users.id, email: users.email, name: users.name,
  }).from(users).where(eq(users.id, cc.coachId)).limit(1)
  if (!coach) return error(c, "not_found", "Coach not found", 404)

  const [program] = await db.select().from(programs).where(and(
    eq(programs.coachId, cc.coachId),
    eq(programs.clientId, userId),
    ne(programs.status, "archived"),
  )).limit(1)

  const now = new Date()

  let thisWeek: any[] = []
  let today: any = null

  if (program) {
    // Compute the 1-indexed program week today falls in. Anchored to the Sunday on
    // or before program.startDate so dayOfWeek (0=Sun..6=Sat) is a real weekday, not
    // an offset from startDate.
    const startDateStr = program.startDate
      ?? `${now.getUTCFullYear().toString().padStart(4, "0")}-${(now.getUTCMonth() + 1).toString().padStart(2, "0")}-${now.getUTCDate().toString().padStart(2, "0")}`
    const currentWeek = Math.max(1, programCurrentWeek(startDateStr, now))

    const pwsThisWeek = await db.select().from(programWorkouts).where(and(
      eq(programWorkouts.programId, program.id),
      eq(programWorkouts.weekNumber, currentWeek),
    )).orderBy(programWorkouts.dayOfWeek, programWorkouts.order)

    const sourceIds = pwsThisWeek.map(p => p.sourceBlueprintId).filter((id): id is string => id !== null)
    const sourceBlueprintRows = sourceIds.length === 0 ? [] : await db.select({
      id: workoutBlueprints.id, workoutType: workoutBlueprints.workoutType,
    }).from(workoutBlueprints).where(inArray(workoutBlueprints.id, sourceIds))
    const exerciseCounts = await getExerciseCountsForBlueprints(db, sourceIds)
    const srcLookup = new Map(sourceBlueprintRows.map(s => [s.id, s]))

    thisWeek = pwsThisWeek.map(pw => ({
      ...pw,
      workoutType: pw.sourceBlueprintId ? (srcLookup.get(pw.sourceBlueprintId)?.workoutType ?? "strength") : "strength",
      exerciseCount: pw.sourceBlueprintId ? (exerciseCounts.get(pw.sourceBlueprintId) ?? 0) : 0,
    }))

    // Today's dayOfWeek (Sunday=0..Saturday=6, matches our DTO convention)
    const todayDow = now.getUTCDay()
    today = thisWeek.find(pw => pw.dayOfWeek === todayDow) ?? null
  }

  // Last 5 completed workouts (regardless of whether they were linked to a program workout)
  const recentActivity = await db.select({
    id: workouts.id,
    name: workouts.name,
    completedAt: workouts.completedAt,
    programWorkoutId: workouts.programWorkoutId,
  }).from(workouts)
    .where(and(
      eq(workouts.userId, userId),
      eq(workouts.status, "completed"),
    ))
    .orderBy(desc(workouts.completedAt))
    .limit(5)

  return success(c, {
    coach,
    coachClient: cc,
    program: program ?? null,
    today,
    thisWeek,
    recentActivity,
  })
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

coachingRoutes.get("/clients/:clientId/history", async (c) => {
  const userId = c.get("userId")
  const clientId = c.req.param("clientId")
  const db = createDb(c.env.DATABASE_URL)

  const [cc] = await db.select().from(coachClients).where(and(
    eq(coachClients.coachId, userId),
    eq(coachClients.clientId, clientId),
  )).limit(1)
  if (!cc) return error(c, "not_found", "Client not found", 404)

  const clones = await db.select().from(workouts).where(and(
    eq(workouts.userId, clientId),
    eq(workouts.status, "completed"),
  )).orderBy(desc(workouts.completedAt)).limit(100)

  const linked = clones.filter(w => w.programWorkoutId !== null)
  if (linked.length === 0) return success(c, { history: [] })

  const pwIds = [...new Set(linked.map(w => w.programWorkoutId!).filter(Boolean))]
  const pws = await db.select().from(programWorkouts).where(inArray(programWorkouts.id, pwIds))
  const pwLookup = new Map(pws.map(p => [p.id, p]))

  const sourceIds = [...new Set(pws.map(p => p.sourceBlueprintId).filter((id): id is string => id !== null))]
  const sourceExs = sourceIds.length === 0 ? [] : await db.select().from(blueprintExercises)
    .where(inArray(blueprintExercises.blueprintId, sourceIds))
  const sourceExIds = sourceExs.map(e => e.id)
  const sourceSets = sourceExIds.length === 0 ? [] : await db.select().from(blueprintSets)
    .where(inArray(blueprintSets.blueprintExerciseId, sourceExIds))

  const cloneIds = linked.map(c => c.id)
  const cloneExs = await db.select().from(workoutExercises).where(inArray(workoutExercises.workoutId, cloneIds))
  const cloneExIds = cloneExs.map(e => e.id)
  const cloneSets = cloneExIds.length === 0 ? [] : await db.select().from(workoutSets)
    .where(inArray(workoutSets.workoutExerciseId, cloneExIds))

  const allExerciseIds = [...new Set([
    ...sourceExs.map(e => e.exerciseId),
    ...cloneExs.map(e => e.exerciseId),
  ])]
  const exerciseRows = allExerciseIds.length === 0 ? [] : await db.select({
    id: exercises.id, name: exercises.name,
  }).from(exercises).where(inArray(exercises.id, allExerciseIds))
  const exerciseLookup = new Map(exerciseRows.map(e => [e.id, e.name]))

  const sourceExsByBlueprint = new Map<string, typeof sourceExs>()
  for (const e of sourceExs) {
    const arr = sourceExsByBlueprint.get(e.blueprintId) ?? []
    arr.push(e)
    sourceExsByBlueprint.set(e.blueprintId, arr)
  }
  const sourceSetsByBe = new Map<string, typeof sourceSets>()
  for (const s of sourceSets) {
    const arr = sourceSetsByBe.get(s.blueprintExerciseId) ?? []
    arr.push(s)
    sourceSetsByBe.set(s.blueprintExerciseId, arr)
  }

  const cloneExsByWorkout = new Map<string, typeof cloneExs>()
  for (const e of cloneExs) {
    const arr = cloneExsByWorkout.get(e.workoutId) ?? []
    arr.push(e)
    cloneExsByWorkout.set(e.workoutId, arr)
  }
  const cloneSetsByWe = new Map<string, typeof cloneSets>()
  for (const s of cloneSets) {
    const arr = cloneSetsByWe.get(s.workoutExerciseId) ?? []
    arr.push(s)
    cloneSetsByWe.set(s.workoutExerciseId, arr)
  }

  const history = linked.map(clone => {
    const pw = pwLookup.get(clone.programWorkoutId!)
    const plannedExs = pw?.sourceBlueprintId ? (sourceExsByBlueprint.get(pw.sourceBlueprintId) ?? []) : []
    const planned = {
      exercises: plannedExs.map(we => ({
        id: we.id,
        exerciseId: we.exerciseId,
        order: we.order,
        name: exerciseLookup.get(we.exerciseId) ?? "(unknown)",
        sets: (sourceSetsByBe.get(we.id) ?? []).map(s => ({ setNumber: s.setNumber })),
      })),
    }
    const actualExs = cloneExsByWorkout.get(clone.id) ?? []
    const actual = {
      exercises: actualExs.map(we => ({
        id: we.id,
        exerciseId: we.exerciseId,
        order: we.order,
        name: exerciseLookup.get(we.exerciseId) ?? "(unknown)",
        sets: (cloneSetsByWe.get(we.id) ?? []).map(s => ({ setNumber: s.setNumber, completed: s.completed })),
      })),
    }
    const deviation = computeDeviation(planned, actual)
    return {
      workoutId: clone.id,
      name: clone.name,
      completedAt: clone.completedAt,
      programWorkoutId: clone.programWorkoutId,
      programWorkoutName: pw?.name ?? null,
      weekNumber: pw?.weekNumber ?? null,
      deviation,
    }
  })

  return success(c, { history })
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
  if (input.blocks !== undefined) patch.blocks = input.blocks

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

// ── Program workouts ──

coachingRoutes.get("/programs/:programId/workouts", async (c) => {
  const userId = c.get("userId")
  const programId = c.req.param("programId")
  const db = createDb(c.env.DATABASE_URL)

  const [program] = await db.select().from(programs).where(eq(programs.id, programId)).limit(1)
  if (!program) return error(c, "not_found", "Program not found", 404)
  if (program.coachId !== userId && program.clientId !== userId) return error(c, "forbidden", "Forbidden", 403)

  const fromWeek = parseInt(c.req.query("fromWeek") ?? "1", 10)
  const toWeek = parseInt(c.req.query("toWeek") ?? "52", 10)

  const pws = await db.select().from(programWorkouts).where(and(
    eq(programWorkouts.programId, programId),
    gte(programWorkouts.weekNumber, fromWeek),
    lte(programWorkouts.weekNumber, toWeek),
  )).orderBy(programWorkouts.weekNumber, programWorkouts.dayOfWeek, programWorkouts.order)

  // Batch-load each program workout's source blueprint exercises + sets
  const sourceIds = pws.map(p => p.sourceBlueprintId).filter((id): id is string => id !== null)

  const exerciseRows = sourceIds.length === 0 ? [] : await db.select().from(blueprintExercises)
    .where(inArray(blueprintExercises.blueprintId, sourceIds))
    .orderBy(blueprintExercises.blueprintId, blueprintExercises.order)

  const beIds = exerciseRows.map(be => be.id)
  const setRows = beIds.length === 0 ? [] : await db.select().from(blueprintSets)
    .where(inArray(blueprintSets.blueprintExerciseId, beIds))
    .orderBy(blueprintSets.blueprintExerciseId, blueprintSets.setNumber)

  const exerciseIds = [...new Set(exerciseRows.map(be => be.exerciseId))]
  const exerciseLookup = exerciseIds.length === 0 ? [] : await db.select({
    id: exercises.id, name: exercises.name, primaryMuscles: exercises.primaryMuscles,
  }).from(exercises).where(inArray(exercises.id, exerciseIds))

  const setsByBe = new Map<string, typeof setRows>()
  for (const s of setRows) {
    const arr = setsByBe.get(s.blueprintExerciseId) ?? []
    arr.push(s)
    setsByBe.set(s.blueprintExerciseId, arr)
  }
  const exLookup = new Map(exerciseLookup.map(e => [e.id, e]))
  const exsByBlueprint = new Map<string, unknown[]>()
  for (const be of exerciseRows) {
    const arr = exsByBlueprint.get(be.blueprintId) ?? []
    arr.push({ ...be, exercise: exLookup.get(be.exerciseId), sets: setsByBe.get(be.id) ?? [] })
    exsByBlueprint.set(be.blueprintId, arr)
  }

  const sourceBlueprintRows = sourceIds.length === 0 ? [] : await db.select({
    id: workoutBlueprints.id, workoutType: workoutBlueprints.workoutType, name: workoutBlueprints.name,
  }).from(workoutBlueprints).where(inArray(workoutBlueprints.id, sourceIds))
  const sourceLookup = new Map(sourceBlueprintRows.map(s => [s.id, s]))

  const result = pws.map(pw => ({
    ...pw,
    workoutType: pw.sourceBlueprintId ? (sourceLookup.get(pw.sourceBlueprintId)?.workoutType ?? "strength") : "strength",
    exercises: pw.sourceBlueprintId ? (exsByBlueprint.get(pw.sourceBlueprintId) ?? []) : [],
  }))

  return success(c, { workouts: result })
})

coachingRoutes.post("/programs/:programId/workouts", async (c) => {
  const userId = c.get("userId")
  const programId = c.req.param("programId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = createProgramWorkoutDto.parse(body)

  const [program] = await db.select().from(programs).where(eq(programs.id, programId)).limit(1)
  if (!program) return error(c, "not_found", "Program not found", 404)
  if (program.coachId !== userId) return error(c, "forbidden", "Forbidden", 403)

  const now = new Date()
  const sourceBlueprintId = crypto.randomUUID()

  await db.insert(workoutBlueprints).values({
    id: sourceBlueprintId,
    userId: userId,
    name: input.name,
    description: "",
    workoutType: input.workoutType,
    notes: input.notes,
    isProgramSource: true,
    createdAt: now,
  })

  for (const ex of input.exercises) {
    const beId = crypto.randomUUID()
    await db.insert(blueprintExercises).values({
      id: beId,
      blueprintId: sourceBlueprintId,
      exerciseId: ex.exerciseId,
      order: ex.order,
      supersetGroup: ex.supersetGroup ?? null,
      notes: ex.notes,
      isWarmup: ex.isWarmup,
      restSeconds: ex.restSeconds ?? null,
      weightUnit: ex.weightUnit,
      isBodyweight: ex.isBodyweight,
      trackDuration: ex.trackDuration,
    })
    for (const set of ex.sets) {
      await db.insert(blueprintSets).values({
        id: crypto.randomUUID(),
        blueprintExerciseId: beId,
        setNumber: set.setNumber,
        setType: set.setType,
        weight: set.weight ?? null,
        reps: set.reps ?? null,
        rpe: set.rpe ?? null,
        rir: set.rir ?? null,
        prescribedPct1rm: set.prescribedPct1rm ?? null,
        isBodyweight: set.isBodyweight,
      })
    }
  }

  const programWorkoutId = crypto.randomUUID()
  const existingOnDay = await db.select({ order: programWorkouts.order })
    .from(programWorkouts)
    .where(and(
      eq(programWorkouts.programId, programId),
      eq(programWorkouts.weekNumber, input.weekNumber),
      eq(programWorkouts.dayOfWeek, input.dayOfWeek),
    ))
  const nextOrder = existingOnDay.reduce((m, r) => Math.max(m, r.order + 1), 0)

  await db.insert(programWorkouts).values({
    id: programWorkoutId,
    programId,
    sourceBlueprintId,
    name: input.name,
    weekNumber: input.weekNumber,
    dayOfWeek: input.dayOfWeek,
    order: nextOrder,
    notes: input.notes,
  })

  if (input.weekNumber > program.weeks) {
    await db.update(programs).set({ weeks: input.weekNumber }).where(eq(programs.id, programId))
  }

  const [pw] = await db.select().from(programWorkouts).where(eq(programWorkouts.id, programWorkoutId)).limit(1)
  return success(c, { programWorkout: pw }, 201)
})

coachingRoutes.put("/program-workouts/:id", async (c) => {
  const userId = c.get("userId")
  const id = c.req.param("id")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = updateProgramWorkoutDto.parse(body)

  const [pw] = await db.select().from(programWorkouts).where(eq(programWorkouts.id, id)).limit(1)
  if (!pw) return error(c, "not_found", "Program workout not found", 404)

  const [program] = await db.select().from(programs).where(eq(programs.id, pw.programId)).limit(1)
  if (!program) return error(c, "not_found", "Program not found", 404)
  if (program.coachId !== userId) return error(c, "forbidden", "Forbidden", 403)

  // Update top-level fields on program_workouts
  const updateFields: Partial<typeof pw> = {}
  if (input.name !== undefined) updateFields.name = input.name
  if (input.notes !== undefined) updateFields.notes = input.notes
  if (input.weekNumber !== undefined) updateFields.weekNumber = input.weekNumber
  if (input.dayOfWeek !== undefined) updateFields.dayOfWeek = input.dayOfWeek
  if (Object.keys(updateFields).length > 0) {
    await db.update(programWorkouts).set(updateFields).where(eq(programWorkouts.id, id))
  }

  // Update workoutType on the source blueprint
  if (input.workoutType && pw.sourceBlueprintId) {
    await db.update(workoutBlueprints).set({ workoutType: input.workoutType }).where(eq(workoutBlueprints.id, pw.sourceBlueprintId))
  }

  // If exercises are provided, replace the whole exercise/set tree on the source blueprint
  if (input.exercises !== undefined && pw.sourceBlueprintId) {
    await db.delete(blueprintExercises).where(eq(blueprintExercises.blueprintId, pw.sourceBlueprintId))
    for (const ex of input.exercises) {
      const beId = crypto.randomUUID()
      await db.insert(blueprintExercises).values({
        id: beId,
        blueprintId: pw.sourceBlueprintId,
        exerciseId: ex.exerciseId,
        order: ex.order,
        supersetGroup: ex.supersetGroup ?? null,
        notes: ex.notes,
        isWarmup: ex.isWarmup,
        restSeconds: ex.restSeconds ?? null,
        weightUnit: ex.weightUnit,
        isBodyweight: ex.isBodyweight,
        trackDuration: ex.trackDuration,
      })
      for (const set of ex.sets) {
        await db.insert(blueprintSets).values({
          id: crypto.randomUUID(),
          blueprintExerciseId: beId,
          setNumber: set.setNumber,
          setType: set.setType,
          weight: set.weight ?? null,
          reps: set.reps ?? null,
          rpe: set.rpe ?? null,
          rir: set.rir ?? null,
          prescribedPct1rm: set.prescribedPct1rm ?? null,
          isBodyweight: set.isBodyweight,
        })
      }
    }
  }

  const [updated] = await db.select().from(programWorkouts).where(eq(programWorkouts.id, id)).limit(1)
  return success(c, { programWorkout: updated })
})

coachingRoutes.delete("/program-workouts/:id", async (c) => {
  const userId = c.get("userId")
  const id = c.req.param("id")
  const db = createDb(c.env.DATABASE_URL)

  const [pw] = await db.select().from(programWorkouts).where(eq(programWorkouts.id, id)).limit(1)
  if (!pw) return error(c, "not_found", "Program workout not found", 404)

  const [program] = await db.select().from(programs).where(eq(programs.id, pw.programId)).limit(1)
  if (!program) return error(c, "not_found", "Program not found", 404)
  if (program.coachId !== userId) return error(c, "forbidden", "Forbidden", 403)

  const sourceBlueprintId = pw.sourceBlueprintId
  await db.delete(programWorkouts).where(eq(programWorkouts.id, id))

  if (sourceBlueprintId) {
    await db.delete(workoutBlueprints).where(and(
      eq(workoutBlueprints.id, sourceBlueprintId),
      eq(workoutBlueprints.isProgramSource, true),
    ))
  }

  return noContent(c)
})

coachingRoutes.post("/program-workouts/:id/copy", async (c) => {
  const userId = c.get("userId")
  const id = c.req.param("id")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = copyProgramWorkoutDto.parse(body)

  const [pw] = await db.select().from(programWorkouts).where(eq(programWorkouts.id, id)).limit(1)
  if (!pw) return error(c, "not_found", "Program workout not found", 404)
  const [program] = await db.select().from(programs).where(eq(programs.id, pw.programId)).limit(1)
  if (!program) return error(c, "not_found", "Program not found", 404)
  if (program.coachId !== userId) return error(c, "forbidden", "Forbidden", 403)
  if (!pw.sourceBlueprintId) return error(c, "invalid", "Source blueprint is missing on the program workout", 400)

  const targets: { weekNumber: number; dayOfWeek: number }[] = []
  if (input.applyAcrossAllWeeks) {
    for (let w = 1; w <= program.weeks; w++) {
      if (w === pw.weekNumber && input.targetDayOfWeek === pw.dayOfWeek) continue
      targets.push({ weekNumber: w, dayOfWeek: input.targetDayOfWeek })
    }
  } else {
    targets.push({ weekNumber: input.targetWeekNumber, dayOfWeek: input.targetDayOfWeek })
  }

  const copies = []
  for (const target of targets) {
    const newSourceId = await cloneBlueprint(db, pw.sourceBlueprintId, userId, { isProgramSource: true })

    const existingOnDay = await db.select({ order: programWorkouts.order })
      .from(programWorkouts)
      .where(and(
        eq(programWorkouts.programId, pw.programId),
        eq(programWorkouts.weekNumber, target.weekNumber),
        eq(programWorkouts.dayOfWeek, target.dayOfWeek),
      ))
    const nextOrder = existingOnDay.reduce((m, r) => Math.max(m, r.order + 1), 0)

    const newPwId = crypto.randomUUID()
    await db.insert(programWorkouts).values({
      id: newPwId,
      programId: pw.programId,
      sourceBlueprintId: newSourceId,
      name: pw.name,
      weekNumber: target.weekNumber,
      dayOfWeek: target.dayOfWeek,
      order: nextOrder,
      notes: pw.notes,
    })

    const [copied] = await db.select().from(programWorkouts).where(eq(programWorkouts.id, newPwId)).limit(1)
    copies.push(copied)

    if (target.weekNumber > program.weeks) {
      await db.update(programs).set({ weeks: target.weekNumber }).where(eq(programs.id, program.id))
    }
  }

  return success(c, { copies }, 201)
})

coachingRoutes.post("/program-workouts/:id/start", async (c) => {
  const userId = c.get("userId")
  const id = c.req.param("id")
  const db = createDb(c.env.DATABASE_URL)

  const [pw] = await db.select().from(programWorkouts).where(eq(programWorkouts.id, id)).limit(1)
  if (!pw) return error(c, "not_found", "Program workout not found", 404)
  const [program] = await db.select().from(programs).where(eq(programs.id, pw.programId)).limit(1)
  if (!program) return error(c, "not_found", "Program not found", 404)
  if (program.clientId !== userId) return error(c, "forbidden", "Only the client can start this workout", 403)
  if (!pw.sourceBlueprintId) return error(c, "invalid", "Program workout has no source blueprint", 400)

  // Idempotency: if there's already an in-progress clone, return it
  const [existing] = await db.select().from(workouts).where(and(
    eq(workouts.userId, userId),
    eq(workouts.programWorkoutId, pw.id),
    eq(workouts.status, "in_progress"),
  )).limit(1)
  if (existing) return success(c, { workout: existing })

  const newWorkoutId = await startWorkoutFromBlueprint(db, pw.sourceBlueprintId, userId, {
    programWorkoutId: pw.id,
  })

  const [workout] = await db.select().from(workouts).where(eq(workouts.id, newWorkoutId)).limit(1)
  return success(c, { workout }, 201)
})

coachingRoutes.get("/program-workouts/:id/history", async (c) => {
  const userId = c.get("userId")
  const id = c.req.param("id")
  const db = createDb(c.env.DATABASE_URL)

  const [pw] = await db.select().from(programWorkouts).where(eq(programWorkouts.id, id)).limit(1)
  if (!pw) return error(c, "not_found", "Program workout not found", 404)

  const [program] = await db.select().from(programs).where(eq(programs.id, pw.programId)).limit(1)
  if (!program) return error(c, "not_found", "Program not found", 404)
  if (program.coachId !== userId && program.clientId !== userId) {
    return error(c, "forbidden", "Forbidden", 403)
  }

  if (!pw.sourceBlueprintId || !program.clientId) return success(c, { history: [] })

  // Load planned exercises + sets from the source blueprint (the plan)
  const plannedExs = await db.select().from(blueprintExercises).where(eq(blueprintExercises.blueprintId, pw.sourceBlueprintId))
  const plannedExerciseIds = [...new Set(plannedExs.map(e => e.exerciseId))]
  const plannedExerciseRows = plannedExerciseIds.length === 0 ? [] : await db.select({ id: exercises.id, name: exercises.name })
    .from(exercises).where(inArray(exercises.id, plannedExerciseIds))
  const plannedExLookup = new Map(plannedExerciseRows.map(e => [e.id, e]))
  const plannedSetsRows = plannedExs.length === 0 ? [] : await db.select().from(blueprintSets)
    .where(inArray(blueprintSets.blueprintExerciseId, plannedExs.map(e => e.id)))
  const plannedSetsByBe = new Map<string, typeof plannedSetsRows>()
  for (const s of plannedSetsRows) {
    const arr = plannedSetsByBe.get(s.blueprintExerciseId) ?? []
    arr.push(s)
    plannedSetsByBe.set(s.blueprintExerciseId, arr)
  }
  const planned = {
    exercises: plannedExs.map(be => ({
      id: be.id,
      exerciseId: be.exerciseId,
      order: be.order,
      name: plannedExLookup.get(be.exerciseId)?.name ?? "(unknown)",
      sets: (plannedSetsByBe.get(be.id) ?? []).map(s => ({ setNumber: s.setNumber })),
    })),
  }

  // Fetch all client clones linked to this program workout
  const clones = await db.select().from(workouts).where(and(
    eq(workouts.userId, program.clientId),
    eq(workouts.programWorkoutId, pw.id),
  )).orderBy(desc(workouts.completedAt))

  const history = []
  for (const clone of clones) {
    const actualExs = await db.select().from(workoutExercises).where(eq(workoutExercises.workoutId, clone.id))
    const actualExerciseIds = [...new Set(actualExs.map(e => e.exerciseId))]
    const actualExerciseRows = actualExerciseIds.length === 0 ? [] : await db.select({ id: exercises.id, name: exercises.name })
      .from(exercises).where(inArray(exercises.id, actualExerciseIds))
    const actualExLookup = new Map(actualExerciseRows.map(e => [e.id, e]))
    const actualSetsRows = actualExs.length === 0 ? [] : await db.select().from(workoutSets)
      .where(inArray(workoutSets.workoutExerciseId, actualExs.map(e => e.id)))
    const actualSetsByWe = new Map<string, typeof actualSetsRows>()
    for (const s of actualSetsRows) {
      const arr = actualSetsByWe.get(s.workoutExerciseId) ?? []
      arr.push(s)
      actualSetsByWe.set(s.workoutExerciseId, arr)
    }
    const actual = {
      exercises: actualExs.map(we => ({
        id: we.id,
        exerciseId: we.exerciseId,
        order: we.order,
        name: actualExLookup.get(we.exerciseId)?.name ?? "(unknown)",
        sets: (actualSetsByWe.get(we.id) ?? []).map(s => ({ setNumber: s.setNumber, completed: s.completed })),
      })),
    }
    const deviation = computeDeviation(planned, actual)
    history.push({
      workoutId: clone.id,
      completedAt: clone.completedAt,
      status: clone.status,
      deviation,
    })
  }

  return success(c, { history })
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

coachingRoutes.put("/clients/:clientId/notes", async (c) => {
  const userId = c.get("userId")
  const clientId = c.req.param("clientId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = updateClientNotesDto.parse(body)

  const [cc] = await db.select().from(coachClients).where(and(
    eq(coachClients.coachId, userId),
    eq(coachClients.clientId, clientId),
  )).limit(1)
  if (!cc) return error(c, "not_found", "Client not found", 404)

  await db.update(coachClients).set({ notes: input.notes }).where(eq(coachClients.id, cc.id))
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
