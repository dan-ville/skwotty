/**
 * Local service layer — wraps @skwotty/core async services with the SQLocal adapter.
 * Binds userId at creation time so hooks don't need to pass it.
 * Adapts method names and signatures to match the existing hook API surface.
 */
import type { SQLocal } from "sqlocal"
import { createSQLocalAdapter } from "./sqlocal-adapter"
import {
  createWorkoutService,
  createExerciseService,
  createTemplateService,
  createUserService,
  createAnalyticsService,
  createCoachingService,
  createProgramService,
} from "@skwotty/core"
import { maybeRecordSyncChange } from "./sync/sync-recorder"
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

// ── Response shape adapters ──
// Core services return richer objects (with userId, workoutExerciseId, etc.)
// The web types expect a simpler shape. These adapters trim the response.

function adaptExercise(raw: any): Exercise {
  return {
    id: raw.id,
    name: raw.name,
    category: raw.category,
    primaryMuscles: raw.primaryMuscles,
    secondaryMuscles: raw.secondaryMuscles,
    equipment: raw.equipment,
    instructions: raw.instructions || "",
    isCustom: !!raw.isCustom,
    isBodyweight: !!raw.isBodyweight,
  }
}

function adaptSet(raw: any): SetData {
  return {
    id: raw.id,
    setNumber: raw.setNumber,
    setType: raw.setType,
    weight: raw.weight,
    reps: raw.reps,
    rpe: raw.rpe,
    rir: raw.rir,
    durationSec: raw.durationSec ?? null,
    completed: !!raw.completed,
    isBodyweight: !!raw.isBodyweight,
  }
}

function adaptWorkoutExercise(raw: any): WorkoutExerciseData {
  return {
    id: raw.id,
    order: raw.order,
    supersetGroup: raw.supersetGroup,
    notes: raw.notes || "",
    isWarmup: !!raw.isWarmup,
    restSeconds: raw.restSeconds,
    weightUnit: raw.weightUnit || "lbs",
    isBodyweight: !!raw.isBodyweight,
    trackDuration: !!raw.trackDuration,
    exercise: {
      id: raw.exercise?.id ?? raw.exerciseId,
      name: raw.exercise?.name ?? "",
      equipment: raw.exercise?.equipment ?? "",
      isBodyweight: !!raw.exercise?.isBodyweight,
    },
    sets: (raw.sets || []).map(adaptSet),
  }
}

/** DB stores UTC timestamps without 'Z' suffix — ensure they parse as UTC */
function utc(ts: string | null | undefined): string | null {
  if (!ts) return null;
  if (ts.endsWith("Z")) return ts;
  return ts.replace(" ", "T") + "Z";
}

function adaptWorkoutData(raw: any): WorkoutData {
  return {
    id: raw.id,
    name: raw.name,
    description: raw.description || "",
    status: raw.status,
    startedAt: utc(raw.startedAt),
    completedAt: utc(raw.completedAt),
    durationSec: raw.durationSec,
    notes: raw.notes || "",
    bodyweight: raw.bodyweight,
    lastUsedAt: raw.lastUsedAt,
    sourceWorkoutId: raw.sourceWorkoutId,
    programWorkoutId: raw.programWorkoutId,
    exercises: (raw.exercises || []).map(adaptWorkoutExercise),
  }
}

function adaptWorkoutListItem(raw: any): WorkoutListItem {
  return {
    id: raw.id,
    name: raw.name,
    description: raw.description || "",
    status: raw.status,
    startedAt: utc(raw.startedAt),
    completedAt: utc(raw.completedAt),
    durationSec: raw.durationSec,
    lastUsedAt: raw.lastUsedAt,
    programWorkoutId: raw.programWorkoutId,
    sourceWorkoutId: raw.sourceWorkoutId,
    exercises: (raw.exercises || []).map((ex: any) => ({
      id: ex.id,
      order: ex.order,
      exercise: {
        name: ex.exercise?.name ?? "",
        equipment: ex.exercise?.equipment ?? "",
      },
      sets: (ex.sets || []).map((s: any) => ({
        setType: s.setType,
        completed: !!s.completed,
        weight: s.weight,
        reps: s.reps,
      })),
    })),
  }
}

function adaptUserSettings(raw: any): UserSettings {
  return {
    id: raw.id,
    name: raw.name,
    email: "",
    createdAt: raw.createdAt,
    unitSystem: raw.unitSystem,
    defaultRestSec: raw.defaultRestSec,
    showRpe: !!raw.showRpe,
    showRir: !!raw.showRir,
    bodyweight: raw.bodyweight,
    defaultRepsMin: raw.defaultRepsMin,
    defaultRepsMax: raw.defaultRepsMax,
    defaultSets: raw.defaultSets,
    isCoach: !!raw.isCoach,
  }
}

export function createLocalServices(sq: SQLocal, userId: string) {
  const db = createSQLocalAdapter(sq)
  const coreExercises = createExerciseService(db)
  const coreWorkouts = createWorkoutService(db)
  const coreTemplates = createTemplateService(db)
  const coreAnalytics = createAnalyticsService(db)
  const coreProgramsSvc = createProgramService(db)

  // User service needs password deps — provide no-ops for local-first (no passwords)
  const coreUser = createUserService(db, {
    compare: async () => false,
    hash: async (plain: string) => plain,
  })

  // Coaching service needs email deps — provide a no-op for local-first
  const coreCoaching = createCoachingService(db, {
    sendCoachingInviteEmail: async () => {},
  })

  // ── exercises — hooks call: list(filters?), create(input), remove(id) ──
  const exercises = {
    async list(filters?: { search?: string; category?: string; muscle?: string; equipment?: string }): Promise<Exercise[]> {
      const result = await coreExercises.list(userId, filters || {})
      return result.map(adaptExercise)
    },

    async create(input: CreateExerciseInput): Promise<Exercise> {
      const result = await coreExercises.create(userId, input as any)
      await maybeRecordSyncChange(db, "exercises", result.id, "INSERT", result as unknown as Record<string, unknown>)
      return adaptExercise(result)
    },

    async remove(id: string): Promise<void> {
      await coreExercises.delete(userId, id)
      await maybeRecordSyncChange(db, "exercises", id, "DELETE")
    },
  }

  // ── workouts — hooks call many methods; all pre-bound to userId ──
  const workouts = {
    async list(status?: string): Promise<WorkoutListItem[]> {
      const result = await coreWorkouts.listFast(userId, { status })
      return result.map(adaptWorkoutListItem)
    },

    async getById(id: string): Promise<WorkoutData> {
      const result = await coreWorkouts.getById(userId, id)
      return adaptWorkoutData(result)
    },

    async create(input: CreateWorkoutInput): Promise<WorkoutData> {
      const result = await coreWorkouts.create(userId, input as any)
      if (result) {
        await maybeRecordSyncChange(db, "workouts", result.id, "INSERT", result as unknown as Record<string, unknown>)
        // Also record child rows so they sync to other devices
        for (const ex of result.exercises || []) {
          await maybeRecordSyncChange(db, "workout_exercises", ex.id, "INSERT", ex as unknown as Record<string, unknown>)
          for (const set of ex.sets || []) {
            await maybeRecordSyncChange(db, "workout_sets", set.id, "INSERT", set as unknown as Record<string, unknown>)
          }
        }
      }
      return adaptWorkoutData(result)
    },

    async update(id: string, input: UpdateWorkoutInput): Promise<WorkoutData> {
      const result = await coreWorkouts.update(userId, id, input as any)
      if (result) {
        await maybeRecordSyncChange(db, "workouts", id, "UPDATE", result as unknown as Record<string, unknown>)
        // If exercises were provided (batch save), record child rows for sync
        if (input.exercises) {
          for (const ex of result.exercises || []) {
            await maybeRecordSyncChange(db, "workout_exercises", ex.id, "INSERT", ex as unknown as Record<string, unknown>)
            for (const set of ex.sets || []) {
              await maybeRecordSyncChange(db, "workout_sets", set.id, "INSERT", set as unknown as Record<string, unknown>)
            }
          }
        }
      }
      return adaptWorkoutData(result)
    },

    async remove(id: string): Promise<void> {
      await coreWorkouts.delete(userId, id)
      await maybeRecordSyncChange(db, "workouts", id, "DELETE")
    },

    async addExercise(workoutId: string, input: AddExerciseInput): Promise<WorkoutExerciseData> {
      const result = await coreWorkouts.addExercise(userId, workoutId, {
        exerciseId: input.exerciseId,
        isWarmup: input.isWarmup,
        supersetGroup: undefined,
        notes: undefined,
        sets: undefined,
      })
      if (result) {
        await maybeRecordSyncChange(db, "workout_exercises", result.id, "INSERT", result as unknown as Record<string, unknown>)
      }
      return adaptWorkoutExercise(result)
    },

    async removeExercise(workoutId: string, exerciseEntryId: string): Promise<void> {
      await coreWorkouts.deleteExercise(userId, workoutId, exerciseEntryId)
      await maybeRecordSyncChange(db, "workout_exercises", exerciseEntryId, "DELETE")
    },

    async updateExerciseSettings(workoutId: string, exerciseEntryId: string, input: UpdateExerciseSettingsInput): Promise<void> {
      await (coreWorkouts as any).updateExercise(userId, workoutId, exerciseEntryId, {
        restSeconds: input.restSeconds,
        weightUnit: input.weightUnit,
        notes: input.notes,
        isBodyweight: input.isBodyweight,
        trackDuration: input.trackDuration,
      })
    },

    async reorderExercises(workoutId: string, exerciseIds: string[]): Promise<void> {
      await coreWorkouts.reorderExercises(userId, workoutId, { exerciseIds })
    },

    async addSet(workoutId: string, exerciseEntryId: string, input: AddSetInput): Promise<SetData> {
      const result = await coreWorkouts.addSet(userId, workoutId, exerciseEntryId, {
        setType: input.setType as any,
        weight: input.weight ?? undefined,
        reps: input.reps ?? undefined,
        rpe: input.rpe ?? undefined,
        isBodyweight: input.isBodyweight,
      })
      await maybeRecordSyncChange(db, "workout_sets", result.id, "INSERT", result as unknown as Record<string, unknown>)
      return adaptSet(result)
    },

    async updateSet(_workoutId: string, _exerciseEntryId: string, setId: string, input: UpdateSetInput): Promise<SetData> {
      const result = await coreWorkouts.updateSet(userId, _workoutId, _exerciseEntryId, setId, input as any)
      await maybeRecordSyncChange(db, "workout_sets", setId, "UPDATE", result as unknown as Record<string, unknown>)
      return adaptSet(result)
    },

    async deleteSet(_workoutId: string, _exerciseEntryId: string, setId: string): Promise<void> {
      await coreWorkouts.deleteSet(userId, _workoutId, _exerciseEntryId, setId)
      await maybeRecordSyncChange(db, "workout_sets", setId, "DELETE")
    },

    async reorderSets(workoutId: string, exerciseId: string, setIds: string[]): Promise<void> {
      await (coreWorkouts as any).reorderSets(userId, workoutId, exerciseId, setIds)
      for (const setId of setIds) {
        await maybeRecordSyncChange(db, "workout_sets", setId, "UPDATE")
      }
    },

    async getPrevious(exerciseId: string): Promise<PreviousSetData[]> {
      const result = await coreWorkouts.getPreviousSets(userId, { exerciseId })
      return result.map((r: any) => ({
        setNumber: r.setNumber,
        weight: r.weight,
        reps: r.reps,
        rpe: r.rpe,
      }))
    },
  }

  // ── templates — hooks call: list(), create(input), update(id, input), remove(id) ──
  const templates = {
    async list(): Promise<WorkoutListItem[]> {
      const result = await coreTemplates.list(userId)
      return result.map(adaptWorkoutListItem)
    },
    async getById(id: string): Promise<WorkoutData> {
      const result = await coreTemplates.getById(userId, id)
      return adaptWorkoutData(result)
    },
    async create(input: CreateWorkoutInput): Promise<WorkoutData> {
      const result = await coreTemplates.create(userId, {
        name: input.name || "New Template",
        description: input.description || "",
        exercises: (input.exercises || []).map((ex, i) => ({
          exerciseId: ex.exerciseId,
          order: ex.order ?? i,
          supersetGroup: ex.supersetGroup,
          notes: ex.notes,
          restSeconds: ex.restSeconds,
          sets: ex.sets?.map((s) => ({
            setNumber: s.setNumber,
            setType: (s.setType || "working") as "working",
            weight: s.weight ?? undefined,
            reps: s.reps ?? undefined,
            rpe: s.rpe ?? undefined,
          })),
        })),
      })
      if (result) {
        await maybeRecordSyncChange(db, "workouts", result.id, "INSERT", result as unknown as Record<string, unknown>)
        for (const ex of result.exercises || []) {
          await maybeRecordSyncChange(db, "workout_exercises", ex.id, "INSERT", ex as unknown as Record<string, unknown>)
          for (const set of ex.sets || []) {
            await maybeRecordSyncChange(db, "workout_sets", set.id, "INSERT", set as unknown as Record<string, unknown>)
          }
        }
      }
      return adaptWorkoutData(result)
    },
    async update(id: string, input: UpdateWorkoutInput): Promise<WorkoutData> {
      const result = await coreTemplates.update(userId, id, {
        name: input.name,
        description: input.description,
        exercises: input.exercises?.map((ex, i) => ({
          exerciseId: ex.exerciseId,
          order: ex.order ?? i,
          supersetGroup: ex.supersetGroup,
          notes: ex.notes,
          restSeconds: ex.restSeconds,
          sets: ex.sets?.map((s) => ({
            setNumber: s.setNumber,
            setType: (s.setType || "working") as "working",
            weight: s.weight ?? undefined,
            reps: s.reps ?? undefined,
            rpe: s.rpe ?? undefined,
          })),
        })),
      })
      if (result) {
        await maybeRecordSyncChange(db, "workouts", id, "UPDATE", result as unknown as Record<string, unknown>)
        // Record child rows for sync (template update deletes and recreates exercises/sets)
        for (const ex of result.exercises || []) {
          await maybeRecordSyncChange(db, "workout_exercises", ex.id, "INSERT", ex as unknown as Record<string, unknown>)
          for (const set of ex.sets || []) {
            await maybeRecordSyncChange(db, "workout_sets", set.id, "INSERT", set as unknown as Record<string, unknown>)
          }
        }
      }
      return adaptWorkoutData(result)
    },
    async remove(id: string): Promise<void> {
      await coreTemplates.delete(userId, id)
      await maybeRecordSyncChange(db, "workouts", id, "DELETE")
    },
  }

  // ── user — hooks call: getSettings(), updateSettings(data) ──
  const user = {
    async getSettings(): Promise<UserSettings> {
      const result = await coreUser.getSettings(userId)
      return adaptUserSettings(result)
    },

    async updateSettings(data: Partial<UserSettings>): Promise<UserSettings> {
      const result = await coreUser.updateSettings(userId, data as any)
      return adaptUserSettings(result)
    },
  }

  // ── analytics — hooks call: getAll() ──
  const analytics = {
    async getAll(): Promise<AnalyticsData> {
      const result = await coreAnalytics.getAnalytics(userId)
      // Core returns slightly different shape; adapt to match web's AnalyticsData
      return {
        volumeOverTime: result.volumeOverTime.map((v: any) => ({
          date: v.date ?? "",
          workoutName: v.workoutName ?? "",
          totalVolume: v.totalVolume ?? 0,
          totalSets: v.totalSets ?? 0,
          totalReps: v.totalReps ?? 0,
          durationSec: v.durationSec,
        })),
        personalRecords: result.personalRecords,
        frequency: result.frequency,
        muscleDistribution: result.muscleDistribution,
      }
    },
  }

  // ── coaching — hooks call: listClients(), getInvites(), invite(email), acceptInvite(id), declineInvite(id) ──
  const coaching = {
    async listClients() {
      return coreCoaching.listClients(userId) as any
    },
    async getInvites() {
      return coreCoaching.listInvites(userId) as any
    },
    async invite(email: string) {
      return coreCoaching.inviteClient(userId, { email }) as any
    },
    async acceptInvite(id: string) {
      return coreCoaching.acceptInvite(userId, id) as any
    },
    async declineInvite(id: string) {
      return coreCoaching.declineInvite(userId, id) as any
    },
  }

  // ── programs — hooks call: list(), getById(id), create(input), update(id, input), remove(id), startWorkout(programId, programWorkoutId) ──
  const programs = {
    async list() {
      return coreProgramsSvc.list(userId) as any
    },
    async getById(id: string) {
      return coreProgramsSvc.getById(userId, id) as any
    },
    async create(input: any) {
      return coreProgramsSvc.create(userId, input) as any
    },
    async update(id: string, input: any) {
      return coreProgramsSvc.update(userId, id, input) as any
    },
    async remove(id: string) {
      return coreProgramsSvc.delete(userId, id)
    },
    async startWorkout(programId: string, programWorkoutId: string) {
      return coreProgramsSvc.startWorkout(userId, programId, { programWorkoutId }) as any
    },
  }

  return { exercises, workouts, templates, user, analytics, coaching, programs }
}

export type LocalServices = ReturnType<typeof createLocalServices>
