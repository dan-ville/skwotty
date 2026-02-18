import { BaseClient } from "./base";
import type { WorkoutData, WorkoutListItem, CreateWorkoutInput, UpdateWorkoutInput } from "../types";

export class TemplateClient extends BaseClient {
  list() {
    return this.get<WorkoutListItem[]>("/api/workouts?status=template");
  }

  getById(id: string) {
    return this.get<WorkoutData>(`/api/workouts/${id}`);
  }

  create(input: CreateWorkoutInput) {
    return this.post<WorkoutData>("/api/workouts", {
      ...input,
      status: "template",
    });
  }

  update(id: string, input: UpdateWorkoutInput) {
    return this.put<WorkoutData>(`/api/workouts/${id}`, input);
  }

  remove(id: string) {
    return this.delete(`/api/workouts/${id}`);
  }
}
