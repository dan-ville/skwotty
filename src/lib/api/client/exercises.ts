import { BaseClient } from "./base";
import type { Exercise, CreateExerciseInput } from "../types";

export class ExerciseClient extends BaseClient {
  list(filters?: { search?: string; category?: string; muscle?: string }) {
    const params = new URLSearchParams();
    if (filters?.search) params.set("search", filters.search);
    if (filters?.category) params.set("category", filters.category);
    if (filters?.muscle) params.set("muscle", filters.muscle);
    const qs = params.toString();
    return this.get<Exercise[]>(`/api/exercises${qs ? `?${qs}` : ""}`);
  }

  create(input: CreateExerciseInput) {
    return this.post<Exercise>("/api/exercises", input);
  }

  remove(id: string) {
    return this.delete(`/api/exercises/${id}`);
  }
}
