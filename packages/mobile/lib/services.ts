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

  return {
    exercises: createExerciseService(db),
    workouts: createWorkoutService(db),
    templates: createTemplateService(db),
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
