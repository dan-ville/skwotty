import { Hono } from "hono"
import { eq } from "drizzle-orm"
import { updateSettingsDto } from "@skwotty/core"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import { users } from "../db/schema"
import { success, error } from "../lib/response"

export const userRoutes = new Hono<AppEnv>()

// GET /v1/me
userRoutes.get("/", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)

  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  if (!user) return error(c, "not_found", "User not found", 404)

  const { hashedPassword, ...safe } = user
  return success(c, safe)
})

// PUT /v1/me
userRoutes.put("/", async (c) => {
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
  }

  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  const { hashedPassword, ...safe } = user!
  return success(c, safe)
})
