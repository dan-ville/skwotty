import { Hono } from "hono"
import { eq, and, isNull } from "drizzle-orm"
import { createTemplateDto, updateTemplateDto } from "@skwotty/core"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import { workoutBlueprints, blueprintExercises, blueprintSets, exercises } from "../db/schema"
import { success, error, paginated, noContent, parsePagination } from "../lib/response"
import { logAudit } from "../lib/audit"
import { requireScope } from "../middleware/auth"

/**
 * /v1/templates is an alias kept for backward compatibility while existing clients
 * migrate to /v1/blueprints. Reads filter user-facing templates (is_program_source = false)
 * out of the workout_blueprints table; writes create/update blueprint rows.
 */
export const templatesRoutes = new Hono<AppEnv>()

async function loadTemplate(db: ReturnType<typeof createDb>, id: string) {
  const [blueprint] = await db
    .select()
    .from(workoutBlueprints)
    .where(
      and(
        eq(workoutBlueprints.id, id),
        eq(workoutBlueprints.isProgramSource, false),
        isNull(workoutBlueprints.deletedAt),
      ),
    )
    .limit(1)
  if (!blueprint) return null

  const beRows = await db
    .select()
    .from(blueprintExercises)
    .where(eq(blueprintExercises.blueprintId, id))
    .orderBy(blueprintExercises.order)

  const exercisesWithSets = await Promise.all(
    beRows.map(async (be) => {
      const sets = await db
        .select()
        .from(blueprintSets)
        .where(eq(blueprintSets.blueprintExerciseId, be.id))
        .orderBy(blueprintSets.setNumber)
      const [exercise] = await db.select().from(exercises).where(eq(exercises.id, be.exerciseId)).limit(1)
      return { ...be, exercise: exercise ?? null, sets }
    }),
  )

  return { ...blueprint, exercises: exercisesWithSets }
}

// GET /v1/templates
templatesRoutes.get("/", requireScope("templates:read"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const { limit, offset } = parsePagination(c)

  const allRows = await db
    .select()
    .from(workoutBlueprints)
    .where(
      and(
        eq(workoutBlueprints.userId, userId),
        eq(workoutBlueprints.isProgramSource, false),
        isNull(workoutBlueprints.deletedAt),
      ),
    )
    .orderBy(workoutBlueprints.name)
  const total = allRows.length
  const page = allRows.slice(offset, offset + limit)

  const results = await Promise.all(page.map((b) => loadTemplate(db, b.id)))
  return paginated(c, results.filter(Boolean), total, limit, offset)
})

// POST /v1/templates
templatesRoutes.post("/", requireScope("templates:write"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = createTemplateDto.parse(body)

  const templateId = crypto.randomUUID()
  await db.insert(workoutBlueprints).values({
    id: templateId,
    userId,
    name: input.name,
    description: input.description,
    isProgramSource: false,
  })

  for (let i = 0; i < input.exercises.length; i++) {
    const ex = input.exercises[i]
    const beId = crypto.randomUUID()
    await db.insert(blueprintExercises).values({
      id: beId,
      blueprintId: templateId,
      exerciseId: ex.exerciseId,
      order: ex.order ?? i,
      supersetGroup: ex.supersetGroup ?? null,
      notes: ex.notes || "",
      restSeconds: ex.restSeconds ?? null,
    })

    const setsData: Array<{ setNumber: number; setType: string; weight?: number | null; reps?: number | null; rpe?: number | null }> =
      ex.sets && ex.sets.length > 0
        ? ex.sets
        : Array.from({ length: 3 }, (_, j) => ({ setNumber: j + 1, setType: "working" }))
    for (const s of setsData) {
      await db.insert(blueprintSets).values({
        id: crypto.randomUUID(),
        blueprintExerciseId: beId,
        setNumber: s.setNumber,
        setType: s.setType || "working",
        weight: s.weight ?? null,
        reps: s.reps ?? null,
        rpe: s.rpe ?? null,
      })
    }
  }

  const result = await loadTemplate(db, templateId)
  logAudit(c, db, "template.create", "template", templateId, { name: input.name })
  return success(c, result, 201)
})

// GET /v1/templates/:id
templatesRoutes.get("/:id", requireScope("templates:read"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const result = await loadTemplate(db, c.req.param("id"))

  if (!result) return error(c, "not_found", "Template not found", 404)
  if (result.userId !== userId) return error(c, "forbidden", "Forbidden", 403)

  return success(c, result)
})

// PUT /v1/templates/:id
templatesRoutes.put("/:id", requireScope("templates:write"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param("id")
  const body = await c.req.json()
  const input = updateTemplateDto.parse(body)

  const [existing] = await db
    .select()
    .from(workoutBlueprints)
    .where(
      and(
        eq(workoutBlueprints.id, id),
        eq(workoutBlueprints.userId, userId),
        eq(workoutBlueprints.isProgramSource, false),
        isNull(workoutBlueprints.deletedAt),
      ),
    )
    .limit(1)
  if (!existing) return error(c, "not_found", "Template not found", 404)

  const updates: Record<string, unknown> = {}
  if (input.name !== undefined) updates.name = input.name
  if (input.description !== undefined) updates.description = input.description

  if (Object.keys(updates).length > 0) {
    await db.update(workoutBlueprints).set(updates).where(eq(workoutBlueprints.id, id))
  }

  if (input.exercises) {
    await db.delete(blueprintExercises).where(eq(blueprintExercises.blueprintId, id))
    for (let i = 0; i < input.exercises.length; i++) {
      const ex = input.exercises[i]
      const beId = crypto.randomUUID()
      await db.insert(blueprintExercises).values({
        id: beId,
        blueprintId: id,
        exerciseId: ex.exerciseId,
        order: ex.order ?? i,
        supersetGroup: ex.supersetGroup ?? null,
        notes: ex.notes || "",
        restSeconds: ex.restSeconds ?? null,
      })
      const setsData: Array<{ setNumber: number; setType: string; weight?: number | null; reps?: number | null; rpe?: number | null }> =
        ex.sets && ex.sets.length > 0
          ? ex.sets
          : Array.from({ length: 3 }, (_, j) => ({ setNumber: j + 1, setType: "working" }))
      for (const s of setsData) {
        await db.insert(blueprintSets).values({
          id: crypto.randomUUID(),
          blueprintExerciseId: beId,
          setNumber: s.setNumber,
          setType: s.setType || "working",
          weight: s.weight ?? null,
          reps: s.reps ?? null,
          rpe: s.rpe ?? null,
        })
      }
    }
  }

  const result = await loadTemplate(db, id)
  logAudit(c, db, "template.update", "template", id)
  return success(c, result)
})

// DELETE /v1/templates/:id — soft delete.
templatesRoutes.delete("/:id", requireScope("templates:delete"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param("id")

  const [existing] = await db
    .select({ id: workoutBlueprints.id, name: workoutBlueprints.name })
    .from(workoutBlueprints)
    .where(
      and(
        eq(workoutBlueprints.id, id),
        eq(workoutBlueprints.userId, userId),
        eq(workoutBlueprints.isProgramSource, false),
        isNull(workoutBlueprints.deletedAt),
      ),
    )
    .limit(1)
  if (!existing) return error(c, "not_found", "Template not found", 404)

  await db.update(workoutBlueprints).set({ deletedAt: new Date() }).where(eq(workoutBlueprints.id, id))
  logAudit(c, db, "template.delete", "template", id, { name: existing.name })
  return noContent(c)
})
