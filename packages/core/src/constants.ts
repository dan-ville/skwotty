// ── Domain enums ──
// Single source of truth for all enum values used across DTOs, validators, and components.

export const WORKOUT_STATUSES = ["in_progress", "completed", "template", "planned"] as const;
export type WorkoutStatus = (typeof WORKOUT_STATUSES)[number];

export const SET_TYPES = ["warmup", "working", "drop", "amrap", "failure"] as const;
export type SetType = (typeof SET_TYPES)[number];

export const EXERCISE_CATEGORIES = ["compound", "isolation", "cardio", "bodyweight"] as const;
export type ExerciseCategory = (typeof EXERCISE_CATEGORIES)[number];

export const EQUIPMENT_TYPES = [
  "barbell", "dumbbell", "machine", "cable",
  "bodyweight", "band", "kettlebell", "other",
] as const;
export type EquipmentType = (typeof EQUIPMENT_TYPES)[number];

export const UNIT_SYSTEMS = ["imperial", "metric"] as const;
export type UnitSystem = (typeof UNIT_SYSTEMS)[number];

export const PROGRAM_STATUSES = ["active", "paused", "archived"] as const;
export type ProgramStatus = (typeof PROGRAM_STATUSES)[number];

export const WORKOUT_TYPES = ["strength", "cardio", "mobility", "conditioning", "other"] as const;
export type WorkoutType = (typeof WORKOUT_TYPES)[number];

export const COACH_CLIENT_STATUSES = ["pending", "active", "paused", "ended"] as const;
export type CoachClientStatus = (typeof COACH_CLIENT_STATUSES)[number];
