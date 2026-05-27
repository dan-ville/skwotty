import { z } from "zod";
import { WORKOUT_STATUSES, SET_TYPES } from "../constants";

// ── Shared sub-schemas ──

const setInputSchema = z.object({
  setNumber: z.number(),
  setType: z.enum(SET_TYPES).default("working"),
  weight: z.number().nullable().optional(),
  reps: z.number().nullable().optional(),
  rpe: z.number().min(1).max(10).nullable().optional(),
  rir: z.number().min(0).max(5).nullable().optional(),
  prescribedPct1rm: z.number().min(0).max(200).nullable().optional(),
  isBodyweight: z.boolean().optional(),
  distance: z.number().nullable().optional(),
  durationSec: z.number().nullable().optional(),
  skipped: z.boolean().optional(),
});

const exerciseInputSchema = z.object({
  exerciseId: z.string(),
  order: z.number(),
  restSeconds: z.number().optional(),
  supersetGroup: z.number().nullable().optional(),
  notes: z.string().optional(),
  sets: z.array(setInputSchema).optional(),
});

// ── Workout DTOs ──

export const createWorkoutDto = z.object({
  name: z.string().optional(),
  description: z.string().optional(),
  sourceBlueprintId: z.string().optional(),
  notes: z.string().optional(),
  bodyweight: z.number().nullable().optional(),
  status: z.enum(WORKOUT_STATUSES).optional(),
  exercises: z.array(exerciseInputSchema).optional(),
});

export type CreateWorkoutDto = z.infer<typeof createWorkoutDto>;

export const updateWorkoutDto = z.object({
  name: z.string().optional(),
  description: z.string().optional(),
  status: z.enum(WORKOUT_STATUSES).optional(),
  notes: z.string().optional(),
  bodyweight: z.number().nullable().optional(),
  startedAt: z.string().optional(),
  completedAt: z.string().optional(),
  exercises: z.array(exerciseInputSchema).optional(),
});

export type UpdateWorkoutDto = z.infer<typeof updateWorkoutDto>;

export const listWorkoutsQuery = z.object({
  status: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

export type ListWorkoutsQuery = z.infer<typeof listWorkoutsQuery>;

// ── Sub-resource DTOs ──

export const addExerciseDto = z.object({
  exerciseId: z.string(),
  supersetGroup: z.number().nullable().optional(),
  notes: z.string().optional(),
  sets: z.number().optional(),
  isWarmup: z.boolean().optional(),
});

export type AddExerciseDto = z.infer<typeof addExerciseDto>;

export const updateExerciseDto = z.object({
  order: z.number().optional(),
  supersetGroup: z.number().nullable().optional(),
  notes: z.string().optional(),
  restSeconds: z.number().nullable().optional(),
  weightUnit: z.string().optional(),
  isBodyweight: z.boolean().optional(),
  trackDuration: z.boolean().optional(),
});

export type UpdateExerciseDto = z.infer<typeof updateExerciseDto>;

export const reorderExercisesDto = z.object({
  exerciseIds: z.array(z.string()),
});

export type ReorderExercisesDto = z.infer<typeof reorderExercisesDto>;

export const addSetDto = z.object({
  setNumber: z.number().optional(),
  setType: z.enum(SET_TYPES).optional(),
  weight: z.number().nullable().optional(),
  reps: z.number().nullable().optional(),
  rpe: z.number().min(1).max(10).nullable().optional(),
  rir: z.number().min(0).max(5).nullable().optional(),
  prescribedPct1rm: z.number().min(0).max(200).nullable().optional(),
  isBodyweight: z.boolean().optional(),
  distance: z.number().nullable().optional(),
  durationSec: z.number().nullable().optional(),
});

export type AddSetDto = z.infer<typeof addSetDto>;

export const updateSetDto = z.object({
  setType: z.enum(SET_TYPES).optional(),
  weight: z.number().nullable().optional(),
  reps: z.number().nullable().optional(),
  rpe: z.number().min(1).max(10).nullable().optional(),
  rir: z.number().min(0).max(5).nullable().optional(),
  prescribedPct1rm: z.number().min(0).max(200).nullable().optional(),
  completed: z.boolean().optional(),
  skipped: z.boolean().optional(),
  isBodyweight: z.boolean().optional(),
  distance: z.number().nullable().optional(),
  durationSec: z.number().nullable().optional(),
});

export type UpdateSetDto = z.infer<typeof updateSetDto>;

export const batchUpdateSetsDto = z.object({
  sets: z.array(
    updateSetDto.extend({
      id: z.string(),
      setNumber: z.number().optional(),
    }),
  ),
});

export type BatchUpdateSetsDto = z.infer<typeof batchUpdateSetsDto>;

export const previousSetsQuery = z.object({
  exerciseId: z.string(),
});

export type PreviousSetsQuery = z.infer<typeof previousSetsQuery>;
