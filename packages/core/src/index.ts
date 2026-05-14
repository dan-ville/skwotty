// DTOs (Zod validation schemas)
// Note: workout.dto and exercise.dto both export `updateExerciseDto`.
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
} from "./dto/workout.dto"
export * from "./dto/exercise.dto"
export * from "./dto/template.dto"
export * from "./dto/blueprint.dto"
export * from "./dto/program.dto"
export * from "./dto/user.dto"
export * from "./dto/coaching.dto"

// Constants
export * from "./constants"

// Errors
export * from "./errors"

// Default exercises
export { defaultExercises, seedExerciseId } from "./db/seed-exercises"

// Compatibility stubs (removed modules — will be cleaned up in web app refactor)
export {
  type AsyncDatabase,
  type SqliteDatabase,
  initLocalDatabase,
  createWorkoutService,
  createExerciseService,
  createTemplateService,
  createUserService,
  createAnalyticsService,
  createCoachingService,
  createProgramService,
  SyncClient,
  type SyncClientOptions,
  type SyncProgress,
  type SyncState,
  type SyncAccount,
  type SyncStorage,
  type Changeset,
  recordSyncChange,
  applyRemoteChangeset,
  SCHEMA_V1,
  initAsyncLocalDatabase,
} from "./compat"
