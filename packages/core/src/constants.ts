// ── Domain enums ──
// Single source of truth for all enum values used across DTOs, validators, and components.

export const WORKOUT_STATUSES = ["planned", "in_progress", "completed"] as const;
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

// ── API Key Scopes ──
// Permissions granted to API keys. Session tokens (web/mobile logins)
// implicitly have all scopes; only sk_* keys are scope-gated.
//
// Convention: "<resource>:<action>". Resources map to top-level /v1/<resource>
// routes; actions are read / write / delete. A "write" scope does NOT imply
// "delete" — those are intentionally split so scripts can mutate without
// being able to destroy data.
export const API_KEY_SCOPES = [
  "workouts:read", "workouts:write", "workouts:delete",
  "exercises:read", "exercises:write", "exercises:delete",
  "templates:read", "templates:write", "templates:delete",
  "blueprints:read", "blueprints:write", "blueprints:delete",
  "user:read", "user:write",
  "media:read", "media:write", "media:delete",
  "coaching:read", "coaching:write", "coaching:delete",
  "keys:read", "keys:write", "keys:delete",
  "audit:read",
] as const;
export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

// Default scopes assigned when a key is created without an explicit `scopes` list.
// Deliberately omits all *:delete scopes — destructive ops must be opted into.
export const DEFAULT_API_KEY_SCOPES: ApiKeyScope[] = [
  "workouts:read", "workouts:write",
  "exercises:read", "exercises:write",
  "templates:read", "templates:write",
  "blueprints:read", "blueprints:write",
  "user:read",
  "media:read", "media:write",
];
