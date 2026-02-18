import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Invalid email"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const loginSchema = z.object({
  email: z.string().email("Invalid email"),
  password: z.string().min(1, "Password is required"),
});

export const exerciseSchema = z.object({
  name: z.string().min(1, "Name is required"),
  category: z.enum(["compound", "isolation", "cardio", "bodyweight"]),
  primaryMuscles: z.array(z.string()).min(1, "Select at least one muscle group"),
  secondaryMuscles: z.array(z.string()).default([]),
  equipment: z.enum([
    "barbell",
    "dumbbell",
    "machine",
    "cable",
    "bodyweight",
    "band",
    "kettlebell",
    "other",
  ]),
  instructions: z.string().default(""),
  isBodyweight: z.boolean().default(false),
});

export const templateSchema = z.object({
  name: z.string().min(1, "Template name is required"),
  description: z.string().default(""),
  exercises: z.array(
    z.object({
      exerciseId: z.string(),
      order: z.number(),
      targetSets: z.number().min(1).default(3),
      targetRepsMin: z.number().min(1).default(8),
      targetRepsMax: z.number().min(1).default(12),
      targetWeight: z.number().nullable().default(null),
      restSeconds: z.number().default(90),
      supersetGroup: z.number().nullable().default(null),
      notes: z.string().default(""),
    })
  ),
});

export const workoutSetSchema = z.object({
  setNumber: z.number(),
  setType: z.enum(["warmup", "working", "drop", "amrap", "failure"]).default("working"),
  weight: z.number().nullable().default(null),
  reps: z.number().nullable().default(null),
  rpe: z.number().min(1).max(10).nullable().default(null),
  rir: z.number().min(0).max(5).nullable().default(null),
  completed: z.boolean().default(false),
  isBodyweight: z.boolean().default(false),
  durationSec: z.number().nullable().default(null),
  distance: z.number().nullable().default(null),
});

export const userSettingsSchema = z.object({
  name: z.string().min(1, "Name is required").optional(),
  unitSystem: z.enum(["imperial", "metric"]).optional(),
  defaultRestSec: z.number().min(0).max(600).optional(),
  showRpe: z.boolean().optional(),
  showRir: z.boolean().optional(),
  bodyweight: z.number().positive().nullable().optional(),
  defaultRepsMin: z.number().min(1).max(100).optional(),
  defaultRepsMax: z.number().min(1).max(100).optional(),
  defaultSets: z.number().min(1).max(20).optional(),
  isCoach: z.boolean().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(6, "New password must be at least 6 characters"),
});

export const builderSetSchema = z.object({
  uid: z.string(),
  setNumber: z.number().min(1),
  setType: z.enum(["warmup", "working", "drop", "amrap", "failure"]),
  weight: z.number().nullable(),
  reps: z.number().min(1).nullable(),
  rpe: z.number().min(1).max(10).nullable(),
});

// Alias for backwards compat during transition
export const templateSetSchema = builderSetSchema;

// Section-specific schemas for React Hook Form
export const profileSchema = z.object({
  name: z.string().min(1, "Name is required"),
});

export const unitsDefaultsSchema = z.object({
  unitSystem: z.enum(["imperial", "metric"]),
  defaultRestSec: z.number().min(0, "Must be 0 or more").max(600, "Max 600 seconds"),
  defaultSets: z.number().min(1, "At least 1 set").max(20, "Max 20 sets"),
  defaultRepsMin: z.number().min(1, "At least 1 rep").max(100, "Max 100 reps"),
  defaultRepsMax: z.number().min(1, "At least 1 rep").max(100, "Max 100 reps"),
});

export const trackingSchema = z.object({
  showRpe: z.boolean(),
  showRir: z.boolean(),
  bodyweight: z.number().positive("Must be positive").nullable(),
});

export const securityFormSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z.string().min(6, "New password must be at least 6 characters"),
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const workoutBuilderFormSchema = z.object({
  name: z.string().min(1, "Name is required"),
  description: z.string(),
  exercises: z
    .array(
      z.object({
        uid: z.string(),
        exerciseId: z.string(),
        exerciseName: z.string(),
        equipment: z.string(),
        isBodyweight: z.boolean(),
        order: z.number(),
        restSeconds: z.number().min(0),
        supersetGroup: z.number().nullable(),
        notes: z.string(),
        sets: z.array(builderSetSchema).min(1),
      })
    )
    .min(1, "Add at least one exercise"),
});

// Alias for backwards compat
export const templateFormSchema = workoutBuilderFormSchema;

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ExerciseInput = z.infer<typeof exerciseSchema>;
export type TemplateInput = z.infer<typeof templateSchema>;
export type WorkoutSetInput = z.infer<typeof workoutSetSchema>;
export type UserSettingsInput = z.infer<typeof userSettingsSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ProfileFormData = z.infer<typeof profileSchema>;
export type UnitsDefaultsFormData = z.infer<typeof unitsDefaultsSchema>;
export type TrackingFormData = z.infer<typeof trackingSchema>;
export type SecurityFormData = z.infer<typeof securityFormSchema>;
export type WorkoutBuilderFormData = z.infer<typeof workoutBuilderFormSchema>;
export type BuilderSetFormData = z.infer<typeof builderSetSchema>;
// Aliases
export type TemplateFormData = WorkoutBuilderFormData;
export type TemplateSetFormData = BuilderSetFormData;

// Password reset schemas
export const forgotPasswordSchema = z.object({
  email: z.string().email("Invalid email address"),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().min(1, "Token is required"),
    password: z.string().min(6, "Password must be at least 6 characters"),
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

// Coaching schemas
export const inviteClientSchema = z.object({
  email: z.string().email("Invalid email address"),
});

export const programWorkoutSchema = z.object({
  name: z.string().min(1, "Workout name is required"),
  dayOfWeek: z.number().min(0).max(6),
  weekNumber: z.number().min(1),
  order: z.number().default(0),
  sourceWorkoutId: z.string().optional(),
});

export const createProgramSchema = z.object({
  name: z.string().min(1, "Program name is required"),
  description: z.string().default(""),
  startDate: z.string().min(1, "Start date is required"),
  weeks: z.number().min(1).max(52).default(4),
  clientId: z.string().nullable().default(null),
  workouts: z.array(programWorkoutSchema).default([]),
});

export const updateProgramSchema = createProgramSchema.partial().extend({
  status: z.enum(["draft", "active", "completed"]).optional(),
});

export type InviteClientInput = z.infer<typeof inviteClientSchema>;
export type ProgramWorkoutInput = z.infer<typeof programWorkoutSchema>;
export type CreateProgramInput = z.infer<typeof createProgramSchema>;
export type UpdateProgramInput = z.infer<typeof updateProgramSchema>;
