import { z } from "zod";

const templateSetSchema = z.object({
  setNumber: z.number(),
  setType: z.string().default("working"),
  weight: z.number().nullable().optional(),
  reps: z.number().nullable().optional(),
  rpe: z.number().min(1).max(10).nullable().optional(),
});

const templateExerciseSchema = z.object({
  exerciseId: z.string(),
  order: z.number(),
  restSeconds: z.number().optional(),
  supersetGroup: z.number().nullable().optional(),
  notes: z.string().optional(),
  sets: z.array(templateSetSchema).optional(),
});

export const createTemplateDto = z.object({
  name: z.string().min(1, "Name is required"),
  description: z.string().default(""),
  exercises: z.array(templateExerciseSchema).default([]),
});

export type CreateTemplateDto = z.infer<typeof createTemplateDto>;

export const updateTemplateDto = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  exercises: z.array(templateExerciseSchema).optional(),
});

export type UpdateTemplateDto = z.infer<typeof updateTemplateDto>;
