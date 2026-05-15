// Query key factory — centralizes all TanStack Query keys.

export const queryKeys = {
  workouts: {
    all: ["workouts"] as const,
    detail: (id: string) => ["workout", id] as const,
    previousExercise: (exerciseId: string) =>
      ["workouts", "previous", exerciseId] as const,
  },
  exercises: {
    all: ["exercises"] as const,
    filtered: (filters: {
      search?: string;
      category?: string;
      muscle?: string;
    }) =>
      [
        "exercises",
        filters.search ?? "",
        filters.category ?? "",
        filters.muscle ?? "",
      ] as const,
    search: (query: string) => ["exercises", query] as const,
    programSearch: (query: string) =>
      ["exercises", "search", query] as const,
  },
  blueprints: {
    all: ["blueprints"] as const,
    detail: (id: string) => ["blueprint", id] as const,
  },
  templates: {
    // Kept for backward compat; same cache as blueprints since templates ARE blueprints.
    all: ["blueprints"] as const,
    detail: (id: string) => ["blueprint", id] as const,
  },
  programs: {
    all: ["programs"] as const,
    detail: (id: string) => ["programs", id] as const,
  },
  coaching: {
    clients: ["coaching", "clients"] as const,
    clientDetail: (id: string) => ["coaching", "clients", id] as const,
    clientHistory: (id: string) => ["coaching", "clients", id, "history"] as const,
    programWorkouts: (programId: string) => ["coaching", "programs", programId, "workouts"] as const,
    programWorkoutHistory: (programWorkoutId: string) =>
      ["coaching", "program-workouts", programWorkoutId, "history"] as const,
    invites: ["coaching", "invites"] as const,
    publicInvite: (token: string) => ["coaching", "public-invite", token] as const,
    myCoach: ["coaching", "my-coach"] as const,
    roles: ["coaching", "roles"] as const,
  },
  analytics: {
    all: ["analytics"] as const,
  },
  user: {
    roles: ["user", "roles"] as const,
    settings: ["user-settings"] as const,
    oneRepMaxes: (exerciseIds?: readonly string[]) =>
      exerciseIds && exerciseIds.length > 0
        ? (["user", "one-rep-maxes", [...exerciseIds].sort().join(",")] as const)
        : (["user", "one-rep-maxes"] as const),
  },
  apiKeys: {
    all: ["api-keys"] as const,
  },
} as const;
