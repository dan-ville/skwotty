import { pgTable, text, integer, real, boolean, timestamp, jsonb, primaryKey, index } from "drizzle-orm/pg-core"

// ── Users & Auth ──

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  email: text("email").unique().notNull(),
  name: text("name"),
  hashedPassword: text("hashed_password"),
  unitSystem: text("unit_system").notNull().default("imperial"),
  defaultRestSec: integer("default_rest_sec").notNull().default(90),
  defaultRepsMin: integer("default_reps_min").notNull().default(8),
  defaultRepsMax: integer("default_reps_max").notNull().default(12),
  defaultSets: integer("default_sets").notNull().default(3),
  showRpe: boolean("show_rpe").notNull().default(true),
  showRir: boolean("show_rir").notNull().default(false),
  bodyweight: real("bodyweight"),
  isCoach: boolean("is_coach").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_users_email").on(t.email),
])

export const userOauth = pgTable("user_oauth", {
  provider: text("provider").notNull(),
  providerUserId: text("provider_user_id").notNull(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  email: text("email"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.provider, t.providerUserId] }),
])

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (t) => [
  index("idx_sessions_user").on(t.userId),
])

export const apiKeys = pgTable("api_keys", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  keyHash: text("key_hash").notNull(),
  keyPrefix: text("key_prefix").notNull(),
  // NULL = legacy key, treated as having all scopes. New keys always set this.
  scopes: jsonb("scopes").$type<string[] | null>(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, (t) => [
  index("idx_api_keys_hash").on(t.keyHash),
  index("idx_api_keys_user").on(t.userId),
])

// Append-only audit trail for sensitive actions (writes + deletes).
// Records which user/key performed which action on which entity.
export const auditLog = pgTable("audit_log", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  apiKeyId: text("api_key_id"),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_audit_user_created").on(t.userId, t.createdAt),
  index("idx_audit_entity").on(t.entityType, t.entityId),
])

// ── Exercises ──

export const exercises = pgTable("exercises", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => users.id),
  name: text("name").notNull(),
  category: text("category").notNull(),
  equipment: text("equipment").notNull(),
  primaryMuscles: jsonb("primary_muscles").notNull().$type<string[]>().default([]),
  secondaryMuscles: jsonb("secondary_muscles").notNull().$type<string[]>().default([]),
  instructions: text("instructions"),
  isBodyweight: boolean("is_bodyweight").notNull().default(false),
  isCustom: boolean("is_custom").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  index("idx_exercises_user").on(t.userId),
  index("idx_exercises_category").on(t.category),
  index("idx_exercises_equipment").on(t.equipment),
  index("idx_exercises_deleted").on(t.deletedAt),
])

// ── Workouts ──

export const workouts = pgTable("workouts", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  status: text("status").notNull().default("in_progress"),
  startedAt: timestamp("started_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  durationSec: integer("duration_sec"),
  notes: text("notes").notNull().default(""),
  bodyweight: real("bodyweight"),
  sourceBlueprintId: text("source_blueprint_id").references(() => workoutBlueprints.id, { onDelete: "set null" }),
  workoutType: text("workout_type").notNull().default("strength"),
  programWorkoutId: text("program_workout_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  index("idx_workouts_user_status").on(t.userId, t.status),
  index("idx_workouts_user_created").on(t.userId, t.createdAt),
  index("idx_workouts_program_workout").on(t.programWorkoutId),
  index("idx_workouts_deleted").on(t.deletedAt),
])

export const workoutExercises = pgTable("workout_exercises", {
  id: text("id").primaryKey(),
  workoutId: text("workout_id").notNull().references(() => workouts.id, { onDelete: "cascade" }),
  exerciseId: text("exercise_id").notNull().references(() => exercises.id),
  order: integer("order").notNull(),
  supersetGroup: integer("superset_group"),
  notes: text("notes").notNull().default(""),
  isWarmup: boolean("is_warmup").notNull().default(false),
  restSeconds: integer("rest_seconds"),
  weightUnit: text("weight_unit").notNull().default("lbs"),
  isBodyweight: boolean("is_bodyweight").notNull().default(false),
  trackDuration: boolean("track_duration").notNull().default(false),
}, (t) => [
  index("idx_we_workout").on(t.workoutId),
])

export const workoutSets = pgTable("workout_sets", {
  id: text("id").primaryKey(),
  workoutExerciseId: text("workout_exercise_id").notNull().references(() => workoutExercises.id, { onDelete: "cascade" }),
  setNumber: integer("set_number").notNull(),
  setType: text("set_type").notNull().default("working"),
  weight: real("weight"),
  reps: integer("reps"),
  rpe: real("rpe"),
  rir: integer("rir"),
  // Copied from the source blueprint when the workout is seeded from one.
  // Live-workout UI renders "x% × reps" alongside the actual weight input;
  // the absolute `weight` column still records what the client actually lifted.
  prescribedPct1rm: real("prescribed_pct_1rm"),
  completed: boolean("completed").notNull().default(false),
  skipped: boolean("skipped").notNull().default(false),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  durationSec: integer("duration_sec"),
  isBodyweight: boolean("is_bodyweight").notNull().default(false),
}, (t) => [
  index("idx_ws_exercise").on(t.workoutExerciseId),
])

// ── Workout Blueprints (definitions — reusable templates + program-source rows) ──

export const workoutBlueprints = pgTable("workout_blueprints", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  notes: text("notes").notNull().default(""),
  workoutType: text("workout_type").notNull().default("strength"),
  isProgramSource: boolean("is_program_source").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  index("idx_blueprints_user").on(t.userId),
  index("idx_blueprints_user_kind").on(t.userId, t.isProgramSource),
  index("idx_blueprints_deleted").on(t.deletedAt),
])

export const blueprintExercises = pgTable("blueprint_exercises", {
  id: text("id").primaryKey(),
  blueprintId: text("blueprint_id").notNull().references(() => workoutBlueprints.id, { onDelete: "cascade" }),
  exerciseId: text("exercise_id").notNull().references(() => exercises.id),
  order: integer("order").notNull(),
  supersetGroup: integer("superset_group"),
  notes: text("notes").notNull().default(""),
  isWarmup: boolean("is_warmup").notNull().default(false),
  restSeconds: integer("rest_seconds"),
  weightUnit: text("weight_unit").notNull().default("lbs"),
  isBodyweight: boolean("is_bodyweight").notNull().default(false),
  trackDuration: boolean("track_duration").notNull().default(false),
}, (t) => [
  index("idx_be_blueprint").on(t.blueprintId),
])

export const blueprintSets = pgTable("blueprint_sets", {
  id: text("id").primaryKey(),
  blueprintExerciseId: text("blueprint_exercise_id").notNull().references(() => blueprintExercises.id, { onDelete: "cascade" }),
  setNumber: integer("set_number").notNull(),
  setType: text("set_type").notNull().default("working"),
  weight: real("weight"),
  reps: integer("reps"),
  rpe: real("rpe"),
  rir: integer("rir"),
  // When non-null, the coach is prescribing intensity as % of the client's 1RM
  // rather than an absolute weight. Render path prefers this over `weight`.
  prescribedPct1rm: real("prescribed_pct_1rm"),
  isBodyweight: boolean("is_bodyweight").notNull().default(false),
}, (t) => [
  index("idx_bs_exercise").on(t.blueprintExerciseId),
])

// ── 1RM (manual override per exercise) ──
// When set, takes precedence over the auto-derived 1RM from personal_records.
// Used to convert prescribed `prescribed_pct_1rm` into an actual-weight hint
// in the live-workout flow.

export const userOneRepMaxes = pgTable("user_one_rep_maxes", {
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  exerciseId: text("exercise_id").notNull().references(() => exercises.id, { onDelete: "cascade" }),
  weight: real("weight").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.exerciseId] }),
  index("idx_user_1rm_user").on(t.userId),
])

// ── Personal Records ──

export const personalRecords = pgTable("personal_records", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  exerciseId: text("exercise_id").notNull().references(() => exercises.id),
  type: text("type").notNull(),
  value: real("value").notNull(),
  workoutId: text("workout_id").references(() => workouts.id, { onDelete: "set null" }),
  achievedAt: timestamp("achieved_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_pr_user_exercise").on(t.userId, t.exerciseId),
])

// ── Media ──

export const media = pgTable("media", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  filename: text("filename").notNull(),
  path: text("path").notNull(),
  thumbnailPath: text("thumbnail_path"),
  mimeType: text("mime_type").notNull().default("image/jpeg"),
  entityType: text("entity_type"),
  entityId: text("entity_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_media_user").on(t.userId),
  index("idx_media_entity").on(t.entityType, t.entityId),
])

// ── Programs ──

// `blocks` groups program workouts into coach-defined phases (e.g. "Hypertrophy
// block", "Strength block") for the By-Block calendar view. JSONB rather than
// a normalized `program_blocks` table — the structure is small, mutates
// together, and never gets queried on its inner fields. Each block stores a
// stable `id` so the UI can keep React keys + assignment refs durable across
// renames.
export type ProgramBlock = {
  id: string
  name: string
  programWorkoutIds: string[]
}

export const programs = pgTable("programs", {
  id: text("id").primaryKey(),
  coachId: text("coach_id").notNull().references(() => users.id),
  clientId: text("client_id").references(() => users.id),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  status: text("status").notNull().default("active"),
  startDate: text("start_date"),
  weeks: integer("weeks").notNull().default(4),
  blocks: jsonb("blocks").notNull().$type<ProgramBlock[]>().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_programs_coach").on(t.coachId),
  index("idx_programs_client").on(t.clientId),
])

export const programWorkouts = pgTable("program_workouts", {
  id: text("id").primaryKey(),
  programId: text("program_id").notNull().references(() => programs.id, { onDelete: "cascade" }),
  sourceBlueprintId: text("source_blueprint_id").references(() => workoutBlueprints.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  dayOfWeek: integer("day_of_week").notNull(),
  weekNumber: integer("week_number").notNull(),
  order: integer("order").notNull(),
  notes: text("notes").notNull().default(""),
})

// ── Coaching ──

export const coachClients = pgTable("coach_clients", {
  id: text("id").primaryKey(),
  coachId: text("coach_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  clientId: text("client_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("active"),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  pausedAt: timestamp("paused_at", { withTimezone: true }),
  endedAt: timestamp("ended_at", { withTimezone: true }),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_coach_clients_coach").on(t.coachId),
  index("idx_coach_clients_client").on(t.clientId),
])

export const coachingInvites = pgTable("coaching_invites", {
  id: text("id").primaryKey(),
  coachId: text("coach_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  token: text("token").notNull().unique(),
  message: text("message").notNull().default(""),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  claimedAt: timestamp("claimed_at", { withTimezone: true }),
  claimedByUserId: text("claimed_by_user_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_coaching_invites_coach").on(t.coachId, t.claimedAt),
  index("idx_coaching_invites_token").on(t.token),
])
