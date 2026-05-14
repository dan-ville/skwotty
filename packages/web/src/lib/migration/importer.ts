/**
 * Migration Importer — parses export JSON and inserts into local SQLite.
 * Runs all inserts in a logical sequence to respect foreign key constraints.
 */
import type { SQLocal } from "sqlocal"
import type { AsyncDatabase } from "@skwotty/core"
import { maybeRecordSyncChange } from "@/lib/sync/sync-recorder"

export interface MigrationData {
  version: number
  exportedAt: string
  user: {
    email: string
    name: string | null
    settings: {
      unitSystem: string
      defaultRestSec: number
      showRpe: boolean
      showRir: boolean
      bodyweight: number | null
      defaultRepsMin: number
      defaultRepsMax: number
      defaultSets: number
      isCoach: boolean
    }
  }
  exercises: Array<{
    id: string
    name: string
    category: string
    primaryMuscles: string
    secondaryMuscles: string
    equipment: string
    instructions: string
    isCustom: boolean
    isBodyweight: boolean
  }>
  workouts: Array<{
    id: string
    name: string
    description: string
    status: string
    startedAt: string | null
    completedAt: string | null
    durationSec: number | null
    notes: string
    bodyweight: number | null
    exercises: Array<{
      id: string
      exerciseId: string
      order: number
      supersetGroup: number | null
      notes: string
      isWarmup: boolean
      restSeconds: number | null
      weightUnit: string
      sets: Array<{
        id: string
        setNumber: number
        setType: string
        weight: number | null
        reps: number | null
        rpe: number | null
        rir: number | null
        completed: boolean
        isBodyweight: boolean
      }>
    }>
  }>
  templates: Array<{
    id: string
    name: string
    description: string
    exercises: Array<{
      id: string
      exerciseId: string
      order: number
      supersetGroup: number | null
      notes: string
      restSeconds: number | null
      weightUnit: string
      sets: Array<{
        setNumber: number
        setType: string
        weight: number | null
        reps: number | null
        rpe: number | null
      }>
    }>
  }>
  personalRecords: Array<{
    id: string
    exerciseId: string
    recordType: string
    value: number
    achievedAt: string
  }>
  programs: Array<{
    id: string
    name: string
    description: string
    startDate: string
    weeks: number
    status: string
    workouts: Array<{
      id: string
      name: string
      dayOfWeek: number
      weekNumber: number
      order: number
      sourceBlueprintId: string | null
    }>
  }>
  coaching: {
    relationships: Array<{
      id: string
      coachId: string
      clientId: string
      status: string
    }>
    invites: Array<{
      id: string
      email: string
      token: string
      claimedAt: string | null
    }>
  }
}

function esc(s: string): string {
  return s.replace(/'/g, "''")
}

function sqlVal(v: unknown): string {
  if (v === null || v === undefined) return "NULL"
  if (typeof v === "number") return String(v)
  if (typeof v === "boolean") return v ? "1" : "0"
  return `'${esc(String(v))}'`
}

export interface ImportSummary {
  exercises: number
  workouts: number
  templates: number
  personalRecords: number
  programs: number
}

/** Parse and validate the export JSON */
export function parseExportData(json: string): MigrationData {
  const data = JSON.parse(json)
  if (!data.version || !data.user || !data.exercises) {
    throw new Error("Invalid export format")
  }
  return data as MigrationData
}

/** Get a summary of what will be imported */
export function getImportSummary(data: MigrationData): ImportSummary {
  return {
    exercises: data.exercises.length,
    workouts: data.workouts.length,
    templates: data.templates.length,
    personalRecords: data.personalRecords.length,
    programs: data.programs.length,
  }
}

/** Helper: exec SQL with empty params (all values are interpolated into the string) */
async function execSql(sq: SQLocal, sql: string): Promise<void> {
  await sq.exec(sql, [])
}

/** Import all data into local SQLite */
export async function importData(
  sq: SQLocal,
  userId: string,
  data: MigrationData,
  onProgress?: (step: string, current: number, total: number) => void,
  options?: { skipSettings?: boolean; skipWorkoutIds?: Set<string>; syncDb?: AsyncDatabase },
): Promise<ImportSummary> {
  const syncDb = options?.syncDb
  const skipWorkoutIds = options?.skipWorkoutIds
  const workoutsToImport = skipWorkoutIds
    ? data.workouts.filter((w) => !skipWorkoutIds.has(w.id))
    : data.workouts

  const total =
    data.exercises.length +
    workoutsToImport.length +
    data.templates.length +
    data.personalRecords.length +
    data.programs.length
  let current = 0

  // 1. Update user settings (skip for third-party imports to avoid overwriting)
  if (!options?.skipSettings) {
    const s = data.user.settings
    await execSql(sq,
      `UPDATE users SET
        name = ${sqlVal(data.user.name)},
        unit_system = ${sqlVal(s.unitSystem)},
        default_rest_sec = ${s.defaultRestSec},
        show_rpe = ${s.showRpe ? 1 : 0},
        show_rir = ${s.showRir ? 1 : 0},
        bodyweight = ${sqlVal(s.bodyweight)},
        default_reps_min = ${s.defaultRepsMin},
        default_reps_max = ${s.defaultRepsMax},
        default_sets = ${s.defaultSets},
        is_coach = ${s.isCoach ? 1 : 0}
      WHERE id = '${userId}'`,
    )
  }

  // 2. Import custom exercises
  // Build a map from old exercise IDs to check if they need new IDs
  const exerciseIdMap = new Map<string, string>()

  // Query ALL existing exercises (seed + custom for this user) to dedup by name or ID
  const existingExercises = await sq.sql<{ id: string; name: string }>`
    SELECT id, name FROM exercises WHERE is_custom = 0 OR user_id = ${userId}
  `
  const nameToId = new Map(existingExercises.map((e) => [e.name.toLowerCase(), e.id]))
  const localExerciseIds = new Set(existingExercises.map((e) => e.id))

  for (const ex of data.exercises) {
    // Check if an exercise with the same name already exists (seed or custom)
    const existingId = nameToId.get(ex.name.toLowerCase())
    if (existingId) {
      exerciseIdMap.set(ex.id, existingId)
      current++
      onProgress?.("Importing exercises", current, total)
      continue
    }

    const newId = crypto.randomUUID()
    exerciseIdMap.set(ex.id, newId)
    nameToId.set(ex.name.toLowerCase(), newId)

    await execSql(sq,
      `INSERT OR IGNORE INTO exercises (id, user_id, name, category, primary_muscles, secondary_muscles, equipment, instructions, is_custom, is_bodyweight)
       VALUES ('${newId}', '${userId}', ${sqlVal(ex.name)}, ${sqlVal(ex.category)}, ${sqlVal(ex.primaryMuscles)}, ${sqlVal(ex.secondaryMuscles)}, ${sqlVal(ex.equipment)}, ${sqlVal(ex.instructions)}, 1, ${ex.isBodyweight ? 1 : 0})`,
    )
    if (syncDb) await maybeRecordSyncChange(syncDb, "exercises", newId, "INSERT", { id: newId, user_id: userId, name: ex.name, category: ex.category, primary_muscles: ex.primaryMuscles, secondary_muscles: ex.secondaryMuscles, equipment: ex.equipment, instructions: ex.instructions, is_custom: 1, is_bodyweight: ex.isBodyweight ? 1 : 0 })
    current++
    onProgress?.("Importing exercises", current, total)
  }

  // Build lookup from import exercise ID to name for resolving references
  const importExerciseNames = new Map(data.exercises.map((e) => [e.id, e.name]))

  async function resolveExerciseId(oldId: string): Promise<string> {
    // Check if we already mapped this exercise (custom or seed)
    if (exerciseIdMap.has(oldId)) return exerciseIdMap.get(oldId)!
    // Try to find by name in existing exercises
    const name = importExerciseNames.get(oldId)
    if (name) {
      const found = nameToId.get(name.toLowerCase())
      if (found) return found
    }
    // Fallback: the ID may refer to a seed exercise on this same device
    // (old exports didn't include seed exercises in the exercises array)
    if (localExerciseIds.has(oldId)) return oldId
    // Last resort: create a placeholder custom exercise for unresolvable IDs
    // (happens with old exports that omitted seed exercises + DB was recreated)
    const placeholderName = `Imported Exercise (${oldId.slice(0, 8)})`
    const newId = crypto.randomUUID()
    await execSql(sq,
      `INSERT OR IGNORE INTO exercises (id, user_id, name, category, primary_muscles, secondary_muscles, equipment, instructions, is_custom, is_bodyweight)
       VALUES ('${newId}', '${userId}', ${sqlVal(placeholderName)}, 'other', '[]', '[]', 'other', '', 1, 0)`,
    )
    if (syncDb) await maybeRecordSyncChange(syncDb, "exercises", newId, "INSERT", { id: newId, user_id: userId, name: placeholderName, category: "other", primary_muscles: "[]", secondary_muscles: "[]", equipment: "other", instructions: "", is_custom: 1, is_bodyweight: 0 })
    exerciseIdMap.set(oldId, newId)
    return newId
  }

  // 3. Import workouts (filtered by skipWorkoutIds if provided)
  for (const w of workoutsToImport) {
    const wId = crypto.randomUUID()
    await execSql(sq,
      `INSERT INTO workouts (id, user_id, name, description, status, started_at, completed_at, duration_sec, notes, bodyweight)
       VALUES ('${wId}', '${userId}', ${sqlVal(w.name)}, ${sqlVal(w.description)}, ${sqlVal(w.status)}, ${sqlVal(w.startedAt)}, ${sqlVal(w.completedAt)}, ${sqlVal(w.durationSec)}, ${sqlVal(w.notes)}, ${sqlVal(w.bodyweight)})`,
    )
    if (syncDb) await maybeRecordSyncChange(syncDb, "workouts", wId, "INSERT", { id: wId, user_id: userId, name: w.name, description: w.description, status: w.status, started_at: w.startedAt, completed_at: w.completedAt, duration_sec: w.durationSec, notes: w.notes, bodyweight: w.bodyweight })

    for (const we of w.exercises) {
      const weId = crypto.randomUUID()
      const exId = await resolveExerciseId(we.exerciseId)
      await execSql(sq,
        `INSERT INTO workout_exercises (id, workout_id, exercise_id, "order", superset_group, notes, is_warmup, rest_seconds, weight_unit)
         VALUES ('${weId}', '${wId}', '${exId}', ${we.order}, ${sqlVal(we.supersetGroup)}, ${sqlVal(we.notes)}, ${we.isWarmup ? 1 : 0}, ${sqlVal(we.restSeconds)}, ${sqlVal(we.weightUnit)})`,
      )
      if (syncDb) await maybeRecordSyncChange(syncDb, "workout_exercises", weId, "INSERT", { id: weId, workout_id: wId, exercise_id: exId, order: we.order, superset_group: we.supersetGroup, notes: we.notes, is_warmup: we.isWarmup ? 1 : 0, rest_seconds: we.restSeconds, weight_unit: we.weightUnit })

      for (const s of we.sets) {
        const setId = crypto.randomUUID()
        await execSql(sq,
          `INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, weight, reps, rpe, rir, completed, is_bodyweight)
           VALUES ('${setId}', '${weId}', ${s.setNumber}, ${sqlVal(s.setType)}, ${sqlVal(s.weight)}, ${sqlVal(s.reps)}, ${sqlVal(s.rpe)}, ${sqlVal(s.rir)}, ${s.completed ? 1 : 0}, ${s.isBodyweight ? 1 : 0})`,
        )
        if (syncDb) await maybeRecordSyncChange(syncDb, "workout_sets", setId, "INSERT", { id: setId, workout_exercise_id: weId, set_number: s.setNumber, set_type: s.setType, weight: s.weight, reps: s.reps, rpe: s.rpe, rir: s.rir, completed: s.completed ? 1 : 0, is_bodyweight: s.isBodyweight ? 1 : 0 })
      }
    }
    current++
    onProgress?.("Importing workouts", current, total)
  }

  // 4. Import templates
  // NOTE: Templates moved to workout_blueprints in the schema split (2026-05).
  // This raw-SQL path still writes legacy status='template' rows into the local
  // SQLite mirror; the cloud path (maybeRecordSyncChange) will fail to round-trip
  // through the server because the workouts table no longer accepts status='template'.
  // Fix in a follow-up: switch to `api.blueprints.create(...)` and stop touching
  // the local SQLite mirror for templates (templates have always been server-only).
  for (const t of data.templates) {
    const tId = crypto.randomUUID()
    await execSql(sq,
      `INSERT INTO workouts (id, user_id, name, description, status)
       VALUES ('${tId}', '${userId}', ${sqlVal(t.name)}, ${sqlVal(t.description)}, 'template')`,
    )
    if (syncDb) await maybeRecordSyncChange(syncDb, "workouts", tId, "INSERT", { id: tId, user_id: userId, name: t.name, description: t.description, status: "template" })

    for (const te of t.exercises) {
      const teId = crypto.randomUUID()
      const exId = await resolveExerciseId(te.exerciseId)
      await execSql(sq,
        `INSERT INTO workout_exercises (id, workout_id, exercise_id, "order", superset_group, notes, rest_seconds, weight_unit)
         VALUES ('${teId}', '${tId}', '${exId}', ${te.order}, ${sqlVal(te.supersetGroup)}, ${sqlVal(te.notes)}, ${sqlVal(te.restSeconds)}, ${sqlVal(te.weightUnit)})`,
      )
      if (syncDb) await maybeRecordSyncChange(syncDb, "workout_exercises", teId, "INSERT", { id: teId, workout_id: tId, exercise_id: exId, order: te.order, superset_group: te.supersetGroup, notes: te.notes, rest_seconds: te.restSeconds, weight_unit: te.weightUnit })

      for (const s of te.sets) {
        const setId = crypto.randomUUID()
        await execSql(sq,
          `INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, weight, reps, rpe)
           VALUES ('${setId}', '${teId}', ${s.setNumber}, ${sqlVal(s.setType)}, ${sqlVal(s.weight)}, ${sqlVal(s.reps)}, ${sqlVal(s.rpe)})`,
        )
        if (syncDb) await maybeRecordSyncChange(syncDb, "workout_sets", setId, "INSERT", { id: setId, workout_exercise_id: teId, set_number: s.setNumber, set_type: s.setType, weight: s.weight, reps: s.reps, rpe: s.rpe })
      }
    }
    current++
    onProgress?.("Importing templates", current, total)
  }

  // 5. Import personal records
  for (const pr of data.personalRecords) {
    const exId = await resolveExerciseId(pr.exerciseId)
    const prId = crypto.randomUUID()
    await execSql(sq,
      `INSERT OR IGNORE INTO personal_records (id, user_id, exercise_id, record_type, value, achieved_at)
       VALUES ('${prId}', '${userId}', '${exId}', ${sqlVal(pr.recordType)}, ${pr.value}, ${sqlVal(pr.achievedAt)})`,
    )
    if (syncDb) await maybeRecordSyncChange(syncDb, "personal_records", prId, "INSERT", { id: prId, user_id: userId, exercise_id: exId, record_type: pr.recordType, value: pr.value, achieved_at: pr.achievedAt })
    current++
    onProgress?.("Importing personal records", current, total)
  }

  // 6. Import programs
  for (const p of data.programs) {
    const pId = crypto.randomUUID()
    await execSql(sq,
      `INSERT INTO programs (id, coach_id, name, description, start_date, weeks, status)
       VALUES ('${pId}', '${userId}', ${sqlVal(p.name)}, ${sqlVal(p.description)}, ${sqlVal(p.startDate)}, ${p.weeks}, ${sqlVal(p.status)})`,
    )
    if (syncDb) await maybeRecordSyncChange(syncDb, "programs", pId, "INSERT", { id: pId, coach_id: userId, name: p.name, description: p.description, start_date: p.startDate, weeks: p.weeks, status: p.status })

    for (const pw of p.workouts) {
      const pwId = crypto.randomUUID()
      await execSql(sq,
        `INSERT INTO program_workouts (id, program_id, name, day_of_week, week_number, "order", source_blueprint_id)
         VALUES ('${pwId}', '${pId}', ${sqlVal(pw.name)}, ${pw.dayOfWeek}, ${pw.weekNumber}, ${pw.order}, ${sqlVal(pw.sourceBlueprintId)})`,
      )
      if (syncDb) await maybeRecordSyncChange(syncDb, "program_workouts", pwId, "INSERT", { id: pwId, program_id: pId, name: pw.name, day_of_week: pw.dayOfWeek, week_number: pw.weekNumber, order: pw.order, source_blueprint_id: pw.sourceBlueprintId })
    }
    current++
    onProgress?.("Importing programs", current, total)
  }

  return {
    exercises: data.exercises.length,
    workouts: workoutsToImport.length,
    templates: data.templates.length,
    personalRecords: data.personalRecords.length,
    programs: data.programs.length,
  }
}
