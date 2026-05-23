import { Hono } from "hono"
import { eq, and, isNull } from "drizzle-orm"
import { CreateBlueprintInputSchema, UpdateBlueprintInputSchema } from "@skwotty/core"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import { workoutBlueprints, blueprintExercises, blueprintSets, exercises } from "../db/schema"
import { success, error, paginated, noContent, parsePagination } from "../lib/response"
import { logAudit } from "../lib/audit"
import { requireScope } from "../middleware/auth"

export const blueprintsRoutes = new Hono<AppEnv>()

async function loadBlueprint(db: ReturnType<typeof createDb>, id: string) {
  const [blueprint] = await db
    .select()
    .from(workoutBlueprints)
    .where(and(eq(workoutBlueprints.id, id), isNull(workoutBlueprints.deletedAt)))
    .limit(1)
  if (!blueprint) return null

  const beRows = await db.select().from(blueprintExercises).where(eq(blueprintExercises.blueprintId, id)).orderBy(blueprintExercises.order)

  const exercisesWithSets = await Promise.all(
    beRows.map(async (be) => {
      const sets = await db.select().from(blueprintSets).where(eq(blueprintSets.blueprintExerciseId, be.id)).orderBy(blueprintSets.setNumber)
      const [exercise] = await db.select().from(exercises).where(eq(exercises.id, be.exerciseId)).limit(1)
      return { ...be, exercise: exercise ?? null, sets }
    }),
  )

  return { ...blueprint, exercises: exercisesWithSets }
}

// GET /v1/blueprints — list user-facing blueprints (is_program_source = false)
blueprintsRoutes.get("/", requireScope("blueprints:read"), async (c) => {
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

  const results = await Promise.all(page.map((b) => loadBlueprint(db, b.id)))
  return paginated(c, results.filter(Boolean), total, limit, offset)
})

// POST /v1/blueprints
blueprintsRoutes.post("/", requireScope("blueprints:write"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = CreateBlueprintInputSchema.parse(body)

  const blueprintId = crypto.randomUUID()
  await db.insert(workoutBlueprints).values({
    id: blueprintId,
    userId,
    name: input.name,
    description: input.description ?? "",
    notes: input.notes ?? "",
    workoutType: input.workoutType ?? "strength",
    isProgramSource: false,
  })

  for (let i = 0; i < input.exercises.length; i++) {
    const ex = input.exercises[i]
    const beId = crypto.randomUUID()
    await db.insert(blueprintExercises).values({
      id: beId,
      blueprintId,
      exerciseId: ex.exerciseId,
      order: ex.order ?? i,
      supersetGroup: ex.supersetGroup ?? null,
      notes: ex.notes ?? "",
      isWarmup: ex.isWarmup ?? false,
      restSeconds: ex.restSeconds ?? null,
      weightUnit: ex.weightUnit ?? "lbs",
      isBodyweight: ex.isBodyweight ?? false,
      trackDuration: ex.trackDuration ?? false,
    })

    const setsData: Array<{
      setNumber: number
      setType?: string
      weight?: number | null
      reps?: number | null
      rpe?: number | null
      rir?: number | null
      prescribedPct1rm?: number | null
      isBodyweight?: boolean
    }> = ex.sets && ex.sets.length > 0
      ? ex.sets
      : Array.from({ length: 3 }, (_, j) => ({ setNumber: j + 1 }))
    for (const s of setsData) {
      await db.insert(blueprintSets).values({
        id: crypto.randomUUID(),
        blueprintExerciseId: beId,
        setNumber: s.setNumber,
        setType: s.setType ?? "working",
        weight: s.weight ?? null,
        reps: s.reps ?? null,
        rpe: s.rpe ?? null,
        rir: s.rir ?? null,
        prescribedPct1rm: s.prescribedPct1rm ?? null,
        isBodyweight: s.isBodyweight ?? false,
      })
    }
  }

  const result = await loadBlueprint(db, blueprintId)
  logAudit(c, db, "blueprint.create", "blueprint", blueprintId, { name: input.name })
  return success(c, result, 201)
})

// GET /v1/blueprints/:id
blueprintsRoutes.get("/:id", requireScope("blueprints:read"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const result = await loadBlueprint(db, c.req.param("id"))

  if (!result) return error(c, "not_found", "Blueprint not found", 404)
  if (result.userId !== userId) return error(c, "forbidden", "Forbidden", 403)

  return success(c, result)
})

// PUT /v1/blueprints/:id
blueprintsRoutes.put("/:id", requireScope("blueprints:write"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param("id")
  const body = await c.req.json()
  const input = UpdateBlueprintInputSchema.parse(body)

  const [existing] = await db
    .select()
    .from(workoutBlueprints)
    .where(and(eq(workoutBlueprints.id, id), eq(workoutBlueprints.userId, userId), isNull(workoutBlueprints.deletedAt)))
    .limit(1)
  if (!existing) return error(c, "not_found", "Blueprint not found", 404)

  const updates: Record<string, unknown> = {}
  if (input.name !== undefined) updates.name = input.name
  if (input.description !== undefined) updates.description = input.description
  if (input.notes !== undefined) updates.notes = input.notes
  if (input.workoutType !== undefined) updates.workoutType = input.workoutType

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
        notes: ex.notes ?? "",
        isWarmup: ex.isWarmup ?? false,
        restSeconds: ex.restSeconds ?? null,
        weightUnit: ex.weightUnit ?? "lbs",
        isBodyweight: ex.isBodyweight ?? false,
        trackDuration: ex.trackDuration ?? false,
      })

      const setsData: Array<{
        setNumber: number
        setType?: string
        weight?: number | null
        reps?: number | null
        rpe?: number | null
        rir?: number | null
        prescribedPct1rm?: number | null
        isBodyweight?: boolean
      }> = ex.sets && ex.sets.length > 0
        ? ex.sets
        : Array.from({ length: 3 }, (_, j) => ({ setNumber: j + 1 }))
      for (const s of setsData) {
        await db.insert(blueprintSets).values({
          id: crypto.randomUUID(),
          blueprintExerciseId: beId,
          setNumber: s.setNumber,
          setType: s.setType ?? "working",
          weight: s.weight ?? null,
          reps: s.reps ?? null,
          rpe: s.rpe ?? null,
          rir: s.rir ?? null,
          prescribedPct1rm: s.prescribedPct1rm ?? null,
          isBodyweight: s.isBodyweight ?? false,
        })
      }
    }
  }

  const result = await loadBlueprint(db, id)
  logAudit(c, db, "blueprint.update", "blueprint", id)
  return success(c, result)
})

// DELETE /v1/blueprints/:id — soft delete.
blueprintsRoutes.delete("/:id", requireScope("blueprints:delete"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param("id")

  const [existing] = await db
    .select({ id: workoutBlueprints.id, name: workoutBlueprints.name })
    .from(workoutBlueprints)
    .where(and(eq(workoutBlueprints.id, id), eq(workoutBlueprints.userId, userId), isNull(workoutBlueprints.deletedAt)))
    .limit(1)
  if (!existing) return error(c, "not_found", "Blueprint not found", 404)

  await db.update(workoutBlueprints).set({ deletedAt: new Date() }).where(eq(workoutBlueprints.id, id))
  logAudit(c, db, "blueprint.delete", "blueprint", id, { name: existing.name })
  return noContent(c)
})
