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
  UpdateExerciseSettingsInput,
  PreviousSetData,
} from "../types";

export class WorkoutClient extends BaseClient {
  list(status?: string) {
    const params = status ? `?status=${status}` : "";
    return this.get<WorkoutListItem[]>(`/api/workouts${params}`);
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

  updateExerciseSettings(
    workoutId: string,
    exerciseEntryId: string,
    input: UpdateExerciseSettingsInput,
  ) {
    return this.put<WorkoutExerciseData>(
      `/api/workouts/${workoutId}/exercises/${exerciseEntryId}`,
      input,
    );
  }

  reorderExercises(workoutId: string, exerciseIds: string[]) {
    return this.put(`/api/workouts/${workoutId}/exercises/reorder`, {
      exerciseIds,
    });
  }

  getPrevious(exerciseId: string) {
    return this.get<PreviousSetData[]>(
      `/api/workouts/previous?exerciseId=${exerciseId}`,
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
