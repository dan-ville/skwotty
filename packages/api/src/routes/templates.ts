import { Hono } from "hono"
import { eq, and } from "drizzle-orm"
import { createTemplateDto, updateTemplateDto } from "@skwotty/core"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import { workouts, workoutExercises, workoutSets, exercises } from "../db/schema"
import { success, error, paginated, noContent, parsePagination } from "../lib/response"

export const templatesRoutes = new Hono<AppEnv>()

async function loadTemplate(db: ReturnType<typeof createDb>, id: string) {
  const [workout] = await db.select().from(workouts).where(and(eq(workouts.id, id), eq(workouts.status, "template"))).limit(1)
  if (!workout) return null

  const weRows = await db.select().from(workoutExercises).where(eq(workoutExercises.workoutId, id)).orderBy(workoutExercises.order)

  const exercisesWithSets = await Promise.all(
    weRows.map(async (we) => {
      const sets = await db.select().from(workoutSets).where(eq(workoutSets.workoutExerciseId, we.id)).orderBy(workoutSets.setNumber)
      const [exercise] = await db.select().from(exercises).where(eq(exercises.id, we.exerciseId)).limit(1)
      return { ...we, exercise: exercise ?? null, sets }
    }),
  )

  return { ...workout, exercises: exercisesWithSets }
}

// GET /v1/templates
templatesRoutes.get("/", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const { limit, offset } = parsePagination(c)

  const allRows = await db.select().from(workouts).where(and(eq(workouts.userId, userId), eq(workouts.status, "template"))).orderBy(workouts.name)
  const total = allRows.length
  const page = allRows.slice(offset, offset + limit)

  const results = await Promise.all(page.map((w) => loadTemplate(db, w.id)))
  return paginated(c, results.filter(Boolean), total, limit, offset)
})

// POST /v1/templates
templatesRoutes.post("/", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = createTemplateDto.parse(body)

  const templateId = crypto.randomUUID()
  await db.insert(workouts).values({
    id: templateId,
    userId,
    name: input.name,
    description: input.description,
    status: "template",
  })

  for (let i = 0; i < input.exercises.length; i++) {
    const ex = input.exercises[i]
    const weId = crypto.randomUUID()
    await db.insert(workoutExercises).values({
      id: weId,
      workoutId: templateId,
      exerciseId: ex.exerciseId,
      order: ex.order ?? i,
      supersetGroup: ex.supersetGroup ?? null,
      notes: ex.notes || "",
      restSeconds: ex.restSeconds ?? null,
    })

    const setsData: Array<{ setNumber: number; setType: string; weight?: number | null; reps?: number | null; rpe?: number | null }> =
      ex.sets && ex.sets.length > 0 ? ex.sets : Array.from({ length: 3 }, (_, j) => ({ setNumber: j + 1, setType: "working" }))
    for (const s of setsData) {
      await db.insert(workoutSets).values({
        id: crypto.randomUUID(),
        workoutExerciseId: weId,
        setNumber: s.setNumber,
        setType: s.setType || "working",
        weight: s.weight ?? null,
        reps: s.reps ?? null,
        rpe: s.rpe ?? null,
      })
    }
  }

  const result = await loadTemplate(db, templateId)
  return success(c, result, 201)
})

// GET /v1/templates/:id
templatesRoutes.get("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const result = await loadTemplate(db, c.req.param("id"))

  if (!result) return error(c, "not_found", "Template not found", 404)
  if (result.userId !== userId) return error(c, "forbidden", "Forbidden", 403)

  return success(c, result)
})

// PUT /v1/templates/:id
templatesRoutes.put("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param("id")
  const body = await c.req.json()
  const input = updateTemplateDto.parse(body)

  const [existing] = await db.select().from(workouts).where(and(eq(workouts.id, id), eq(workouts.userId, userId), eq(workouts.status, "template"))).limit(1)
  if (!existing) return error(c, "not_found", "Template not found", 404)

  const updates: Record<string, unknown> = {}
  if (input.name !== undefined) updates.name = input.name
  if (input.description !== undefined) updates.description = input.description

  if (Object.keys(updates).length > 0) {
    await db.update(workouts).set(updates).where(eq(workouts.id, id))
  }

  if (input.exercises) {
    await db.delete(workoutExercises).where(eq(workoutExercises.workoutId, id))
    for (let i = 0; i < input.exercises.length; i++) {
      const ex = input.exercises[i]
      const weId = crypto.randomUUID()
      await db.insert(workoutExercises).values({
        id: weId,
        workoutId: id,
        exerciseId: ex.exerciseId,
        order: ex.order ?? i,
        supersetGroup: ex.supersetGroup ?? null,
        notes: ex.notes || "",
        restSeconds: ex.restSeconds ?? null,
      })
      const setsData: Array<{ setNumber: number; setType: string; weight?: number | null; reps?: number | null; rpe?: number | null }> =
      ex.sets && ex.sets.length > 0 ? ex.sets : Array.from({ length: 3 }, (_, j) => ({ setNumber: j + 1, setType: "working" }))
      for (const s of setsData) {
        await db.insert(workoutSets).values({
          id: crypto.randomUUID(),
          workoutExerciseId: weId,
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
  return success(c, result)
})

// DELETE /v1/templates/:id
templatesRoutes.delete("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param("id")

  const [existing] = await db.select({ id: workouts.id }).from(workouts).where(and(eq(workouts.id, id), eq(workouts.userId, userId), eq(workouts.status, "template"))).limit(1)
  if (!existing) return error(c, "not_found", "Template not found", 404)

  await db.delete(workouts).where(eq(workouts.id, id))
  return noContent(c)
})
