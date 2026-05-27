/**
 * Remote service layer — wraps the Skwotty API with fetch calls.
 * Same interface as the old local services so hooks don't need to change.
 */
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
  ProgramWorkoutHistoryResponse,
  Blueprint,
  BlueprintListItem,
  BlueprintSet,
  BlueprintExercise,
  CreateBlueprintInput,
  UpdateBlueprintInput,
} from "./api/types"

const API_BASE_URL = import.meta.env.VITE_API_URL || "https://skwotty-api.dvillegaspro.workers.dev"

function getSessionId(): string | null {
  try {
    const stored = localStorage.getItem("skwotty_session")
    return stored || null
  } catch {
    return null
  }
}

export function setSessionId(sessionId: string | null) {
  if (sessionId) {
    localStorage.setItem("skwotty_session", sessionId)
  } else {
    localStorage.removeItem("skwotty_session")
  }
}

export function getApiBaseUrl() {
  return API_BASE_URL
}

class NotAuthenticatedError extends Error {
  constructor() { super("Not authenticated") }
}

function handleExpiredSession() {
  setSessionId(null)
  try { localStorage.removeItem("skwotty_user") } catch {}
  // Hard reload to clear in-memory caches; AuthProvider will redirect to landing.
  if (typeof window !== "undefined" && window.location.pathname !== "/") {
    window.location.href = "/"
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const sessionId = getSessionId()
  if (!sessionId) {
    throw new NotAuthenticatedError()
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${sessionId}`,
      ...init?.headers,
    },
  })

  if (res.status === 204) return undefined as T

  // Session rejected by the server — clear the stale token and bounce to landing.
  if (res.status === 401) {
    handleExpiredSession()
    throw new NotAuthenticatedError()
  }

  const json = await res.json()

  if (!res.ok) {
    const err = new Error(json?.error?.message || `API error ${res.status}`)
    ;(err as any).status = res.status
    ;(err as any).endpoint = `${init?.method ?? "GET"} ${path}`
    ;(err as any).responseBody = json
    throw err
  }

  return json.data as T
}

export function isAuthenticated(): boolean {
  return !!getSessionId()
}

function qs(params: Record<string, string | number | undefined | null>): string {
  const entries = Object.entries(params).filter(([, v]) => v != null && v !== "")
  if (entries.length === 0) return ""
  return "?" + entries.map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join("&")
}

// ── Adapt API responses to match web types ──

function adaptExercise(raw: any): Exercise {
  return {
    id: raw.id,
    name: raw.name,
    category: raw.category,
    primaryMuscles: typeof raw.primaryMuscles === "string" ? raw.primaryMuscles : JSON.stringify(raw.primaryMuscles || []),
    secondaryMuscles: typeof raw.secondaryMuscles === "string" ? raw.secondaryMuscles : JSON.stringify(raw.secondaryMuscles || []),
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
    prescribedPct1rm: raw.prescribedPct1rm ?? null,
    durationSec: raw.durationSec ?? null,
    completed: !!raw.completed,
    isBodyweight: !!raw.isBodyweight,
    skipped: !!raw.skipped,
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

function adaptWorkoutData(raw: any): WorkoutData {
  return {
    id: raw.id,
    name: raw.name,
    description: raw.description || "",
    status: raw.status,
    startedAt: raw.startedAt,
    completedAt: raw.completedAt,
    durationSec: raw.durationSec,
    notes: raw.notes || "",
    bodyweight: raw.bodyweight,
    lastUsedAt: raw.lastUsedAt ?? raw.createdAt,
    sourceBlueprintId: raw.sourceBlueprintId ?? null,
    programWorkoutId: raw.programWorkoutId ?? null,
    exercises: (raw.exercises || []).map(adaptWorkoutExercise),
  }
}

function adaptWorkoutListItem(raw: any): WorkoutListItem {
  return {
    id: raw.id,
    name: raw.name,
    description: raw.description || "",
    status: raw.status,
    startedAt: raw.startedAt,
    completedAt: raw.completedAt,
    durationSec: raw.durationSec,
    lastUsedAt: raw.lastUsedAt ?? raw.createdAt,
    programWorkoutId: raw.programWorkoutId ?? null,
    sourceBlueprintId: raw.sourceBlueprintId ?? null,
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

function adaptBlueprintSet(raw: any): BlueprintSet {
  return {
    id: raw.id,
    setNumber: raw.setNumber,
    setType: raw.setType ?? "working",
    weight: raw.weight ?? null,
    reps: raw.reps ?? null,
    rpe: raw.rpe ?? null,
    rir: raw.rir ?? null,
    prescribedPct1rm: raw.prescribedPct1rm ?? null,
    isBodyweight: !!raw.isBodyweight,
  }
}

function adaptBlueprintExercise(raw: any): BlueprintExercise {
  return {
    id: raw.id,
    exerciseId: raw.exerciseId,
    order: raw.order,
    supersetGroup: raw.supersetGroup ?? null,
    notes: raw.notes ?? "",
    isWarmup: !!raw.isWarmup,
    restSeconds: raw.restSeconds ?? null,
    weightUnit: raw.weightUnit ?? "lbs",
    isBodyweight: !!raw.isBodyweight,
    trackDuration: !!raw.trackDuration,
    sets: (raw.sets || []).map(adaptBlueprintSet),
    exercise: raw.exercise
      ? {
          id: raw.exercise.id,
          name: raw.exercise.name,
          equipment: raw.exercise.equipment ?? "",
          primaryMuscles: raw.exercise.primaryMuscles ?? undefined,
          isBodyweight: raw.exercise.isBodyweight ?? null,
        }
      : undefined,
  }
}

function adaptBlueprint(raw: any): Blueprint {
  return {
    id: raw.id,
    userId: raw.userId,
    name: raw.name,
    description: raw.description ?? "",
    notes: raw.notes ?? "",
    workoutType: raw.workoutType ?? "strength",
    isProgramSource: !!raw.isProgramSource,
    createdAt: raw.createdAt,
    exercises: (raw.exercises || []).map(adaptBlueprintExercise),
  }
}

function adaptBlueprintListItem(raw: any): BlueprintListItem {
  return {
    id: raw.id,
    userId: raw.userId,
    name: raw.name,
    description: raw.description ?? "",
    notes: raw.notes ?? "",
    workoutType: raw.workoutType ?? "strength",
    isProgramSource: !!raw.isProgramSource,
    createdAt: raw.createdAt,
  }
}

function adaptUserSettings(raw: any): UserSettings {
  return {
    id: raw.id,
    name: raw.name,
    email: raw.email || "",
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

// ── Service factories ──

export function createRemoteServices() {
  const exercises = {
    async list(filters?: { search?: string; category?: string; muscle?: string; equipment?: string }): Promise<Exercise[]> {
      const result = await apiFetch<any[]>(`/v1/exercises${qs(filters || {})}`)
      return result.map(adaptExercise)
    },
    async create(input: CreateExerciseInput): Promise<Exercise> {
      const result = await apiFetch<any>("/v1/exercises", {
        method: "POST",
        body: JSON.stringify(input),
      })
      return adaptExercise(result)
    },
    async remove(id: string): Promise<void> {
      await apiFetch<void>(`/v1/exercises/${id}`, { method: "DELETE" })
    },
  }

  const workouts = {
    async list(status?: string): Promise<WorkoutListItem[]> {
      const result = await apiFetch<any[]>(`/v1/workouts${qs({ status, limit: "100" })}`)
      return result.map(adaptWorkoutListItem)
    },
    async getById(id: string): Promise<WorkoutData> {
      const result = await apiFetch<any>(`/v1/workouts/${id}`)
      return adaptWorkoutData(result)
    },
    async create(input: CreateWorkoutInput): Promise<WorkoutData> {
      const result = await apiFetch<any>("/v1/workouts", {
        method: "POST",
        body: JSON.stringify(input),
      })
      return adaptWorkoutData(result)
    },
    async update(id: string, input: UpdateWorkoutInput): Promise<WorkoutData> {
      const result = await apiFetch<any>(`/v1/workouts/${id}`, {
        method: "PUT",
        body: JSON.stringify(input),
      })
      return adaptWorkoutData(result)
    },
    async remove(id: string): Promise<void> {
      await apiFetch<void>(`/v1/workouts/${id}`, { method: "DELETE" })
    },
    async addExercise(workoutId: string, input: AddExerciseInput): Promise<WorkoutExerciseData> {
      const result = await apiFetch<any>(`/v1/workouts/${workoutId}/exercises`, {
        method: "POST",
        body: JSON.stringify(input),
      })
      return adaptWorkoutExercise(result)
    },
    async removeExercise(workoutId: string, exerciseEntryId: string): Promise<void> {
      await apiFetch<void>(`/v1/workouts/${workoutId}/exercises/${exerciseEntryId}`, {
        method: "DELETE",
      })
    },
    async updateExerciseSettings(workoutId: string, exerciseEntryId: string, input: UpdateExerciseSettingsInput): Promise<void> {
      await apiFetch<void>(`/v1/workouts/${workoutId}/exercises/${exerciseEntryId}`, {
        method: "PUT",
        body: JSON.stringify(input),
      })
    },
    async reorderExercises(workoutId: string, exerciseIds: string[]): Promise<void> {
      // Reorder by updating each exercise's order
      for (let i = 0; i < exerciseIds.length; i++) {
        await apiFetch<void>(`/v1/workouts/${workoutId}/exercises/${exerciseIds[i]}`, {
          method: "PUT",
          body: JSON.stringify({ order: i }),
        })
      }
    },
    async addSet(workoutId: string, exerciseEntryId: string, input: AddSetInput): Promise<SetData> {
      const result = await apiFetch<any>(`/v1/workouts/${workoutId}/exercises/${exerciseEntryId}/sets`, {
        method: "POST",
        body: JSON.stringify(input),
      })
      return adaptSet(result)
    },
    async updateSet(workoutId: string, exerciseEntryId: string, setId: string, input: UpdateSetInput): Promise<SetData> {
      const result = await apiFetch<any>(`/v1/workouts/${workoutId}/exercises/${exerciseEntryId}/sets/${setId}`, {
        method: "PUT",
        body: JSON.stringify(input),
      })
      return adaptSet(result)
    },
    async deleteSet(workoutId: string, exerciseEntryId: string, setId: string): Promise<void> {
      await apiFetch<void>(`/v1/workouts/${workoutId}/exercises/${exerciseEntryId}/sets/${setId}`, {
        method: "DELETE",
      })
    },
    async reorderSets(workoutId: string, exerciseId: string, setIds: string[]): Promise<void> {
      // Reorder by updating each set's setNumber
      for (let i = 0; i < setIds.length; i++) {
        await apiFetch<void>(`/v1/workouts/${workoutId}/exercises/${exerciseId}/sets/${setIds[i]}`, {
          method: "PUT",
          body: JSON.stringify({ setNumber: i + 1 }),
        })
      }
    },
    async getPrevious(exerciseId: string): Promise<PreviousSetData[]> {
      // Get the most recent completed workout that used this exercise
      const workoutsList = await apiFetch<any[]>(`/v1/workouts${qs({ status: "completed", limit: "10" })}`)
      for (const w of workoutsList) {
        const ex = w.exercises?.find((e: any) => e.exerciseId === exerciseId || e.exercise?.id === exerciseId)
        if (ex) {
          return (ex.sets || []).map((s: any) => ({
            setNumber: s.setNumber,
            weight: s.weight,
            reps: s.reps,
            rpe: s.rpe,
          }))
        }
      }
      return []
    },
  }

  const blueprints = {
    async list(): Promise<BlueprintListItem[]> {
      const result = await apiFetch<any[]>("/v1/blueprints?limit=100")
      return result.map(adaptBlueprintListItem)
    },
    async getById(id: string): Promise<Blueprint> {
      const result = await apiFetch<any>(`/v1/blueprints/${id}`)
      return adaptBlueprint(result)
    },
    async create(input: CreateBlueprintInput): Promise<Blueprint> {
      const result = await apiFetch<any>("/v1/blueprints", {
        method: "POST",
        body: JSON.stringify({
          name: input.name || "New Blueprint",
          description: input.description ?? "",
          notes: input.notes ?? "",
          workoutType: input.workoutType,
          exercises: input.exercises,
        }),
      })
      return adaptBlueprint(result)
    },
    async update(id: string, input: UpdateBlueprintInput): Promise<Blueprint> {
      const result = await apiFetch<any>(`/v1/blueprints/${id}`, {
        method: "PUT",
        body: JSON.stringify(input),
      })
      return adaptBlueprint(result)
    },
    async remove(id: string): Promise<void> {
      await apiFetch<void>(`/v1/blueprints/${id}`, { method: "DELETE" })
    },
  }

  // Backward-compat alias — templates ARE blueprints (is_program_source = false).
  // Existing callers that import `api.templates.*` keep working; new code should use
  // `api.blueprints.*`. This alias should be removed in a follow-up cleanup PR.
  const templates = blueprints

  const user = {
    async getSettings(): Promise<UserSettings> {
      const result = await apiFetch<any>("/v1/me")
      return adaptUserSettings(result)
    },
    async updateSettings(data: Partial<UserSettings>): Promise<UserSettings> {
      const result = await apiFetch<any>("/v1/me", {
        method: "PUT",
        body: JSON.stringify(data),
      })
      return adaptUserSettings(result)
    },
    async getOneRepMaxes(exerciseIds?: string[]): Promise<import("./api/types").OneRepMaxEntry[]> {
      const q = exerciseIds && exerciseIds.length > 0 ? `?exerciseIds=${exerciseIds.map(encodeURIComponent).join(",")}` : ""
      return apiFetch<import("./api/types").OneRepMaxEntry[]>(`/v1/me/one-rep-maxes${q}`)
    },
    async setOneRepMax(exerciseId: string, weight: number): Promise<import("./api/types").OneRepMaxEntry> {
      return apiFetch<import("./api/types").OneRepMaxEntry>(`/v1/me/one-rep-maxes/${exerciseId}`, {
        method: "PUT",
        body: JSON.stringify({ weight }),
      })
    },
    async deleteOneRepMax(exerciseId: string): Promise<void> {
      await apiFetch<void>(`/v1/me/one-rep-maxes/${exerciseId}`, { method: "DELETE" })
    },
  }

  const analytics = {
    async getAll(): Promise<AnalyticsData> {
      // Analytics endpoint not yet implemented — return empty data
      return {
        volumeOverTime: [],
        personalRecords: [],
        frequency: { workoutsPerWeek: 0, totalWorkouts: 0, weeklyBreakdown: [] },
        muscleDistribution: {},
      }
    },
  }

  const coaching = {
    async listClients(): Promise<import("./api/types").ClientRosterRow[]> {
      const result = await apiFetch<{ clients: import("./api/types").ClientRosterRow[] }>("/v1/coaching/clients")
      return result.clients
    },
    async getClientDetail(clientId: string): Promise<import("./api/types").ClientDetail> {
      return apiFetch<import("./api/types").ClientDetail>(`/v1/coaching/clients/${clientId}`)
    },
    async pauseClient(clientId: string): Promise<{ coachClient: import("./api/types").CoachClientRow }> {
      return apiFetch(`/v1/coaching/clients/${clientId}/pause`, { method: "PUT" })
    },
    async resumeClient(clientId: string): Promise<{ coachClient: import("./api/types").CoachClientRow }> {
      return apiFetch(`/v1/coaching/clients/${clientId}/resume`, { method: "PUT" })
    },
    async endClient(clientId: string): Promise<void> {
      await apiFetch<void>(`/v1/coaching/clients/${clientId}`, { method: "DELETE" })
    },
    async updateClientNotes(clientId: string, notes: string): Promise<{ coachClient: import("./api/types").CoachClientRow }> {
      return apiFetch(`/v1/coaching/clients/${clientId}/notes`, {
        method: "PUT",
        body: JSON.stringify({ notes }),
      })
    },
    async getClientHistory(clientId: string): Promise<import("./api/types").ClientHistoryResponse> {
      return apiFetch<import("./api/types").ClientHistoryResponse>(`/v1/coaching/clients/${clientId}/history`)
    },
    async listInvites(): Promise<import("./api/types").InviteList> {
      return apiFetch<import("./api/types").InviteList>("/v1/coaching/invites")
    },
    async createInvite(input: { email: string; message?: string }): Promise<{ invite: import("./api/types").Invite; link: string }> {
      return apiFetch("/v1/coaching/invites", {
        method: "POST",
        body: JSON.stringify({ email: input.email, message: input.message ?? "" }),
      })
    },
    async cancelInvite(id: string): Promise<void> {
      await apiFetch<void>(`/v1/coaching/invites/${id}`, { method: "DELETE" })
    },
    async resendInvite(id: string): Promise<{ invite: import("./api/types").Invite; link: string }> {
      return apiFetch(`/v1/coaching/invites/${id}/resend`, { method: "POST" })
    },
    async lookupPublicInvite(token: string): Promise<import("./api/types").PublicInviteLookup> {
      // Public endpoint — no auth header needed. Bypass apiFetch's auth requirement.
      const res = await fetch(`${API_BASE_URL}/v1/coaching-public/invites/${token}`)
      const json = await res.json()
      if (!res.ok) {
        const err = new Error(json?.error?.message || `API error ${res.status}`)
        ;(err as any).status = res.status
        ;(err as any).code = json?.error?.code
        throw err
      }
      return json.data as import("./api/types").PublicInviteLookup
    },
    async claimInvite(token: string): Promise<import("./api/types").ClaimInviteResult> {
      return apiFetch<import("./api/types").ClaimInviteResult>(`/v1/coaching/invites/${token}/claim`, { method: "POST" })
    },
    async getMyCoach(): Promise<import("./api/types").MyCoachResponse | null> {
      try {
        return await apiFetch<import("./api/types").MyCoachResponse>("/v1/coaching/my-coach")
      } catch (e: any) {
        if (e?.status === 404) return null
        throw e
      }
    },
  }

  const programs = {
    async list() { return [] },
    async getById(_id: string) { return {} as any },
    async create(_input: any) { return {} as any },
    async update(_id: string, _input: any) { return {} as any },
    async remove(_id: string) {},
    async startWorkout(_programId: string, _programWorkoutId: string) { return {} as any },
    async listProgramWorkouts(programId: string): Promise<import("./api/types").ProgramWorkoutsResponse> {
      return apiFetch<import("./api/types").ProgramWorkoutsResponse>(`/v1/coaching/programs/${programId}/workouts`)
    },
    async createProgramWorkout(programId: string, input: {
      weekNumber: number
      dayOfWeek: number
      name: string
      workoutType: string
      notes?: string
    }): Promise<{ programWorkout: import("./api/types").ProgramWorkoutListItem }> {
      return apiFetch(`/v1/coaching/programs/${programId}/workouts`, {
        method: "POST",
        body: JSON.stringify({ ...input, notes: input.notes ?? "", exercises: [] }),
      })
    },
    async updateProgramWorkout(id: string, patch: {
      name?: string
      weekNumber?: number
      dayOfWeek?: number
      workoutType?: string
      notes?: string
    }): Promise<{ programWorkout: import("./api/types").ProgramWorkoutListItem }> {
      return apiFetch(`/v1/coaching/program-workouts/${id}`, {
        method: "PUT",
        body: JSON.stringify(patch),
      })
    },
    async deleteProgramWorkout(id: string): Promise<void> {
      await apiFetch<void>(`/v1/coaching/program-workouts/${id}`, { method: "DELETE" })
    },
    async expandProgram(programId: string, additionalWeeks: number): Promise<{ program: { id: string; weeks: number } }> {
      return apiFetch(`/v1/coaching/programs/${programId}/expand`, {
        method: "POST",
        body: JSON.stringify({ additionalWeeks }),
      })
    },
    async updateProgramBlocks(
      programId: string,
      blocks: import("./api/types").ProgramBlock[],
    ): Promise<{ program: { id: string; blocks: import("./api/types").ProgramBlock[] } }> {
      return apiFetch(`/v1/coaching/programs/${programId}`, {
        method: "PUT",
        body: JSON.stringify({ blocks }),
      })
    },
    async startProgramWorkout(id: string): Promise<{ workout: { id: string; status: string } }> {
      return apiFetch(`/v1/coaching/program-workouts/${id}/start`, { method: "POST" })
    },
    async getProgramWorkoutHistory(programWorkoutId: string): Promise<ProgramWorkoutHistoryResponse> {
      const res = await apiFetch<ProgramWorkoutHistoryResponse>(`/v1/coaching/program-workouts/${programWorkoutId}/history`)
      return res
    },
  }

  return { exercises, workouts, templates, blueprints, user, analytics, coaching, programs }
}

// Keep the type name for backward compatibility
export type LocalServices = ReturnType<typeof createRemoteServices>
