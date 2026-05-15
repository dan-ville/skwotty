import { z } from "zod"
import { COACH_CLIENT_STATUSES, WORKOUT_TYPES } from "../constants"

// ── Invite ──

export const createInviteDto = z.object({
  email: z.string().email("Invalid email address"),
  message: z.string().max(500, "Welcome note max 500 chars").default(""),
})
export type CreateInviteDto = z.infer<typeof createInviteDto>

// Legacy alias kept for existing callers; prefer createInviteDto for new code.
export const inviteClientDto = z.object({
  email: z.string().email("Invalid email address"),
})
export type InviteClientDto = z.infer<typeof inviteClientDto>

// ── Coach-client lifecycle ──

export const coachClientStatusSchema = z.enum(COACH_CLIENT_STATUSES)

// Program status (active/paused/archived) lives in constants.ts as PROGRAM_STATUSES.
// updateProgramDto is exported from program.dto.ts — reuse that for program updates.

export const expandProgramDto = z.object({
  additionalWeeks: z.number().int().min(1).max(52).default(1),
})
export type ExpandProgramDto = z.infer<typeof expandProgramDto>

// ── ProgramWorkout ──

export const workoutTypeSchema = z.enum(WORKOUT_TYPES)

export const programWorkoutSetDto = z.object({
  setNumber: z.number().int().min(1),
  setType: z.string().default("working"),
  weight: z.number().nullable().optional(),
  reps: z.number().int().nullable().optional(),
  rpe: z.number().nullable().optional(),
  rir: z.number().int().nullable().optional(),
  prescribedPct1rm: z.number().min(0).max(200).nullable().optional(),
  durationSec: z.number().int().nullable().optional(),
  isBodyweight: z.boolean().default(false),
})
export type ProgramWorkoutSetDto = z.infer<typeof programWorkoutSetDto>

export const programWorkoutExerciseDto = z.object({
  exerciseId: z.string(),
  order: z.number().int().min(0),
  supersetGroup: z.number().int().nullable().optional(),
  notes: z.string().default(""),
  isWarmup: z.boolean().default(false),
  restSeconds: z.number().int().nullable().optional(),
  weightUnit: z.string().default("lbs"),
  isBodyweight: z.boolean().default(false),
  trackDuration: z.boolean().default(false),
  sets: z.array(programWorkoutSetDto).min(1),
})
export type ProgramWorkoutExerciseDto = z.infer<typeof programWorkoutExerciseDto>

export const createProgramWorkoutDto = z.object({
  weekNumber: z.number().int().min(1).max(52),
  dayOfWeek: z.number().int().min(0).max(6),
  name: z.string().min(1).max(120),
  workoutType: workoutTypeSchema.default("strength"),
  notes: z.string().max(2000).default(""),
  exercises: z.array(programWorkoutExerciseDto).default([]),
})
export type CreateProgramWorkoutDto = z.infer<typeof createProgramWorkoutDto>

export const updateProgramWorkoutDto = createProgramWorkoutDto.partial()
export type UpdateProgramWorkoutDto = z.infer<typeof updateProgramWorkoutDto>

export const copyProgramWorkoutDto = z.object({
  targetWeekNumber: z.number().int().min(1).max(52),
  targetDayOfWeek: z.number().int().min(0).max(6),
  applyAcrossAllWeeks: z.boolean().default(false),
})
export type CopyProgramWorkoutDto = z.infer<typeof copyProgramWorkoutDto>

export const updateClientNotesDto = z.object({
  notes: z.string().max(5000, "Notes max 5000 chars"),
})
export type UpdateClientNotesDto = z.infer<typeof updateClientNotesDto>
