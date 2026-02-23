import { WorkoutClient } from "./workouts";
import { ExerciseClient } from "./exercises";
import { TemplateClient } from "./templates";
import { ProgramClient } from "./programs";
import { CoachingClient } from "./coaching";
import { AnalyticsClient } from "./analytics";
import { UserClient } from "./user";

export { ApiError } from "./base";

export const api = {
  workouts: new WorkoutClient(),
  exercises: new ExerciseClient(),
  templates: new TemplateClient(),
  programs: new ProgramClient(),
  coaching: new CoachingClient(),
  analytics: new AnalyticsClient(),
  user: new UserClient(),
} as const;
