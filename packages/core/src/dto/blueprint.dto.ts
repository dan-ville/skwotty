import { z } from "zod"

export const BlueprintSetSchema = z.object({
  id: z.string(),
  setNumber: z.number().int(),
  setType: z.string(),
  weight: z.number().nullable(),
  reps: z.number().int().nullable(),
  rpe: z.number().nullable(),
  rir: z.number().int().nullable(),
  prescribedPct1rm: z.number().nullable(),
  isBodyweight: z.boolean(),
})
export type BlueprintSet = z.infer<typeof BlueprintSetSchema>

export const BlueprintExerciseSchema = z.object({
  id: z.string(),
  exerciseId: z.string(),
  order: z.number().int(),
  supersetGroup: z.number().int().nullable(),
  notes: z.string(),
  isWarmup: z.boolean(),
  restSeconds: z.number().int().nullable(),
  weightUnit: z.string(),
  isBodyweight: z.boolean(),
  trackDuration: z.boolean(),
  sets: z.array(BlueprintSetSchema),
  exercise: z.object({
    id: z.string(),
    name: z.string(),
    equipment: z.string(),
    primaryMuscles: z.array(z.string()),
    isBodyweight: z.boolean().nullable(),
  }).optional(),
})
export type BlueprintExercise = z.infer<typeof BlueprintExerciseSchema>

export const BlueprintSchema = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string(),
  description: z.string(),
  notes: z.string(),
  workoutType: z.string(),
  isProgramSource: z.boolean(),
  createdAt: z.string(),
  exercises: z.array(BlueprintExerciseSchema),
})
export type Blueprint = z.infer<typeof BlueprintSchema>

export const CreateBlueprintInputSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  notes: z.string().optional(),
  workoutType: z.string().optional(),
  exercises: z.array(z.object({
    exerciseId: z.string(),
    order: z.number().int(),
    supersetGroup: z.number().int().nullable().optional(),
    notes: z.string().optional(),
    isWarmup: z.boolean().optional(),
    restSeconds: z.number().int().nullable().optional(),
    weightUnit: z.string().optional(),
    isBodyweight: z.boolean().optional(),
    trackDuration: z.boolean().optional(),
    sets: z.array(z.object({
      setNumber: z.number().int(),
      setType: z.string().optional(),
      weight: z.number().nullable().optional(),
      reps: z.number().int().nullable().optional(),
      rpe: z.number().nullable().optional(),
      rir: z.number().int().nullable().optional(),
      prescribedPct1rm: z.number().min(0).max(200).nullable().optional(),
      isBodyweight: z.boolean().optional(),
    })),
  })),
})
export type CreateBlueprintInput = z.infer<typeof CreateBlueprintInputSchema>

export const UpdateBlueprintInputSchema = CreateBlueprintInputSchema.partial()
export type UpdateBlueprintInput = z.infer<typeof UpdateBlueprintInputSchema>
