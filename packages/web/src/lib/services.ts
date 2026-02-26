/**
 * Local service layer — replaces the HTTP API client.
 * Queries the local SQLite database (via sqlocal) directly.
 * Returns the same response shapes that hooks/components expect.
 */
import type { SQLocal } from "sqlocal"
import type {
  Exercise,
  WorkoutData,
  WorkoutListItem,
  WorkoutExerciseData,
  SetData,
  UserSettings,
  AnalyticsData,
  PreviousSetData,
  CreateWorkoutInput,
  UpdateWorkoutInput,
  CreateExerciseInput,
  AddExerciseInput,
  AddSetInput,
  UpdateSetInput,
  UpdateExerciseSettingsInput,
} from "./api/types"

function genId(): string {
  return crypto.randomUUID()
}

function nowISO(): string {
  return new Date().toISOString()
}

// Helper: escape single quotes for SQL
function esc(s: string): string {
  return s.replace(/'/g, "''")
}

// Helper: sq.exec() returns { rows, columns, numAffectedRows } where rows are arrays.
// Zip columns with row values to produce objects with named keys.
async function query(sq: SQLocal, sql: string): Promise<any[]> {
  const result = await sq.exec(sql) as any
  if (!result?.columns || !result?.rows) return []
  const { columns, rows } = result
  return rows.map((row: any[]) => {
    const obj: any = {}
    for (let i = 0; i < columns.length; i++) {
      obj[columns[i]] = row[i]
    }
    return obj
  })
}

// Map raw SQLite row to Exercise type
function mapExercise(row: any): Exercise {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    primaryMuscles: row.primary_muscles,
    secondaryMuscles: row.secondary_muscles,
    equipment: row.equipment,
    instructions: row.instructions || "",
    isCustom: !!row.is_custom,
    isBodyweight: !!row.is_bodyweight,
  }
}

// Map raw SQLite row to SetData type
function mapSet(row: any): SetData {
  return {
    id: row.id,
    setNumber: row.set_number,
    setType: row.set_type,
    weight: row.weight,
    reps: row.reps,
    rpe: row.rpe,
    rir: row.rir,
    completed: !!row.completed,
    isBodyweight: !!row.is_bodyweight,
  }
}

// Load full workout exercises with sets
async function loadWorkoutExercises(sq: SQLocal, workoutId: string): Promise<WorkoutExerciseData[]> {
  const exercises = await query(sq,
    `SELECT we.*, e.name as exercise_name, e.equipment as exercise_equipment, e.is_bodyweight as exercise_is_bodyweight
     FROM workout_exercises we
     JOIN exercises e ON e.id = we.exercise_id
     WHERE we.workout_id = '${workoutId}'
     ORDER BY we."order"`
  )

  const result: WorkoutExerciseData[] = []
  for (const ex of exercises) {
    const sets = await query(sq,
      `SELECT * FROM workout_sets WHERE workout_exercise_id = '${ex.id}' ORDER BY set_number`
    )

    result.push({
      id: ex.id,
      order: ex.order,
      supersetGroup: ex.superset_group,
      notes: ex.notes || "",
      isWarmup: !!ex.is_warmup,
      restSeconds: ex.rest_seconds,
      weightUnit: ex.weight_unit || "lbs",
      exercise: {
        id: ex.exercise_id,
        name: ex.exercise_name,
        equipment: ex.exercise_equipment,
        isBodyweight: !!ex.exercise_is_bodyweight,
      },
      sets: sets.map(mapSet),
    })
  }

  return result
}

// Copy exercises from a source workout
async function copyExercisesFromSource(sq: SQLocal, sourceId: string, targetId: string): Promise<void> {
  const exercises = await query(sq,
    `SELECT * FROM workout_exercises WHERE workout_id = '${sourceId}' ORDER BY "order"`
  )

  for (const ex of exercises) {
    const weId = genId()
    await sq.exec(
      `INSERT INTO workout_exercises (id, workout_id, exercise_id, "order", superset_group, notes, is_warmup, rest_seconds, weight_unit)
       VALUES ('${weId}', '${targetId}', '${ex.exercise_id}', ${ex.order}, ${ex.superset_group ?? "NULL"}, '${esc(ex.notes || "")}', ${ex.is_warmup ? 1 : 0}, ${ex.rest_seconds ?? "NULL"}, '${ex.weight_unit || "lbs"}')`
    )

    const sets = await query(sq,
      `SELECT * FROM workout_sets WHERE workout_exercise_id = '${ex.id}' ORDER BY set_number`
    )

    for (const s of sets) {
      await sq.exec(
        `INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, weight, reps, rpe, is_bodyweight)
         VALUES ('${genId()}', '${weId}', ${s.set_number}, '${s.set_type}', ${s.weight ?? "NULL"}, ${s.reps ?? "NULL"}, ${s.rpe ?? "NULL"}, ${s.is_bodyweight ? 1 : 0})`
      )
    }
  }
}

export function createLocalServices(sq: SQLocal, userId: string) {
  const exercises = {
    async list(filters?: { search?: string; category?: string; muscle?: string; equipment?: string }): Promise<Exercise[]> {
      let sql = `SELECT * FROM exercises WHERE (user_id IS NULL OR user_id = '${userId}')`
      if (filters?.category) sql += ` AND category = '${filters.category}'`
      if (filters?.equipment) sql += ` AND equipment = '${filters.equipment}'`
      if (filters?.search) sql += ` AND name LIKE '%${filters.search}%'`
      if (filters?.muscle) sql += ` AND (primary_muscles LIKE '%${filters.muscle}%')`
      sql += ` ORDER BY name`

      const rows = await query(sq, sql)
      return rows.map(mapExercise)
    },

    async create(input: CreateExerciseInput): Promise<Exercise> {
      const id = genId()
      await sq.exec(
        `INSERT INTO exercises (id, user_id, name, category, primary_muscles, secondary_muscles, equipment, instructions, is_custom, is_bodyweight)
         VALUES ('${id}', '${userId}', '${esc(input.name)}', '${esc(input.category)}', '${JSON.stringify(input.primaryMuscles)}', '${JSON.stringify(input.secondaryMuscles)}', '${esc(input.equipment)}', '${esc(input.instructions)}', 1, ${input.isBodyweight ? 1 : 0})`
      )
      const rows = await query(sq, `SELECT * FROM exercises WHERE id = '${id}'`)
      return mapExercise(rows[0])
    },

    async remove(id: string): Promise<void> {
      await sq.exec(`DELETE FROM exercises WHERE id = '${id}' AND user_id = '${userId}'`)
    },
  }

  const workouts = {
    async list(status?: string): Promise<WorkoutListItem[]> {
      let sql = `SELECT * FROM workouts WHERE user_id = '${userId}'`
      if (status) sql += ` AND status = '${status}'`
      sql += ` ORDER BY started_at DESC, rowid DESC`

      const rows = await query(sq, sql)
      const result: WorkoutListItem[] = []

      for (const w of rows) {
        const exRows = await query(sq,
          `SELECT we.*, e.name as exercise_name, e.equipment as exercise_equipment
           FROM workout_exercises we
           JOIN exercises e ON e.id = we.exercise_id
           WHERE we.workout_id = '${w.id}'
           ORDER BY we."order"`
        )

        const exerciseData = []
        for (const ex of exRows) {
          const sets = await query(sq,
            `SELECT * FROM workout_sets WHERE workout_exercise_id = '${ex.id}' ORDER BY set_number`
          )
          exerciseData.push({
            id: ex.id,
            order: ex.order,
            exercise: { name: ex.exercise_name, equipment: ex.exercise_equipment },
            sets: sets.map((s: any) => ({
              setType: s.set_type,
              completed: !!s.completed,
              weight: s.weight,
              reps: s.reps,
            })),
          })
        }

        result.push({
          id: w.id,
          name: w.name,
          description: w.description,
          status: w.status,
          startedAt: w.started_at,
          completedAt: w.completed_at,
          durationSec: w.duration_sec,
          lastUsedAt: w.last_used_at,
          programWorkoutId: w.program_workout_id,
          sourceWorkoutId: w.source_workout_id,
          exercises: exerciseData,
        })
      }

      return result
    },

    async getById(id: string): Promise<WorkoutData | null> {
      const rows = await query(sq, `SELECT * FROM workouts WHERE id = '${id}' AND user_id = '${userId}'`)
      if (rows.length === 0) return null
      const w = rows[0]

      const exs = await loadWorkoutExercises(sq, id)

      return {
        id: w.id,
        name: w.name,
        description: w.description,
        status: w.status,
        startedAt: w.started_at,
        completedAt: w.completed_at,
        durationSec: w.duration_sec,
        notes: w.notes,
        bodyweight: w.bodyweight,
        lastUsedAt: w.last_used_at,
        sourceWorkoutId: w.source_workout_id,
        programWorkoutId: w.program_workout_id,
        exercises: exs,
      }
    },

    async create(input: CreateWorkoutInput): Promise<WorkoutData> {
      const id = genId()
      const status = input.status || "in_progress"
      const startedAt = status === "in_progress" ? nowISO() : null

      await sq.exec(
        `INSERT INTO workouts (id, user_id, name, description, status, started_at, source_workout_id)
         VALUES ('${id}', '${userId}', '${esc(input.name || "Workout")}', '${esc(input.description || "")}', '${status}', ${startedAt ? `'${startedAt}'` : "NULL"}, ${input.sourceWorkoutId ? `'${input.sourceWorkoutId}'` : "NULL"})`
      )

      // Copy exercises from source workout if provided
      if (input.sourceWorkoutId) {
        await copyExercisesFromSource(sq, input.sourceWorkoutId, id)
        // Update lastUsedAt on source
        await sq.exec(`UPDATE workouts SET last_used_at = '${nowISO()}' WHERE id = '${input.sourceWorkoutId}'`)
      } else if (input.exercises) {
        for (const ex of input.exercises) {
          const weId = genId()
          await sq.exec(
            `INSERT INTO workout_exercises (id, workout_id, exercise_id, "order", superset_group, notes, rest_seconds)
             VALUES ('${weId}', '${id}', '${ex.exerciseId}', ${ex.order}, ${ex.supersetGroup ?? "NULL"}, '${esc(ex.notes || "")}', ${ex.restSeconds ?? "NULL"})`
          )
          if (ex.sets) {
            for (const s of ex.sets) {
              await sq.exec(
                `INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, weight, reps, rpe)
                 VALUES ('${genId()}', '${weId}', ${s.setNumber}, '${s.setType || "working"}', ${s.weight ?? "NULL"}, ${s.reps ?? "NULL"}, ${s.rpe ?? "NULL"})`
              )
            }
          }
        }
      }

      return (await workouts.getById(id))!
    },

    async update(id: string, input: UpdateWorkoutInput): Promise<WorkoutData> {
      const setClauses: string[] = []
      if (input.name !== undefined) setClauses.push(`name = '${esc(input.name)}'`)
      if (input.description !== undefined) setClauses.push(`description = '${esc(input.description)}'`)
      if (input.status !== undefined) {
        setClauses.push(`status = '${input.status}'`)
        if (input.status === "completed") {
          setClauses.push(`completed_at = '${nowISO()}'`)
          const w = await query(sq, `SELECT started_at FROM workouts WHERE id = '${id}'`)
          if (w[0]?.started_at) {
            const dur = Math.floor((Date.now() - new Date(w[0].started_at).getTime()) / 1000)
            setClauses.push(`duration_sec = ${dur}`)
          }
        }
        if (input.status === "in_progress") {
          setClauses.push(`started_at = '${nowISO()}'`)
        }
      }

      if (setClauses.length > 0) {
        await sq.exec(`UPDATE workouts SET ${setClauses.join(", ")} WHERE id = '${id}' AND user_id = '${userId}'`)
      }

      // Replace exercises if provided
      if (input.exercises) {
        await sq.exec(`DELETE FROM workout_exercises WHERE workout_id = '${id}'`)
        for (const ex of input.exercises) {
          const weId = genId()
          await sq.exec(
            `INSERT INTO workout_exercises (id, workout_id, exercise_id, "order", superset_group, notes, rest_seconds)
             VALUES ('${weId}', '${id}', '${ex.exerciseId}', ${ex.order}, ${ex.supersetGroup ?? "NULL"}, '${esc(ex.notes || "")}', ${ex.restSeconds ?? "NULL"})`
          )
          if (ex.sets) {
            for (const s of ex.sets) {
              await sq.exec(
                `INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, weight, reps, rpe)
                 VALUES ('${genId()}', '${weId}', ${s.setNumber}, '${s.setType || "working"}', ${s.weight ?? "NULL"}, ${s.reps ?? "NULL"}, ${s.rpe ?? "NULL"})`
              )
            }
          }
        }
      }

      return (await workouts.getById(id))!
    },

    async remove(id: string): Promise<void> {
      await sq.exec(`DELETE FROM workouts WHERE id = '${id}' AND user_id = '${userId}'`)
    },

    async addExercise(workoutId: string, input: AddExerciseInput): Promise<WorkoutExerciseData> {
      const weId = genId()
      await sq.exec(
        `INSERT INTO workout_exercises (id, workout_id, exercise_id, "order", is_warmup)
         VALUES ('${weId}', '${workoutId}', '${input.exerciseId}', ${input.order ?? 0}, ${input.isWarmup ? 1 : 0})`
      )

      const rows = await query(sq,
        `SELECT we.*, e.name as exercise_name, e.equipment as exercise_equipment, e.is_bodyweight as exercise_is_bodyweight
         FROM workout_exercises we
         JOIN exercises e ON e.id = we.exercise_id
         WHERE we.id = '${weId}'`
      )
      const r = rows[0]

      return {
        id: r.id,
        order: r.order,
        supersetGroup: r.superset_group,
        notes: r.notes || "",
        isWarmup: !!r.is_warmup,
        restSeconds: r.rest_seconds,
        weightUnit: r.weight_unit || "lbs",
        exercise: {
          id: r.exercise_id,
          name: r.exercise_name,
          equipment: r.exercise_equipment,
          isBodyweight: !!r.exercise_is_bodyweight,
        },
        sets: [],
      }
    },

    async removeExercise(workoutId: string, exerciseEntryId: string): Promise<void> {
      await sq.exec(`DELETE FROM workout_exercises WHERE id = '${exerciseEntryId}' AND workout_id = '${workoutId}'`)
    },

    async updateExerciseSettings(workoutId: string, exerciseEntryId: string, input: UpdateExerciseSettingsInput): Promise<void> {
      const setClauses: string[] = []
      if (input.restSeconds !== undefined) setClauses.push(`rest_seconds = ${input.restSeconds ?? "NULL"}`)
      if (input.weightUnit !== undefined) setClauses.push(`weight_unit = '${input.weightUnit}'`)
      if (input.notes !== undefined) setClauses.push(`notes = '${esc(input.notes)}'`)
      if (setClauses.length > 0) {
        await sq.exec(`UPDATE workout_exercises SET ${setClauses.join(", ")} WHERE id = '${exerciseEntryId}' AND workout_id = '${workoutId}'`)
      }
    },

    async reorderExercises(workoutId: string, exerciseIds: string[]): Promise<void> {
      for (let i = 0; i < exerciseIds.length; i++) {
        await sq.exec(`UPDATE workout_exercises SET "order" = ${i} WHERE id = '${exerciseIds[i]}' AND workout_id = '${workoutId}'`)
      }
    },

    async addSet(workoutId: string, exerciseEntryId: string, input: AddSetInput): Promise<SetData> {
      const id = genId()
      await sq.exec(
        `INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, weight, reps, rpe, is_bodyweight)
         VALUES ('${id}', '${exerciseEntryId}', ${input.setNumber}, '${input.setType}', ${input.weight ?? "NULL"}, ${input.reps ?? "NULL"}, ${input.rpe ?? "NULL"}, ${input.isBodyweight ? 1 : 0})`
      )
      const rows = await query(sq, `SELECT * FROM workout_sets WHERE id = '${id}'`)
      return mapSet(rows[0])
    },

    async updateSet(_workoutId: string, _exerciseEntryId: string, setId: string, input: UpdateSetInput): Promise<SetData> {
      const setClauses: string[] = []
      if (input.weight !== undefined) setClauses.push(`weight = ${input.weight ?? "NULL"}`)
      if (input.reps !== undefined) setClauses.push(`reps = ${input.reps ?? "NULL"}`)
      if (input.rpe !== undefined) setClauses.push(`rpe = ${input.rpe ?? "NULL"}`)
      if (input.rir !== undefined) setClauses.push(`rir = ${input.rir ?? "NULL"}`)
      if (input.completed !== undefined) {
        setClauses.push(`completed = ${input.completed ? 1 : 0}`)
        if (input.completed) setClauses.push(`completed_at = '${nowISO()}'`)
      }
      if (input.setType !== undefined) setClauses.push(`set_type = '${input.setType}'`)
      if (setClauses.length > 0) {
        await sq.exec(`UPDATE workout_sets SET ${setClauses.join(", ")} WHERE id = '${setId}'`)
      }
      const rows = await query(sq, `SELECT * FROM workout_sets WHERE id = '${setId}'`)
      return mapSet(rows[0])
    },

    async deleteSet(_workoutId: string, _exerciseEntryId: string, setId: string): Promise<void> {
      await sq.exec(`DELETE FROM workout_sets WHERE id = '${setId}'`)
    },

    async getPrevious(exerciseId: string): Promise<PreviousSetData[]> {
      const rows = await query(sq,
        `SELECT ws.set_number, ws.weight, ws.reps, ws.rpe
         FROM workout_sets ws
         JOIN workout_exercises we ON we.id = ws.workout_exercise_id
         JOIN workouts w ON w.id = we.workout_id
         WHERE we.exercise_id = '${exerciseId}'
           AND w.user_id = '${userId}'
           AND w.status = 'completed'
           AND ws.completed = 1
         ORDER BY w.completed_at DESC
         LIMIT 20`
      )

      return rows.map((r: any) => ({
        setNumber: r.set_number,
        weight: r.weight,
        reps: r.reps,
        rpe: r.rpe,
      }))
    },
  }

  const templates = {
    async list(): Promise<WorkoutListItem[]> {
      return workouts.list("template")
    },
    async getById(id: string): Promise<WorkoutData | null> {
      return workouts.getById(id)
    },
    async create(input: CreateWorkoutInput): Promise<WorkoutData> {
      return workouts.create({ ...input, status: "template" })
    },
    async update(id: string, input: UpdateWorkoutInput): Promise<WorkoutData> {
      return workouts.update(id, input)
    },
    async remove(id: string): Promise<void> {
      return workouts.remove(id)
    },
  }

  const user = {
    async getSettings(): Promise<UserSettings> {
      const rows = await query(sq, `SELECT * FROM users WHERE id = '${userId}'`)
      if (rows.length === 0) throw new Error("User not found")
      const u = rows[0]
      return {
        id: u.id,
        name: u.name,
        email: "",
        createdAt: u.created_at,
        unitSystem: u.unit_system,
        defaultRestSec: u.default_rest_sec,
        showRpe: !!u.show_rpe,
        showRir: !!u.show_rir,
        bodyweight: u.bodyweight,
        defaultRepsMin: u.default_reps_min,
        defaultRepsMax: u.default_reps_max,
        defaultSets: u.default_sets,
        isCoach: !!u.is_coach,
      }
    },

    async updateSettings(data: Partial<UserSettings>): Promise<UserSettings> {
      const setClauses: string[] = []
      if (data.name !== undefined) setClauses.push(`name = '${esc(data.name || "")}'`)
      if (data.unitSystem !== undefined) setClauses.push(`unit_system = '${data.unitSystem}'`)
      if (data.defaultRestSec !== undefined) setClauses.push(`default_rest_sec = ${data.defaultRestSec}`)
      if (data.showRpe !== undefined) setClauses.push(`show_rpe = ${data.showRpe ? 1 : 0}`)
      if (data.showRir !== undefined) setClauses.push(`show_rir = ${data.showRir ? 1 : 0}`)
      if (data.bodyweight !== undefined) setClauses.push(`bodyweight = ${data.bodyweight ?? "NULL"}`)
      if (data.defaultRepsMin !== undefined) setClauses.push(`default_reps_min = ${data.defaultRepsMin}`)
      if (data.defaultRepsMax !== undefined) setClauses.push(`default_reps_max = ${data.defaultRepsMax}`)
      if (data.defaultSets !== undefined) setClauses.push(`default_sets = ${data.defaultSets}`)
      if (setClauses.length > 0) {
        await sq.exec(`UPDATE users SET ${setClauses.join(", ")} WHERE id = '${userId}'`)
      }
      return user.getSettings()
    },
  }

  const analytics = {
    async getAll(): Promise<AnalyticsData> {
      // Volume over time with set/rep counts
      const volumeRows = await query(sq,
        `SELECT w.id, w.name, w.started_at, w.duration_sec,
                COALESCE(SUM(CASE WHEN ws.completed = 1 THEN COALESCE(ws.weight, 0) * COALESCE(ws.reps, 0) ELSE 0 END), 0) as total_volume,
                COALESCE(SUM(CASE WHEN ws.completed = 1 THEN 1 ELSE 0 END), 0) as total_sets,
                COALESCE(SUM(CASE WHEN ws.completed = 1 THEN COALESCE(ws.reps, 0) ELSE 0 END), 0) as total_reps
         FROM workouts w
         LEFT JOIN workout_exercises we ON we.workout_id = w.id
         LEFT JOIN workout_sets ws ON ws.workout_exercise_id = we.id
         WHERE w.user_id = '${userId}' AND w.status = 'completed'
           AND w.started_at >= datetime('now', '-90 days')
         GROUP BY w.id
         ORDER BY w.started_at`
      )

      // Personal records
      const prRows = await query(sq,
        `SELECT pr.*, e.name as exercise_name
         FROM personal_records pr
         JOIN exercises e ON e.id = pr.exercise_id
         WHERE pr.user_id = '${userId}'
         ORDER BY e.name, pr.achieved_at DESC`
      )

      const prMap = new Map<string, { exerciseId: string; exerciseName: string; records: any[] }>()
      for (const pr of prRows) {
        if (!prMap.has(pr.exercise_id)) {
          prMap.set(pr.exercise_id, {
            exerciseId: pr.exercise_id,
            exerciseName: pr.exercise_name,
            records: [],
          })
        }
        prMap.get(pr.exercise_id)!.records.push({
          id: pr.id,
          recordType: pr.record_type,
          value: pr.value,
          achievedAt: pr.achieved_at,
        })
      }

      // Frequency — total and weekly breakdown
      const freqRows = await query(sq,
        `SELECT COUNT(*) as total FROM workouts
         WHERE user_id = '${userId}' AND status = 'completed'
           AND started_at >= datetime('now', '-30 days')`
      )
      const totalWorkouts = freqRows[0]?.total ?? 0

      // Weekly breakdown — last 8 weeks
      const weeklyRows = await query(sq,
        `SELECT strftime('%Y-%W', started_at) as week_key,
                date(started_at, 'weekday 0', '-6 days') as week_start,
                COUNT(*) as count
         FROM workouts
         WHERE user_id = '${userId}' AND status = 'completed'
           AND started_at >= datetime('now', '-56 days')
         GROUP BY week_key
         ORDER BY week_key`
      )

      // Muscle distribution — sets per muscle group from completed workouts
      const muscleRows = await query(sq,
        `SELECT e.primary_muscles, COUNT(ws.id) as set_count
         FROM workout_sets ws
         JOIN workout_exercises we ON we.id = ws.workout_exercise_id
         JOIN workouts w ON w.id = we.workout_id
         JOIN exercises e ON e.id = we.exercise_id
         WHERE w.user_id = '${userId}' AND w.status = 'completed' AND ws.completed = 1
         GROUP BY e.primary_muscles`
      )

      const muscleDistribution: Record<string, number> = {}
      for (const row of muscleRows) {
        if (!row.primary_muscles) continue
        try {
          const muscles = JSON.parse(row.primary_muscles)
          if (Array.isArray(muscles)) {
            for (const m of muscles) {
              muscleDistribution[m] = (muscleDistribution[m] ?? 0) + row.set_count
            }
          } else {
            // If stored as comma-separated string
            const parts = String(row.primary_muscles).split(",").map((s: string) => s.trim()).filter(Boolean)
            for (const m of parts) {
              muscleDistribution[m] = (muscleDistribution[m] ?? 0) + row.set_count
            }
          }
        } catch {
          // Not JSON — treat as comma-separated or single value
          const parts = String(row.primary_muscles).split(",").map((s: string) => s.trim()).filter(Boolean)
          for (const m of parts) {
            muscleDistribution[m] = (muscleDistribution[m] ?? 0) + row.set_count
          }
        }
      }

      return {
        volumeOverTime: volumeRows.map((r: any) => ({
          date: r.started_at,
          workoutName: r.name,
          totalVolume: r.total_volume,
          totalSets: r.total_sets,
          totalReps: r.total_reps,
          durationSec: r.duration_sec,
        })),
        personalRecords: Array.from(prMap.values()),
        frequency: {
          workoutsPerWeek: totalWorkouts / 4.3,
          totalWorkouts,
          weeklyBreakdown: weeklyRows.map((r: any) => ({
            weekStart: r.week_start,
            count: r.count,
          })),
        },
        muscleDistribution,
      }
    },
  }

  const coaching = {
    async listClients() { return [] },
    async getInvites() { return { sent: [], received: [] } },
    async invite(_email: string) { return {} as any },
    async acceptInvite(_id: string) { return {} as any },
    async declineInvite(_id: string) { return {} as any },
  }

  const programs = {
    async list() { return [] },
    async getById(_id: string) { return null as any },
    async create(_input: any) { return {} as any },
    async update(_id: string, _input: any) { return {} as any },
    async remove(_id: string) {},
    async startWorkout(_programId: string, _programWorkoutId: string) { return {} as any },
  }

  return { exercises, workouts, templates, user, analytics, coaching, programs }
}

export type LocalServices = ReturnType<typeof createLocalServices>
