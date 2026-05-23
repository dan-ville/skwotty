import { Hono } from "hono"
import { eq, and } from "drizzle-orm"
import { updateSettingsDto } from "@skwotty/core"
import { z } from "zod"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import { users, userOneRepMaxes, exercises } from "../db/schema"
import { success, error, noContent } from "../lib/response"
import { resolveOneRepMaxesBatch } from "../lib/one-rep-max"
import { logAudit } from "../lib/audit"
import { requireScope } from "../middleware/auth"

export const userRoutes = new Hono<AppEnv>()

// GET /v1/me
userRoutes.get("/", requireScope("user:read"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)

  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  if (!user) return error(c, "not_found", "User not found", 404)

  const { hashedPassword, ...safe } = user
  return success(c, safe)
})

// PUT /v1/me
userRoutes.put("/", requireScope("user:write"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = updateSettingsDto.parse(body)

  const updates: Record<string, unknown> = {}
  if (input.name !== undefined) updates.name = input.name
  if (input.unitSystem !== undefined) updates.unitSystem = input.unitSystem
  if (input.defaultRestSec !== undefined) updates.defaultRestSec = input.defaultRestSec
  if (input.showRpe !== undefined) updates.showRpe = input.showRpe
  if (input.showRir !== undefined) updates.showRir = input.showRir
  if (input.bodyweight !== undefined) updates.bodyweight = input.bodyweight
  if (input.defaultRepsMin !== undefined) updates.defaultRepsMin = input.defaultRepsMin
  if (input.defaultRepsMax !== undefined) updates.defaultRepsMax = input.defaultRepsMax
  if (input.defaultSets !== undefined) updates.defaultSets = input.defaultSets
  if (input.isCoach !== undefined) updates.isCoach = input.isCoach

  if (Object.keys(updates).length > 0) {
    await db.update(users).set(updates).where(eq(users.id, userId))
    logAudit(c, db, "user.update", "user", userId, { fields: Object.keys(updates) })
  }

  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  const { hashedPassword, ...safe } = user!
  return success(c, safe)
})

// ── 1RM (per-exercise) ──

// GET /v1/me/one-rep-maxes — returns the active 1RM per exercise. When the
// client passes `?exerciseIds=a,b,c`, only those are resolved (typical
// live-workout case). Without the filter, returns manual overrides only.
const oneRmInputSchema = z.object({
  weight: z.number().positive().max(2000),
})

userRoutes.get("/one-rep-maxes", requireScope("user:read"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const raw = c.req.query("exerciseIds")
  const ids = raw ? raw.split(",").map((s) => s.trim()).filter(Boolean) : null

  if (!ids) {
    // List manual overrides only, joined with the exercise so the settings UI
    // can render the exercise name without a second round-trip.
    const rows = await db
      .select({
        exerciseId: userOneRepMaxes.exerciseId,
        weight: userOneRepMaxes.weight,
        updatedAt: userOneRepMaxes.updatedAt,
        exerciseName: exercises.name,
      })
      .from(userOneRepMaxes)
      .leftJoin(exercises, eq(exercises.id, userOneRepMaxes.exerciseId))
      .where(eq(userOneRepMaxes.userId, userId))
    return success(
      c,
      rows.map((r) => ({
        exerciseId: r.exerciseId,
        exerciseName: r.exerciseName ?? "",
        weight: r.weight,
        source: "manual" as const,
        updatedAt: r.updatedAt,
      })),
    )
  }

  const resolved = await resolveOneRepMaxesBatch(db, userId, ids)
  return success(
    c,
    Array.from(resolved.entries()).map(([exerciseId, { weight, source }]) => ({
      exerciseId,
      weight,
      source,
    })),
  )
})

// PUT /v1/me/one-rep-maxes/:exerciseId — upsert a manual override.
userRoutes.put("/one-rep-maxes/:exerciseId", requireScope("user:write"), async (c) => {
  const userId = c.get("userId")
  const exerciseId = c.req.param("exerciseId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = oneRmInputSchema.parse(body)

  const now = new Date()
  await db
    .insert(userOneRepMaxes)
    .values({ userId, exerciseId, weight: input.weight, updatedAt: now })
    .onConflictDoUpdate({
      target: [userOneRepMaxes.userId, userOneRepMaxes.exerciseId],
      set: { weight: input.weight, updatedAt: now },
    })

  return success(c, { exerciseId, weight: input.weight, source: "manual" as const, updatedAt: now })
})

// DELETE /v1/me/one-rep-maxes/:exerciseId — remove the manual override
// (auto-derive will resume).
userRoutes.delete("/one-rep-maxes/:exerciseId", requireScope("user:write"), async (c) => {
  const userId = c.get("userId")
  const exerciseId = c.req.param("exerciseId")
  const db = createDb(c.env.DATABASE_URL)

  await db
    .delete(userOneRepMaxes)
    .where(and(eq(userOneRepMaxes.userId, userId), eq(userOneRepMaxes.exerciseId, exerciseId)))
  return noContent(c)
})
