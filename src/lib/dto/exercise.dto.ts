import { z } from "zod";

export const listExercisesQuery = z.object({
  category: z.string().optional(),
  muscle: z.string().optional(),
  equipment: z.string().optional(),
  search: z.string().optional(),
});

export type ListExercisesQuery = z.infer<typeof listExercisesQuery>;

export const createExerciseDto = z.object({
  name: z.string().min(1, "Name is required"),
  category: z.enum(["compound", "isolation", "cardio", "bodyweight"]),
  primaryMuscles: z.array(z.string()).default([]),
  secondaryMuscles: z.array(z.string()).default([]),
  equipment: z.enum([
    "barbell", "dumbbell", "machine", "cable",
    "bodyweight", "band", "kettlebell", "other",
  ]).default("other"),
  instructions: z.string().default(""),
  isBodyweight: z.boolean().default(false),
});

export type CreateExerciseDto = z.infer<typeof createExerciseDto>;

export const updateExerciseDto = z.object({
  name: z.string().min(1).optional(),
  category: z.enum(["compound", "isolation", "cardio", "bodyweight"]).optional(),
  primaryMuscles: z.array(z.string()).optional(),
  secondaryMuscles: z.array(z.string()).optional(),
  equipment: z.enum([
    "barbell", "dumbbell", "machine", "cable",
    "bodyweight", "band", "kettlebell", "other",
  ]).optional(),
  instructions: z.string().optional(),
  isBodyweight: z.boolean().optional(),
});

export type UpdateExerciseDto = z.infer<typeof updateExerciseDto>;
