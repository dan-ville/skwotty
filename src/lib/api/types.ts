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
  status: string;
  startedAt: string | null;
  exercises: WorkoutExerciseData[];
};

export type WorkoutListItem = {
  id: string;
  name: string;
  status: string;
  startedAt: string | null;
  completedAt: string | null;
  durationSec: number | null;
  programWorkoutId: string | null;
  exercises: {
    id: string;
    exercise: { name: string };
    sets: { completed: boolean; weight: number | null; reps: number | null }[];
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

// ── Template domain ──

export type TemplateSet = {
  id: string;
  setNumber: number;
  setType: string;
  targetWeight: number | null;
  targetReps: number | null;
  targetRpe: number | null;
};

export type TemplateExercise = {
  id: string;
  order: number;
  targetSets: number;
  targetRepsMin: number;
  targetRepsMax: number;
  supersetGroup: number | null;
  exercise: { name: string; equipment: string };
  sets?: TemplateSet[];
};

export type Template = {
  id: string;
  name: string;
  description: string;
  lastUsedAt: string | null;
  exercises: TemplateExercise[];
};

export type TemplateSummary = {
  id: string;
  name: string;
  description: string;
  exercises: { exercise: { name: string } }[];
};

// ── Program domain ──

export type ProgramWorkout = {
  id: string;
  name: string;
  dayOfWeek: number;
  weekNumber: number;
  order: number;
  template: {
    id: string;
    name: string;
    exercises: { exercise: { name: string; equipment?: string } }[];
  };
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
  Pick<SetData, "weight" | "reps" | "rpe" | "rir" | "completed" | "setType">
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
};

export type PreviousSetData = {
  setNumber: number;
  weight: number | null;
  reps: number | null;
  rpe: number | null;
};

export type CreateWorkoutInput = {
  name?: string;
  templateId?: string;
  status?: string;
};

export type UpdateWorkoutInput = {
  name?: string;
  status?: string;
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

export type CreateTemplateInput = {
  name: string;
  description?: string;
  exercises: {
    exerciseId: string;
    order: number;
    targetSets: number;
  }[];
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
    templateId: string;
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
    templateId: string;
  }[];
};
