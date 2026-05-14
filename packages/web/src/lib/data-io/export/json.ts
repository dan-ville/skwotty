import { api } from "@/lib/api"
import type { MigrationData } from "@/lib/migration/importer"

export async function exportJSON(): Promise<MigrationData> {
  const [settings, exercises, workoutsRaw, templatesRaw] = await Promise.all([
    api.user.getSettings(),
    api.exercises.list(),
    api.workouts.list(),
    api.templates.list(),
  ])

  // Fetch full workout details. Templates live in blueprints now, so the
  // workouts list never contains template-status rows.
  const workoutDetails = await Promise.all(
    workoutsRaw.map((w) => api.workouts.getById(w.id)),
  )
  const workouts = workoutDetails.filter(
    (w): w is NonNullable<typeof w> => Boolean(w),
  )

  // Fetch full template details
  const templateDetails = await Promise.all(
    templatesRaw.map((t) => api.templates.getById(t.id)),
  )
  const templates = templateDetails.filter(
    (t): t is NonNullable<typeof t> => Boolean(t),
  )

  // Fetch analytics for personal records
  const analytics = await api.analytics.getAll()

  const personalRecords: MigrationData["personalRecords"] = []
  for (const ex of analytics.personalRecords) {
    for (const r of ex.records) {
      personalRecords.push({
        id: r.id,
        exerciseId: ex.exerciseId,
        recordType: r.recordType,
        value: r.value,
        achievedAt: r.achievedAt,
      })
    }
  }

  // Collect all exercise IDs referenced by workouts, templates, and PRs
  const referencedIds = new Set<string>()
  for (const w of workouts) {
    for (const we of w.exercises) referencedIds.add(we.exercise.id)
  }
  for (const t of templates) {
    for (const te of t.exercises) {
      if (te.exercise) referencedIds.add(te.exercise.id)
    }
  }
  for (const pr of personalRecords) referencedIds.add(pr.exerciseId)

  // Export all referenced exercises (seed + custom) so the importer can resolve IDs by name
  const referencedExercises = exercises.filter((e) => referencedIds.has(e.id))

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    user: {
      email: settings.email,
      name: settings.name,
      settings: {
        unitSystem: settings.unitSystem,
        defaultRestSec: settings.defaultRestSec,
        showRpe: settings.showRpe,
        showRir: settings.showRir,
        bodyweight: settings.bodyweight,
        defaultRepsMin: settings.defaultRepsMin,
        defaultRepsMax: settings.defaultRepsMax,
        defaultSets: settings.defaultSets,
        isCoach: settings.isCoach,
      },
    },
    exercises: referencedExercises.map((e) => ({
      id: e.id,
      name: e.name,
      category: e.category,
      primaryMuscles: e.primaryMuscles,
      secondaryMuscles: e.secondaryMuscles,
      equipment: e.equipment,
      instructions: e.instructions,
      isCustom: e.isCustom,
      isBodyweight: e.isBodyweight,
    })),
    workouts: workouts.map((w) => ({
      id: w.id,
      name: w.name,
      description: w.description,
      status: w.status,
      startedAt: w.startedAt,
      completedAt: w.completedAt,
      durationSec: w.durationSec,
      notes: w.notes,
      bodyweight: w.bodyweight,
      exercises: w.exercises.map((we) => ({
        id: we.id,
        exerciseId: we.exercise.id,
        order: we.order,
        supersetGroup: we.supersetGroup,
        notes: we.notes,
        isWarmup: we.isWarmup,
        restSeconds: we.restSeconds,
        weightUnit: we.weightUnit,
        sets: we.sets.map((s) => ({
          id: s.id,
          setNumber: s.setNumber,
          setType: s.setType,
          weight: s.weight,
          reps: s.reps,
          rpe: s.rpe,
          rir: s.rir,
          completed: s.completed,
          isBodyweight: s.isBodyweight,
        })),
      })),
    })),
    templates: templates.map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description,
      exercises: t.exercises.map((te) => ({
        id: te.id,
        exerciseId: te.exerciseId,
        order: te.order,
        supersetGroup: te.supersetGroup,
        notes: te.notes,
        restSeconds: te.restSeconds,
        weightUnit: te.weightUnit,
        sets: te.sets.map((s) => ({
          setNumber: s.setNumber,
          setType: s.setType,
          weight: s.weight,
          reps: s.reps,
          rpe: s.rpe,
        })),
      })),
    })),
    personalRecords,
    programs: [],
    coaching: { relationships: [], invites: [] },
  }
}
