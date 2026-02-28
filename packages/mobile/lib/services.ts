import { getDatabase } from "./database";
import {
  createWorkoutService,
  createExerciseService,
  createTemplateService,
  createUserService,
  createAnalyticsService,
  createCoachingService,
  createProgramService,
} from "@skwotty/core";
import { maybeRecordSyncChange } from "./sync-recorder";

// No-op password hashing for mobile (auth is device-local, no passwords)
const noOpPasswordDeps = {
  compare: async (_plain: string, _hashed: string) => false,
  hash: async (plain: string, _rounds: number) => plain,
};

// No-op email sending for mobile (coaching invites not supported on-device)
const noOpCoachingDeps = {
  sendCoachingInviteEmail: async (
    _to: string,
    _coachName: string,
    _isNewUser: boolean,
    _token?: string,
  ) => {},
};

export function createServices() {
  const db = getDatabase();

  const workouts = createWorkoutService(db);
  const exercises = createExerciseService(db);
  const templates = createTemplateService(db);

  // ── Wrap workout mutations with sync change tracking ──

  const origWorkoutCreate = workouts.create.bind(workouts);
  workouts.create = async (...args) => {
    const result = await origWorkoutCreate(...args);
    if (result) {
      await maybeRecordSyncChange(db, "workouts", result.id, "INSERT", result as unknown as Record<string, unknown>);
    }
    return result;
  };

  const origWorkoutUpdate = workouts.update.bind(workouts);
  workouts.update = async (...args) => {
    const result = await origWorkoutUpdate(...args);
    if (result) {
      await maybeRecordSyncChange(db, "workouts", args[1], "UPDATE", result as unknown as Record<string, unknown>);
    }
    return result;
  };

  const origWorkoutDelete = workouts.delete.bind(workouts);
  workouts.delete = async (...args) => {
    await origWorkoutDelete(...args);
    await maybeRecordSyncChange(db, "workouts", args[1], "DELETE");
  };

  const origAddExercise = workouts.addExercise.bind(workouts);
  workouts.addExercise = async (...args) => {
    const result = await origAddExercise(...args);
    if (result) {
      await maybeRecordSyncChange(db, "workout_exercises", result.id, "INSERT", result as unknown as Record<string, unknown>);
    }
    return result;
  };

  const origDeleteExercise = workouts.deleteExercise.bind(workouts);
  workouts.deleteExercise = async (...args) => {
    await origDeleteExercise(...args);
    await maybeRecordSyncChange(db, "workout_exercises", args[2], "DELETE");
  };

  const origAddSet = workouts.addSet.bind(workouts);
  workouts.addSet = async (...args) => {
    const result = await origAddSet(...args);
    await maybeRecordSyncChange(db, "workout_sets", result.id, "INSERT", result as unknown as Record<string, unknown>);
    return result;
  };

  const origUpdateSet = workouts.updateSet.bind(workouts);
  workouts.updateSet = async (...args) => {
    const result = await origUpdateSet(...args);
    await maybeRecordSyncChange(db, "workout_sets", args[3], "UPDATE", result as unknown as Record<string, unknown>);
    return result;
  };

  const origDeleteSet = workouts.deleteSet.bind(workouts);
  workouts.deleteSet = async (...args) => {
    await origDeleteSet(...args);
    await maybeRecordSyncChange(db, "workout_sets", args[3], "DELETE");
  };

  // ── Wrap exercise mutations with sync change tracking ──

  const origExerciseCreate = exercises.create.bind(exercises);
  exercises.create = async (...args) => {
    const result = await origExerciseCreate(...args);
    await maybeRecordSyncChange(db, "exercises", result.id, "INSERT", result as unknown as Record<string, unknown>);
    return result;
  };

  const origExerciseUpdate = exercises.update.bind(exercises);
  exercises.update = async (...args) => {
    const result = await origExerciseUpdate(...args);
    await maybeRecordSyncChange(db, "exercises", args[1], "UPDATE", result as unknown as Record<string, unknown>);
    return result;
  };

  const origExerciseDelete = exercises.delete.bind(exercises);
  exercises.delete = async (...args) => {
    await origExerciseDelete(...args);
    await maybeRecordSyncChange(db, "exercises", args[1], "DELETE");
  };

  // ── Wrap template mutations with sync change tracking ──

  const origTemplateCreate = templates.create.bind(templates);
  templates.create = async (...args) => {
    const result = await origTemplateCreate(...args);
    if (result) {
      await maybeRecordSyncChange(db, "workouts", result.id, "INSERT", result as unknown as Record<string, unknown>);
    }
    return result;
  };

  const origTemplateUpdate = templates.update.bind(templates);
  templates.update = async (...args) => {
    const result = await origTemplateUpdate(...args);
    if (result) {
      await maybeRecordSyncChange(db, "workouts", args[1], "UPDATE", result as unknown as Record<string, unknown>);
    }
    return result;
  };

  const origTemplateDelete = templates.delete.bind(templates);
  templates.delete = async (...args) => {
    await origTemplateDelete(...args);
    await maybeRecordSyncChange(db, "workouts", args[1], "DELETE");
  };

  return {
    exercises,
    workouts,
    templates,
    user: createUserService(db, noOpPasswordDeps),
    analytics: createAnalyticsService(db),
    coaching: createCoachingService(db, noOpCoachingDeps),
    programs: createProgramService(db),
  };
}

let _services: ReturnType<typeof createServices> | null = null;

export function getServices() {
  if (!_services) _services = createServices();
  return _services;
}

export type Services = ReturnType<typeof createServices>;
