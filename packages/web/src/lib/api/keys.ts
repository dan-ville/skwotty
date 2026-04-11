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
  templates: {
    all: ["workouts", "template"] as const,
    detail: (id: string) => ["workout", id] as const, // shares cache with workouts.detail
  },
  programs: {
    all: ["programs"] as const,
    detail: (id: string) => ["programs", id] as const,
  },
  coaching: {
    clients: ["coaching", "clients"] as const,
    invites: ["coaching", "invites"] as const,
  },
  analytics: {
    all: ["analytics"] as const,
  },
  user: {
    roles: ["user", "roles"] as const,
    settings: ["user-settings"] as const,
  },
  apiKeys: {
    all: ["api-keys"] as const,
  },
} as const;
