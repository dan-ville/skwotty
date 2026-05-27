// ── API Response Types ──
// Wire-format types representing API response shapes.
// Distinct from Zod schemas in validators.ts which handle input validation.

// ── Workout domain ──

export type SetData = {
  id: string;
  setNumber: number;
  setType: string;
  weight: number | null;
  reps: number | null;
  rpe: number | null;
  rir: number | null;
  prescribedPct1rm: number | null;
  durationSec: number | null;
  completed: boolean;
  isBodyweight: boolean;
  skipped: boolean;
};

export type WorkoutExerciseData = {
  id: string;
  order: number;
  supersetGroup: number | null;
  notes: string;
  isWarmup: boolean;
  restSeconds: number | null;
  weightUnit: string;
  isBodyweight: boolean;
  trackDuration: boolean;
  exercise: {
    id: string;
    name: string;
    equipment: string;
    isBodyweight: boolean;
  };
  sets: SetData[];
};

export type WorkoutData = {
  id: string;
  name: string;
  description: string;
  status: string;
  startedAt: string | null;
  completedAt: string | null;
  durationSec: number | null;
  notes: string;
  bodyweight: number | null;
  lastUsedAt: string | null;
  sourceBlueprintId: string | null;
  programWorkoutId: string | null;
  exercises: WorkoutExerciseData[];
};

export type WorkoutListItem = {
  id: string;
  name: string;
  description: string;
  status: string;
  startedAt: string | null;
  completedAt: string | null;
  durationSec: number | null;
  lastUsedAt: string | null;
  programWorkoutId: string | null;
  sourceBlueprintId: string | null;
  exercises: {
    id: string;
    order: number;
    exercise: { name: string; equipment?: string };
    sets: { setType: string; completed: boolean; weight: number | null; reps: number | null }[];
  }[];
};

// ── Exercise domain ──

export type Exercise = {
  id: string;
  name: string;
  category: string;
  primaryMuscles: string;
  secondaryMuscles: string;
  equipment: string;
  instructions: string;
  isCustom: boolean;
  isBodyweight: boolean;
};

// ── Blueprint domain (definitions — reusable templates + program-source rows) ──

export type BlueprintSet = {
  id: string;
  setNumber: number;
  setType: string;
  weight: number | null;
  reps: number | null;
  rpe: number | null;
  rir: number | null;
  prescribedPct1rm: number | null;
  isBodyweight: boolean;
};

export type BlueprintExercise = {
  id: string;
  exerciseId: string;
  order: number;
  supersetGroup: number | null;
  notes: string;
  isWarmup: boolean;
  restSeconds: number | null;
  weightUnit: string;
  isBodyweight: boolean;
  trackDuration: boolean;
  sets: BlueprintSet[];
  exercise?: {
    id: string;
    name: string;
    equipment: string;
    primaryMuscles?: string[];
    isBodyweight: boolean | null;
  };
};

export type Blueprint = {
  id: string;
  userId: string;
  name: string;
  description: string;
  notes: string;
  workoutType: string;
  isProgramSource: boolean;
  createdAt: string;
  exercises: BlueprintExercise[];
};

export type BlueprintListItem = Omit<Blueprint, "exercises">;

export type CreateBlueprintInput = {
  name: string;
  description?: string;
  notes?: string;
  workoutType?: string;
  exercises: {
    exerciseId: string;
    order: number;
    supersetGroup?: number | null;
    notes?: string;
    isWarmup?: boolean;
    restSeconds?: number | null;
    weightUnit?: string;
    isBodyweight?: boolean;
    trackDuration?: boolean;
    sets: {
      setNumber: number;
      setType?: string;
      weight?: number | null;
      reps?: number | null;
      rpe?: number | null;
      rir?: number | null;
      prescribedPct1rm?: number | null;
      isBodyweight?: boolean;
    }[];
  }[];
};

export type UpdateBlueprintInput = Partial<CreateBlueprintInput>;

// ── Template aliases (kept for backward compat — templates are now blueprints) ──

export type Template = Blueprint;
export type TemplateSummary = BlueprintListItem;

// ── Program domain ──

export type ProgramWorkout = {
  id: string;
  name: string;
  dayOfWeek: number;
  weekNumber: number;
  order: number;
  sourceBlueprintId: string | null;
  template?: {
    id: string;
    name: string;
    exercises: { exercise: { name: string; equipment?: string } }[];
  } | null;
  sourceWorkout: {
    id: string;
    name: string;
    exercises: { exercise: { name: string; equipment?: string } }[];
  } | null;
  linkedWorkouts: {
    id: string;
    status: string;
    startedAt: string | null;
    completedAt?: string | null;
  }[];
};

export type ProgramBlock = {
  id: string;
  name: string;
  programWorkoutIds: string[];
};

export type Program = {
  id: string;
  name: string;
  description: string;
  startDate: string;
  weeks: number;
  status: string;
  workouts: ProgramWorkout[];
  blocks?: ProgramBlock[];
};

export type ProgramDetail = Program & {
  coachId: string;
  coach: { id: string; name: string | null; email: string };
  client: { id: string; name: string | null; email: string } | null;
};

export type ProgramListItem = {
  id: string;
  name: string;
  description: string;
  startDate: string;
  weeks: number;
  status: string;
  client: { id: string; name: string | null; email: string } | null;
  workouts: { id: string }[];
};

// ── Coaching domain ──

export type CoachClientRow = {
  id: string;
  coachId: string;
  clientId: string;
  // "pending" is reserved by the design spec for legacy/edge invite flows; current API routes only emit "active" | "paused" | "ended".
  status: "pending" | "active" | "paused" | "ended";
  acceptedAt: string | null;
  pausedAt: string | null;
  endedAt: string | null;
  notes: string;
  createdAt: string;
};

export type CoachKpis = {
  weeklyCompletion: { completed: number; planned: number; ratio: number };
  adherence: { current: number; prior: number; delta: number };
  prs: { count: number; exercises: string[] };
  avgRpe: { current: number | null; prior: number | null; delta: number };
};

export type ClientRosterRow = {
  coachClient: CoachClientRow;
  client: { id: string; name: string | null; email: string };
  lastLoggedAt: string | null;
  kpis: CoachKpis;
};

export type ClientDetail = {
  coachClient: CoachClientRow;
  client: { id: string; name: string | null; email: string };
  program: {
    id: string;
    coachId: string;
    clientId: string;
    name: string;
    description: string;
    status: string;
    startDate: string | null;
    weeks: number;
    blocks?: ProgramBlock[];
    createdAt: string;
  } | null;
  kpis: CoachKpis;
};

export type Invite = {
  id: string;
  coachId: string;
  email: string;
  token: string;
  message: string;
  expiresAt: string;
  claimedAt: string | null;
  claimedByUserId: string | null;
  createdAt: string;
  link: string;
};

export type InviteList = { sent: Invite[]; received: Invite[] };

export type PublicInviteLookup = {
  invite: { token: string; email: string; message: string; expiresAt: string };
  coach: { id: string; email: string; name: string | null };
};

export type ClaimInviteResult = {
  coachClient: CoachClientRow;
  program: ClientDetail["program"];
};

export type DeviationSummary = {
  swappedExercises: { order: number; from: string; to: string }[];
  addedExercises: { exerciseId: string; name: string; order: number }[];
  removedExercises: { exerciseId: string; name: string; order: number }[];
  skippedSets: { exerciseName: string; setNumber: number }[];
  addedSets: { exerciseName: string; setNumber: number }[];
  summary: string;
};

export type ClientHistoryItem = {
  workoutId: string;
  name: string;
  completedAt: string | null;
  programWorkoutId: string | null;
  programWorkoutName: string | null;
  weekNumber: number | null;
  deviation: DeviationSummary;
};

export type ClientHistoryResponse = { history: ClientHistoryItem[] };

export type ProgramWorkoutHistoryItem = {
  workoutId: string
  completedAt: string | null
  status: string
  deviation: DeviationSummary
}

export type ProgramWorkoutHistoryResponse = { history: ProgramWorkoutHistoryItem[] }

export type ProgramWorkoutSet = {
  setNumber: number;
  setType: string;
  weight: number | null;
  reps: number | null;
  rpe: number | null;
  prescribedPct1rm: number | null;
  isBodyweight: boolean;
};

export type ProgramWorkoutExercise = {
  id: string;
  order: number;
  exercise: { id: string; name: string; primaryMuscles: string | null } | null;
  sets: ProgramWorkoutSet[];
};

export type ProgramWorkoutListItem = {
  id: string;
  programId: string;
  sourceBlueprintId: string | null;
  name: string;
  weekNumber: number;
  dayOfWeek: number;
  order: number;
  notes: string;
  workoutType: string;
  exercises: ProgramWorkoutExercise[];
};

export type ProgramWorkoutsResponse = { workouts: ProgramWorkoutListItem[] };

export type MyCoachTodayItem = {
  id: string;
  programId: string;
  sourceBlueprintId: string | null;
  name: string;
  weekNumber: number;
  dayOfWeek: number;
  order: number;
  notes: string;
  workoutType: string;
  exerciseCount: number;
};

export type MyCoachRecentItem = {
  id: string;
  name: string;
  completedAt: string | null;
  programWorkoutId: string | null;
};

export type MyCoachResponse = {
  coach: { id: string; email: string; name: string | null };
  coachClient: CoachClientRow;
  program: ClientDetail["program"];
  today: MyCoachTodayItem | null;
  thisWeek: MyCoachTodayItem[];
  recentActivity: MyCoachRecentItem[];
};

// ── Analytics domain ──

export type AnalyticsData = {
  volumeOverTime: {
    date: string;
    workoutName: string;
    totalVolume: number;
    totalSets: number;
    totalReps: number;
    durationSec: number | null;
  }[];
  personalRecords: {
    exerciseId: string;
    exerciseName: string;
    records: {
      id: string;
      recordType: string;
      value: number;
      achievedAt: string;
    }[];
  }[];
  frequency: {
    workoutsPerWeek: number;
    totalWorkouts: number;
    weeklyBreakdown: { weekStart: string; count: number }[];
  };
  muscleDistribution: Record<string, number>;
};

// ── User domain ──

export type OneRepMaxEntry = {
  exerciseId: string;
  exerciseName?: string;
  weight: number;
  source: "manual" | "estimated_1rm" | "max_weight";
  updatedAt?: string;
};

export type UserSettings = {
  id: string;
  name: string | null;
  email: string;
  createdAt: string;
  unitSystem: string;
  defaultRestSec: number;
  showRpe: boolean;
  showRir: boolean;
  bodyweight: number | null;
  defaultRepsMin: number;
  defaultRepsMax: number;
  defaultSets: number;
  isCoach: boolean;
};

// ── Mutation input types ──

export type UpdateSetInput = Partial<
  Pick<SetData, "weight" | "reps" | "rpe" | "rir" | "prescribedPct1rm" | "durationSec" | "completed" | "setType" | "skipped">
>;

export type AddSetInput = {
  setNumber: number;
  setType: string;
  isBodyweight: boolean;
  weight?: number | null;
  reps?: number | null;
  rpe?: number | null;
  prescribedPct1rm?: number | null;
};

export type AddExerciseInput = {
  exerciseId: string;
  order: number;
  isWarmup?: boolean;
};

export type UpdateExerciseSettingsInput = {
  restSeconds?: number | null;
  weightUnit?: string;
  notes?: string;
  isBodyweight?: boolean;
  trackDuration?: boolean;
};

export type PreviousSetData = {
  setNumber: number;
  weight: number | null;
  reps: number | null;
  rpe: number | null;
};

export type CreateWorkoutInput = {
  name?: string;
  description?: string;
  sourceBlueprintId?: string;
  status?: string;
  exercises?: {
    exerciseId: string;
    order: number;
    restSeconds?: number;
    supersetGroup?: number | null;
    notes?: string;
    sets?: {
      setNumber: number;
      setType?: string;
      weight?: number | null;
      reps?: number | null;
      rpe?: number | null;
    }[];
  }[];
};

export type UpdateWorkoutInput = {
  name?: string;
  description?: string;
  status?: string;
  exercises?: {
    exerciseId: string;
    order: number;
    restSeconds?: number;
    supersetGroup?: number | null;
    notes?: string;
    sets?: {
      setNumber: number;
      setType?: string;
      weight?: number | null;
      reps?: number | null;
      rpe?: number | null;
    }[];
  }[];
};

export type CreateExerciseInput = {
  name: string;
  category: string;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  equipment: string;
  instructions: string;
  isBodyweight: boolean;
};

export type CreateProgramInput = {
  name: string;
  description?: string;
  startDate: string;
  weeks: number;
  clientId?: string | null;
  workouts: {
    name: string;
    dayOfWeek: number;
    weekNumber: number;
    order: number;
    sourceBlueprintId?: string;
  }[];
};

export type UpdateProgramInput = {
  name?: string;
  description?: string;
  startDate?: string;
  weeks?: number;
  clientId?: string | null;
  status?: string;
  workouts?: {
    name: string;
    dayOfWeek: number;
    weekNumber: number;
    order: number;
    sourceBlueprintId?: string;
  }[];
};

// API Keys
export type ApiKey = {
  id: string
  name: string
  keyPrefix: string
  createdAt: string
  lastUsedAt: string | null
}

export type ApiKeyWithSecret = ApiKey & {
  key: string
}
