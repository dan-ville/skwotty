// Services (factory functions)
export { createWorkoutService } from "./services/workout.service";
export { createExerciseService } from "./services/exercise.service";
export { createTemplateService } from "./services/template.service";
export { createProgramService } from "./services/program.service";
export { createUserService } from "./services/user.service";
export { createCoachingService } from "./services/coaching.service";
export { createAnalyticsService } from "./services/analytics.service";

// DTOs (all schemas and types)
// Note: workout.dto and exercise.dto both export `updateExerciseDto` / `UpdateExerciseDto`.
// We re-export the workout version with a "Workout" prefix to avoid naming collisions.
export {
  createWorkoutDto,
  type CreateWorkoutDto,
  updateWorkoutDto,
  type UpdateWorkoutDto,
  listWorkoutsQuery,
  type ListWorkoutsQuery,
  addExerciseDto,
  type AddExerciseDto,
  updateExerciseDto as updateWorkoutExerciseDto,
  type UpdateExerciseDto as UpdateWorkoutExerciseDto,
  reorderExercisesDto,
  type ReorderExercisesDto,
  addSetDto,
  type AddSetDto,
  updateSetDto,
  type UpdateSetDto,
  batchUpdateSetsDto,
  type BatchUpdateSetsDto,
  previousSetsQuery,
  type PreviousSetsQuery,
} from "./dto/workout.dto";
export * from "./dto/exercise.dto";
export * from "./dto/template.dto";
export * from "./dto/program.dto";
export * from "./dto/user.dto";
export * from "./dto/coaching.dto";

// Constants
export * from "./constants";

// Errors
export * from "./errors";

// Database (local SQLite)
export * from "./db";

// Sync
export { SyncClient, recordSyncChange } from "./sync/sync-client";
export type { SyncClientOptions, SyncProgress } from "./sync/sync-client";
export { applyRemoteChangeset } from "./sync/conflict-resolution";
export type {
  SyncState,
  SyncAccount,
  SyncStorage,
  Changeset,
} from "./sync/types";
