import { Hono } from "hono"
import { eq, and, or, isNull, ilike, sql } from "drizzle-orm"
import { listExercisesQuery, createExerciseDto, updateExerciseDto } from "@skwotty/core"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import { exercises } from "../db/schema"
import { success, error, paginated, noContent, parsePagination } from "../lib/response"
import { logAudit } from "../lib/audit"
import { requireScope } from "../middleware/auth"

export const exercisesRoutes = new Hono<AppEnv>()

// GET /v1/exercises
exercisesRoutes.get("/", requireScope("exercises:read"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const { limit, offset } = parsePagination(c)

  const filters = listExercisesQuery.parse({
    category: c.req.query("category") || undefined,
    equipment: c.req.query("equipment") || undefined,
    muscle: c.req.query("muscle") || undefined,
    search: c.req.query("search") || undefined,
  })

  const conditions = [
    or(isNull(exercises.userId), eq(exercises.userId, userId)),
    isNull(exercises.deletedAt),
  ]

  if (filters.category) conditions.push(eq(exercises.category, filters.category))
  if (filters.equipment) conditions.push(eq(exercises.equipment, filters.equipment))
  if (filters.search) conditions.push(ilike(exercises.name, `%${filters.search}%`))
  if (filters.muscle) {
    conditions.push(
      or(
        sql`${exercises.primaryMuscles}::text ILIKE ${"%" + filters.muscle + "%"}`,
        sql`${exercises.secondaryMuscles}::text ILIKE ${"%" + filters.muscle + "%"}`,
      ),
    )
  }

  const allRows = await db
    .select()
    .from(exercises)
    .where(and(...conditions))
    .orderBy(exercises.name)

  const total = allRows.length
  const page = allRows.slice(offset, offset + limit)
  return paginated(c, page, total, limit, offset)
})

// POST /v1/exercises
exercisesRoutes.post("/", requireScope("exercises:write"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = createExerciseDto.parse(body)

  const id = crypto.randomUUID()
  await db.insert(exercises).values({
    id,
    userId,
    name: input.name,
    category: input.category,
    equipment: input.equipment,
    primaryMuscles: input.primaryMuscles,
    secondaryMuscles: input.secondaryMuscles,
    instructions: input.instructions || null,
    isBodyweight: input.isBodyweight,
    isCustom: true,
  })

  const [result] = await db.select().from(exercises).where(eq(exercises.id, id)).limit(1)
  logAudit(c, db, "exercise.create", "exercise", id, { name: input.name })
  return success(c, result, 201)
})

// GET /v1/exercises/:id
exercisesRoutes.get("/:id", requireScope("exercises:read"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param("id")

  const [row] = await db
    .select()
    .from(exercises)
    .where(
      and(
        eq(exercises.id, id),
        or(isNull(exercises.userId), eq(exercises.userId, userId)),
        isNull(exercises.deletedAt),
      ),
    )
    .limit(1)

  if (!row) return error(c, "not_found", "Exercise not found", 404)
  return success(c, row)
})

// PUT /v1/exercises/:id
exercisesRoutes.put("/:id", requireScope("exercises:write"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param("id")
  const body = await c.req.json()
  const input = updateExerciseDto.parse(body)

  const [existing] = await db
    .select()
    .from(exercises)
    .where(and(eq(exercises.id, id), eq(exercises.userId, userId), isNull(exercises.deletedAt)))
    .limit(1)

  if (!existing) return error(c, "not_found", "Exercise not found or not editable", 404)

  const updates: Record<string, unknown> = {}
  if (input.name !== undefined) updates.name = input.name
  if (input.category !== undefined) updates.category = input.category
  if (input.equipment !== undefined) updates.equipment = input.equipment
  if (input.primaryMuscles !== undefined) updates.primaryMuscles = input.primaryMuscles
  if (input.secondaryMuscles !== undefined) updates.secondaryMuscles = input.secondaryMuscles
  if (input.instructions !== undefined) updates.instructions = input.instructions
  if (input.isBodyweight !== undefined) updates.isBodyweight = input.isBodyweight

  if (Object.keys(updates).length > 0) {
    await db.update(exercises).set(updates).where(eq(exercises.id, id))
    logAudit(c, db, "exercise.update", "exercise", id, { fields: Object.keys(updates) })
  }

  const [result] = await db.select().from(exercises).where(eq(exercises.id, id)).limit(1)
  return success(c, result)
})

// DELETE /v1/exercises/:id — soft delete.
exercisesRoutes.delete("/:id", requireScope("exercises:delete"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param("id")

  const [existing] = await db
    .select({ id: exercises.id, name: exercises.name })
    .from(exercises)
    .where(and(eq(exercises.id, id), eq(exercises.userId, userId), isNull(exercises.deletedAt)))
    .limit(1)

  if (!existing) return error(c, "not_found", "Exercise not found or not deletable", 404)

  await db.update(exercises).set({ deletedAt: new Date() }).where(eq(exercises.id, id))
  logAudit(c, db, "exercise.delete", "exercise", id, { name: existing.name })
  return noContent(c)
})
