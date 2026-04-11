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
  durationSec: number | null;
  completed: boolean;
  isBodyweight: boolean;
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
  sourceWorkoutId: string | null;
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
  sourceWorkoutId: string | null;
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

// ── Template domain (aliases — templates are now workouts with status="template") ──

export type Template = WorkoutData;
export type TemplateSummary = WorkoutListItem;

// ── Program domain ──

export type ProgramWorkout = {
  id: string;
  name: string;
  dayOfWeek: number;
  weekNumber: number;
  order: number;
  sourceWorkoutId: string | null;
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

export type Program = {
  id: string;
  name: string;
  description: string;
  startDate: string;
  weeks: number;
  status: string;
  workouts: ProgramWorkout[];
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

export type CoachClient = {
  id: string;
  status: string;
  acceptedAt: string | null;
  client: { id: string; name: string | null; email: string };
};

export type SentInvite = {
  id: string;
  status: string;
  invitedAt: string;
  type?: "email_invite";
  client: { id: string; name: string | null; email: string };
};

export type ReceivedInvite = {
  id: string;
  status: string;
  invitedAt: string;
  coach: { id: string; name: string | null; email: string };
};

export type InvitesData = {
  sent: SentInvite[];
  received: ReceivedInvite[];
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
  Pick<SetData, "weight" | "reps" | "rpe" | "rir" | "durationSec" | "completed" | "setType">
>;

export type AddSetInput = {
  setNumber: number;
  setType: string;
  isBodyweight: boolean;
  weight?: number | null;
  reps?: number | null;
  rpe?: number | null;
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
  sourceWorkoutId?: string;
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
    sourceWorkoutId?: string;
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
    sourceWorkoutId?: string;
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
