import { BaseClient } from "./base";
import type {
  ProgramDetail,
  CreateProgramInput,
  UpdateProgramInput,
} from "../types";

export class ProgramClient extends BaseClient {
  list() {
    return this.get<ProgramDetail[]>("/api/programs");
  }

  getById(id: string) {
    return this.get<ProgramDetail>(`/api/programs/${id}`);
  }

  create(input: CreateProgramInput) {
    return this.post<ProgramDetail>("/api/programs", input);
  }

  update(id: string, input: UpdateProgramInput) {
    return this.put<ProgramDetail>(`/api/programs/${id}`, input);
  }

  remove(id: string) {
    return this.delete(`/api/programs/${id}`);
  }

  startWorkout(programId: string, programWorkoutId: string) {
    return this.post<{ id: string }>(
      `/api/programs/${programId}/start-workout`,
      { programWorkoutId },
    );
  }
}
