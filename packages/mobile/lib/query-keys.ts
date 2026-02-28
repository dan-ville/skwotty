export const queryKeys = {
  workouts: {
    all: ["workouts"] as const,
    detail: (id: string) => ["workouts", id] as const,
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
  },
  templates: {
    all: ["templates"] as const,
    detail: (id: string) => ["templates", id] as const,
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
    settings: ["user-settings"] as const,
  },
};
