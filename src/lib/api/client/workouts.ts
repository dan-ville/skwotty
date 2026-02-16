import { BaseClient } from "./base";
import type {
  WorkoutData,
  WorkoutListItem,
  WorkoutExerciseData,
  SetData,
  CreateWorkoutInput,
  UpdateWorkoutInput,
  AddExerciseInput,
  AddSetInput,
  UpdateSetInput,
} from "../types";

export class WorkoutClient extends BaseClient {
  list() {
    return this.get<WorkoutListItem[]>("/api/workouts");
  }

  getById(id: string) {
    return this.get<WorkoutData>(`/api/workouts/${id}`);
  }

  create(input: CreateWorkoutInput) {
    return this.post<WorkoutData>("/api/workouts", input);
  }

  update(id: string, input: UpdateWorkoutInput) {
    return this.put<WorkoutData>(`/api/workouts/${id}`, input);
  }

  remove(id: string) {
    return this.delete(`/api/workouts/${id}`);
  }

  addExercise(workoutId: string, input: AddExerciseInput) {
    return this.post<WorkoutExerciseData>(
      `/api/workouts/${workoutId}/exercises`,
      input,
    );
  }

  removeExercise(workoutId: string, exerciseEntryId: string) {
    return this.delete(
      `/api/workouts/${workoutId}/exercises/${exerciseEntryId}`,
    );
  }

  addSet(workoutId: string, exerciseEntryId: string, input: AddSetInput) {
    return this.post<SetData>(
      `/api/workouts/${workoutId}/exercises/${exerciseEntryId}/sets`,
      input,
    );
  }

  updateSet(
    workoutId: string,
    exerciseEntryId: string,
    setId: string,
    input: UpdateSetInput,
  ) {
    return this.put<SetData>(
      `/api/workouts/${workoutId}/exercises/${exerciseEntryId}/sets/${setId}`,
      input,
    );
  }

  deleteSet(
    workoutId: string,
    exerciseEntryId: string,
    setId: string,
  ) {
    return this.delete(
      `/api/workouts/${workoutId}/exercises/${exerciseEntryId}/sets/${setId}`,
    );
  }
}
