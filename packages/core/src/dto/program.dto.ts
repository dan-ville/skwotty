import { z } from "zod";
import { PROGRAM_STATUSES } from "../constants";

const programWorkoutSchema = z.object({
  name: z.string().min(1),
  dayOfWeek: z.number().min(0).max(6),
  weekNumber: z.number().min(1),
  order: z.number().default(0),
  sourceBlueprintId: z.string().optional(),
});

// Coach-defined phase grouping for the By-Block calendar view.
export const programBlockSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  programWorkoutIds: z.array(z.string()).default([]),
});
export type ProgramBlockDto = z.infer<typeof programBlockSchema>;

export const createProgramDto = z.object({
  name: z.string().min(1, "Program name is required"),
  description: z.string().default(""),
  startDate: z.string().min(1, "Start date is required"),
  weeks: z.number().min(1).max(52).default(4),
  clientId: z.string().nullable().default(null),
  workouts: z.array(programWorkoutSchema).default([]),
  blocks: z.array(programBlockSchema).default([]),
});

export type CreateProgramDto = z.infer<typeof createProgramDto>;

export const updateProgramDto = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  startDate: z.string().optional(),
  weeks: z.number().min(1).max(52).optional(),
  status: z.enum(PROGRAM_STATUSES).optional(),
  clientId: z.string().nullable().optional(),
  workouts: z.array(programWorkoutSchema).optional(),
  blocks: z.array(programBlockSchema).optional(),
});

export type UpdateProgramDto = z.infer<typeof updateProgramDto>;

export const startWorkoutDto = z.object({
  programWorkoutId: z.string().min(1, "programWorkoutId is required"),
});

export type StartWorkoutDto = z.infer<typeof startWorkoutDto>;
