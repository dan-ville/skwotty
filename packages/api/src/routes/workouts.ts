import { Hono } from "hono"
import { eq, and, desc, gte, lte, inArray, isNull } from "drizzle-orm"
import {
  createWorkoutDto, updateWorkoutDto, listWorkoutsQuery,
  addExerciseDto, updateWorkoutExerciseDto, addSetDto, updateSetDto,
} from "@skwotty/core"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import {
  workouts,
  workoutExercises,
  workoutSets,
  exercises,
  workoutBlueprints,
  blueprintExercises,
  blueprintSets,
} from "../db/schema"
import { checkPersonalRecords } from "../lib/personal-records"
import { success, error, paginated, noContent, parsePagination } from "../lib/response"
import { logAudit } from "../lib/audit"
import { requireScope } from "../middleware/auth"

export const workoutsRoutes = new Hono<AppEnv>()

// Helper: load a single workout with exercises and sets (3 queries, not N+1).
// Soft-deleted workouts are excluded.
async function loadWorkout(db: ReturnType<typeof createDb>, workoutId: string) {
  const [workout] = await db
    .select()
    .from(workouts)
    .where(and(eq(workouts.id, workoutId), isNull(workouts.deletedAt)))
    .limit(1)
  if (!workout) return null

  const weRows = await db
    .select()
    .from(workoutExercises)
    .where(eq(workoutExercises.workoutId, workoutId))
    .orderBy(workoutExercises.order)

  if (weRows.length === 0) return { ...workout, exercises: [] }

  const weIds = weRows.map((we) => we.id)
  const exerciseIds = [...new Set(weRows.map((we) => we.exerciseId))]

  const [allSets, allExercises] = await Promise.all([
    db.select().from(workoutSets).where(inArray(workoutSets.workoutExerciseId, weIds)).orderBy(workoutSets.setNumber),
    db.select().from(exercises).where(inArray(exercises.id, exerciseIds)),
  ])

  const setsMap = new Map<string, typeof allSets>()
  for (const s of allSets) {
    const arr = setsMap.get(s.workoutExerciseId) ?? []
    arr.push(s)
    setsMap.set(s.workoutExerciseId, arr)
  }
  const exerciseMap = new Map(allExercises.map((e) => [e.id, e]))

  return {
    ...workout,
    exercises: weRows.map((we) => ({
      ...we,
      exercise: exerciseMap.get(we.exerciseId) ?? null,
      sets: setsMap.get(we.id) ?? [],
    })),
  }
}

// Helper: load multiple workouts in batch (4 queries total regardless of count)
async function loadWorkoutsBatch(db: ReturnType<typeof createDb>, workoutRows: typeof workouts.$inferSelect[]) {
  if (workoutRows.length === 0) return []

  const workoutIds = workoutRows.map((w) => w.id)

  const weRows = await db
    .select()
    .from(workoutExercises)
    .where(inArray(workoutExercises.workoutId, workoutIds))
    .orderBy(workoutExercises.order)

  if (weRows.length === 0) {
    return workoutRows.map((w) => ({ ...w, exercises: [] }))
  }

  const weIds = weRows.map((we) => we.id)
  const exerciseIds = [...new Set(weRows.map((we) => we.exerciseId))]

  const [allSets, allExercises] = await Promise.all([
    db.select().from(workoutSets).where(inArray(workoutSets.workoutExerciseId, weIds)).orderBy(workoutSets.setNumber),
    db.select().from(exercises).where(inArray(exercises.id, exerciseIds)),
  ])

  const setsMap = new Map<string, typeof allSets>()
  for (const s of allSets) {
    const arr = setsMap.get(s.workoutExerciseId) ?? []
    arr.push(s)
    setsMap.set(s.workoutExerciseId, arr)
  }
  const exerciseMap = new Map(allExercises.map((e) => [e.id, e]))
  const weByWorkout = new Map<string, typeof weRows>()
  for (const we of weRows) {
    const arr = weByWorkout.get(we.workoutId) ?? []
    arr.push(we)
    weByWorkout.set(we.workoutId, arr)
  }

  return workoutRows.map((w) => ({
    ...w,
    exercises: (weByWorkout.get(w.id) ?? []).map((we) => ({
      ...we,
      exercise: exerciseMap.get(we.exerciseId) ?? null,
      sets: setsMap.get(we.id) ?? [],
    })),
  }))
}

// GET /v1/workouts
workoutsRoutes.get("/", requireScope("workouts:read"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const { limit, offset } = parsePagination(c)

  const filters = listWorkoutsQuery.parse({
    status: c.req.query("status") || undefined,
    from: c.req.query("from") || undefined,
    to: c.req.query("to") || undefined,
  })

  const conditions = [eq(workouts.userId, userId), isNull(workouts.deletedAt)]
  if (filters.status) conditions.push(eq(workouts.status, filters.status))
  if (filters.from) conditions.push(gte(workouts.createdAt, new Date(filters.from)))
  if (filters.to) conditions.push(lte(workouts.createdAt, new Date(filters.to)))

  const allRows = await db
    .select()
    .from(workouts)
    .where(and(...conditions))
    .orderBy(desc(workouts.createdAt))

  const total = allRows.length
  const page = allRows.slice(offset, offset + limit)

  const results = await loadWorkoutsBatch(db, page)

  return paginated(c, results, total, limit, offset)
})

// POST /v1/workouts
workoutsRoutes.post("/", requireScope("workouts:write"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json()
  const input = createWorkoutDto.parse(body)

  const workoutId = crypto.randomUUID()

  // Clone from blueprint if provided
  if (input.sourceBlueprintId) {
    const [blueprint] = await db
      .select()
      .from(workoutBlueprints)
      .where(and(eq(workoutBlueprints.id, input.sourceBlueprintId), isNull(workoutBlueprints.deletedAt)))
      .limit(1)
    if (!blueprint) return error(c, "not_found", "Source blueprint not found", 404)

    const beRows = await db
      .select()
      .from(blueprintExercises)
      .where(eq(blueprintExercises.blueprintId, input.sourceBlueprintId))
      .orderBy(blueprintExercises.order)

    await db.insert(workouts).values({
      id: workoutId,
      userId,
      name: input.name || blueprint.name,
      description: input.description || blueprint.description,
      status: input.status || "in_progress",
      startedAt: input.status === "in_progress" ? new Date() : null,
      sourceBlueprintId: input.sourceBlueprintId,
    })

    for (const be of beRows) {
      const weId = crypto.randomUUID()
      await db.insert(workoutExercises).values({
        id: weId,
        workoutId,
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

      const bSets = await db
        .select()
        .from(blueprintSets)
        .where(eq(blueprintSets.blueprintExerciseId, be.id))
        .orderBy(blueprintSets.setNumber)
      for (const set of bSets) {
        await db.insert(workoutSets).values({
          id: crypto.randomUUID(),
          workoutExerciseId: weId,
          setNumber: set.setNumber,
          setType: set.setType,
          weight: set.weight,
          reps: set.reps,
          rpe: set.rpe,
          rir: set.rir,
          prescribedPct1rm: set.prescribedPct1rm,
          isBodyweight: set.isBodyweight,
        })
      }
    }
  } else {
    await db.insert(workouts).values({
      id: workoutId,
      userId,
      name: input.name || "Workout",
      description: input.description || "",
      status: input.status || "in_progress",
      startedAt: (input.status || "in_progress") === "in_progress" ? new Date() : null,
      notes: input.notes || "",
      bodyweight: input.bodyweight ?? null,
    })

    if (input.exercises) {
      for (let i = 0; i < input.exercises.length; i++) {
        const ex = input.exercises[i]
        const weId = crypto.randomUUID()
        await db.insert(workoutExercises).values({
          id: weId,
          workoutId,
          exerciseId: ex.exerciseId,
          order: ex.order ?? i,
          supersetGroup: ex.supersetGroup ?? null,
          notes: ex.notes || "",
          restSeconds: ex.restSeconds ?? null,
        })

        const setsData = ex.sets ?? [{ setNumber: 1, setType: "working" as const }]
        for (const s of setsData) {
          await db.insert(workoutSets).values({
            id: crypto.randomUUID(),
            workoutExerciseId: weId,
            setNumber: s.setNumber,
            setType: s.setType || "working",
            weight: s.weight ?? null,
            reps: s.reps ?? null,
            rpe: s.rpe ?? null,
            rir: s.rir ?? null,
            prescribedPct1rm: s.prescribedPct1rm ?? null,
            isBodyweight: s.isBodyweight ?? false,
            durationSec: s.durationSec ?? null,
          })
        }
      }
    }
  }

  const result = await loadWorkout(db, workoutId)
  logAudit(c, db, "workout.create", "workout", workoutId, {
    name: result?.name,
    fromBlueprintId: input.sourceBlueprintId ?? null,
  })
  return success(c, result, 201)
})

// GET /v1/workouts/:id
workoutsRoutes.get("/:id", requireScope("workouts:read"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const result = await loadWorkout(db, c.req.param("id"))

  if (!result) return error(c, "not_found", "Workout not found", 404)
  if (result.userId !== userId) return error(c, "forbidden", "Forbidden", 403)

  return success(c, result)
})

// PUT /v1/workouts/:id
workoutsRoutes.put("/:id", requireScope("workouts:write"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param("id")
  const body = await c.req.json()
  const input = updateWorkoutDto.parse(body)

  const [existing] = await db.select().from(workouts).where(and(eq(workouts.id, id), eq(workouts.userId, userId), isNull(workouts.deletedAt))).limit(1)
  if (!existing) return error(c, "not_found", "Workout not found", 404)

  const updates: Record<string, unknown> = {}
  if (input.name !== undefined) updates.name = input.name
  if (input.description !== undefined) updates.description = input.description
  if (input.notes !== undefined) updates.notes = input.notes
  if (input.bodyweight !== undefined) updates.bodyweight = input.bodyweight
  if (input.startedAt !== undefined) updates.startedAt = new Date(input.startedAt)
  if (input.completedAt !== undefined) updates.completedAt = new Date(input.completedAt)

  if (input.status !== undefined) {
    updates.status = input.status
    if (input.status === "in_progress" && !existing.startedAt) {
      updates.startedAt = new Date()
    }
    if (input.status === "completed") {
      const now = new Date()
      updates.completedAt = now
      if (existing.startedAt) {
        updates.durationSec = Math.max(0, Math.floor((now.getTime() - new Date(existing.startedAt).getTime()) / 1000))
      }
    }
  }

  if (Object.keys(updates).length > 0) {
    await db.update(workouts).set(updates).where(eq(workouts.id, id))
  }

  // Handle full exercise replacement if provided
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
      const setsData = ex.sets ?? [{ setNumber: 1, setType: "working" as const }]
      for (const s of setsData) {
        await db.insert(workoutSets).values({
          id: crypto.randomUUID(),
          workoutExerciseId: weId,
          setNumber: s.setNumber,
          setType: s.setType || "working",
          weight: s.weight ?? null,
          reps: s.reps ?? null,
          rpe: s.rpe ?? null,
          rir: s.rir ?? null,
          prescribedPct1rm: s.prescribedPct1rm ?? null,
          isBodyweight: s.isBodyweight ?? false,
          durationSec: s.durationSec ?? null,
        })
      }
    }
  }

  const result = await loadWorkout(db, id)

  if (input.status === "completed" && result) {
    await checkPersonalRecords(db, result, id, userId)
    logAudit(c, db, "workout.complete", "workout", id, { name: result.name })
  } else {
    logAudit(c, db, "workout.update", "workout", id, { fields: Object.keys(updates) })
  }

  return success(c, result)
})

// DELETE /v1/workouts/:id — soft delete. The row is retained with deletedAt set
// so a future purge job can hard-delete after a retention window.
workoutsRoutes.delete("/:id", requireScope("workouts:delete"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param("id")

  const [existing] = await db
    .select({ id: workouts.id, name: workouts.name })
    .from(workouts)
    .where(and(eq(workouts.id, id), eq(workouts.userId, userId), isNull(workouts.deletedAt)))
    .limit(1)
  if (!existing) return error(c, "not_found", "Workout not found", 404)

  await db.update(workouts).set({ deletedAt: new Date() }).where(eq(workouts.id, id))
  logAudit(c, db, "workout.delete", "workout", id, { name: existing.name })
  return noContent(c)
})

// ── Workout Exercises ──

// POST /v1/workouts/:id/exercises
workoutsRoutes.post("/:id/exercises", requireScope("workouts:write"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const workoutId = c.req.param("id")
  const body = await c.req.json()
  const input = addExerciseDto.parse(body)

  const [workout] = await db.select({ id: workouts.id }).from(workouts).where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId), isNull(workouts.deletedAt))).limit(1)
  if (!workout) return error(c, "not_found", "Workout not found", 404)

  // Get current max order
  const existingExercises = await db.select({ order: workoutExercises.order }).from(workoutExercises).where(eq(workoutExercises.workoutId, workoutId))
  const maxOrder = existingExercises.reduce((max, e) => Math.max(max, e.order), -1)

  const weId = crypto.randomUUID()
  const [exerciseInfo] = await db.select().from(exercises).where(eq(exercises.id, input.exerciseId)).limit(1)

  await db.insert(workoutExercises).values({
    id: weId,
    workoutId,
    exerciseId: input.exerciseId,
    order: maxOrder + 1,
    supersetGroup: input.supersetGroup ?? null,
    notes: input.notes || "",
    isWarmup: input.isWarmup ?? false,
    isBodyweight: exerciseInfo?.isBodyweight ?? false,
  })

  // Create default sets
  const numSets = input.sets ?? 1
  for (let i = 0; i < numSets; i++) {
    await db.insert(workoutSets).values({
      id: crypto.randomUUID(),
      workoutExerciseId: weId,
      setNumber: i + 1,
      setType: "working",
      isBodyweight: exerciseInfo?.isBodyweight ?? false,
    })
  }

  const sets = await db.select().from(workoutSets).where(eq(workoutSets.workoutExerciseId, weId)).orderBy(workoutSets.setNumber)
  const [we] = await db.select().from(workoutExercises).where(eq(workoutExercises.id, weId)).limit(1)

  return success(c, { ...we!, exercise: exerciseInfo, sets }, 201)
})

// PUT /v1/workouts/:id/exercises/:entryId
workoutsRoutes.put("/:id/exercises/:entryId", requireScope("workouts:write"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const workoutId = c.req.param("id")
  const entryId = c.req.param("entryId")
  const body = await c.req.json()
  const input = updateWorkoutExerciseDto.parse(body)

  const [workout] = await db.select({ id: workouts.id }).from(workouts).where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId), isNull(workouts.deletedAt))).limit(1)
  if (!workout) return error(c, "not_found", "Workout not found", 404)

  const updates: Record<string, unknown> = {}
  if (input.order !== undefined) updates.order = input.order
  if (input.supersetGroup !== undefined) updates.supersetGroup = input.supersetGroup
  if (input.notes !== undefined) updates.notes = input.notes
  if (input.restSeconds !== undefined) updates.restSeconds = input.restSeconds
  if (input.weightUnit !== undefined) updates.weightUnit = input.weightUnit
  if (input.isBodyweight !== undefined) updates.isBodyweight = input.isBodyweight
  if (input.trackDuration !== undefined) updates.trackDuration = input.trackDuration

  if (Object.keys(updates).length > 0) {
    await db.update(workoutExercises).set(updates).where(eq(workoutExercises.id, entryId))
  }

  const [we] = await db.select().from(workoutExercises).where(eq(workoutExercises.id, entryId)).limit(1)
  if (!we) return error(c, "not_found", "Exercise entry not found", 404)

  const [exercise] = await db.select().from(exercises).where(eq(exercises.id, we.exerciseId)).limit(1)
  const sets = await db.select().from(workoutSets).where(eq(workoutSets.workoutExerciseId, entryId)).orderBy(workoutSets.setNumber)

  return success(c, { ...we, exercise, sets })
})

// DELETE /v1/workouts/:id/exercises/:entryId
// Nested removal — uses workouts:write rather than workouts:delete so scripts
// that compose workouts can drop an exercise without holding delete scope on
// the parent workout. workouts:delete only gates removing entire workouts.
workoutsRoutes.delete("/:id/exercises/:entryId", requireScope("workouts:write"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const workoutId = c.req.param("id")
  const entryId = c.req.param("entryId")

  const [workout] = await db.select({ id: workouts.id }).from(workouts).where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId), isNull(workouts.deletedAt))).limit(1)
  if (!workout) return error(c, "not_found", "Workout not found", 404)

  await db.delete(workoutExercises).where(eq(workoutExercises.id, entryId))
  return noContent(c)
})

// ── Workout Sets ──

// POST /v1/workouts/:id/exercises/:entryId/sets
workoutsRoutes.post("/:id/exercises/:entryId/sets", requireScope("workouts:write"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const workoutId = c.req.param("id")
  const entryId = c.req.param("entryId")
  const body = await c.req.json()
  const input = addSetDto.parse(body)

  const [workout] = await db.select({ id: workouts.id }).from(workouts).where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId), isNull(workouts.deletedAt))).limit(1)
  if (!workout) return error(c, "not_found", "Workout not found", 404)

  // Get next set number
  const existingSets = await db.select({ setNumber: workoutSets.setNumber }).from(workoutSets).where(eq(workoutSets.workoutExerciseId, entryId))
  const maxSetNum = existingSets.reduce((max, s) => Math.max(max, s.setNumber), 0)

  const setId = crypto.randomUUID()
  await db.insert(workoutSets).values({
    id: setId,
    workoutExerciseId: entryId,
    setNumber: input.setNumber ?? maxSetNum + 1,
    setType: input.setType || "working",
    weight: input.weight ?? null,
    reps: input.reps ?? null,
    rpe: input.rpe ?? null,
    rir: input.rir ?? null,
    prescribedPct1rm: input.prescribedPct1rm ?? null,
    isBodyweight: input.isBodyweight ?? false,
    durationSec: input.durationSec ?? null,
  })

  const [result] = await db.select().from(workoutSets).where(eq(workoutSets.id, setId)).limit(1)
  return success(c, result, 201)
})

// PUT /v1/workouts/:id/exercises/:entryId/sets/:setId
workoutsRoutes.put("/:id/exercises/:entryId/sets/:setId", requireScope("workouts:write"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const workoutId = c.req.param("id")
  const setId = c.req.param("setId")
  const body = await c.req.json()
  const input = updateSetDto.parse(body)

  const [workout] = await db.select({ id: workouts.id }).from(workouts).where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId), isNull(workouts.deletedAt))).limit(1)
  if (!workout) return error(c, "not_found", "Workout not found", 404)

  const updates: Record<string, unknown> = {}
  if (input.setType !== undefined) updates.setType = input.setType
  if (input.weight !== undefined) updates.weight = input.weight
  if (input.reps !== undefined) updates.reps = input.reps
  if (input.rpe !== undefined) updates.rpe = input.rpe
  if (input.rir !== undefined) updates.rir = input.rir
  if (input.prescribedPct1rm !== undefined) updates.prescribedPct1rm = input.prescribedPct1rm
  if (input.isBodyweight !== undefined) updates.isBodyweight = input.isBodyweight
  if (input.durationSec !== undefined) updates.durationSec = input.durationSec
  if (input.completed !== undefined) {
    updates.completed = input.completed
    if (input.completed) updates.completedAt = new Date()
  }

  if (Object.keys(updates).length > 0) {
    await db.update(workoutSets).set(updates).where(eq(workoutSets.id, setId))
  }

  const [result] = await db.select().from(workoutSets).where(eq(workoutSets.id, setId)).limit(1)
  if (!result) return error(c, "not_found", "Set not found", 404)
  return success(c, result)
})

// DELETE /v1/workouts/:id/exercises/:entryId/sets/:setId — nested set removal,
// gated by workouts:write (see DELETE /:id/exercises/:entryId comment).
workoutsRoutes.delete("/:id/exercises/:entryId/sets/:setId", requireScope("workouts:write"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const workoutId = c.req.param("id")
  const setId = c.req.param("setId")

  const [workout] = await db.select({ id: workouts.id }).from(workouts).where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId), isNull(workouts.deletedAt))).limit(1)
  if (!workout) return error(c, "not_found", "Workout not found", 404)

  await db.delete(workoutSets).where(eq(workoutSets.id, setId))
  return noContent(c)
})
