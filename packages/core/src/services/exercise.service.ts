import { NotFoundError } from "../errors";
import { generateId } from "../db/seed-exercises";
import type { AsyncDatabase } from "../db/async-database";
import type {
  ListExercisesQuery,
  CreateExerciseDto,
  UpdateExerciseDto,
} from "../dto/exercise.dto";

interface ExerciseRow {
  id: string;
  user_id: string | null;
  name: string;
  category: string;
  primary_muscles: string;
  secondary_muscles: string;
  equipment: string;
  instructions: string;
  is_custom: number;
  is_bodyweight: number;
  created_at: string;
}

function mapRow(row: ExerciseRow) {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    category: row.category,
    primaryMuscles: row.primary_muscles,
    secondaryMuscles: row.secondary_muscles,
    equipment: row.equipment,
    instructions: row.instructions,
    isCustom: !!row.is_custom,
    isBodyweight: !!row.is_bodyweight,
    createdAt: row.created_at,
  };
}

export function createExerciseService(db: AsyncDatabase) {
  return {
    async list(userId: string, filters: ListExercisesQuery) {
      const conditions: string[] = ["(user_id IS NULL OR user_id = ?)"];
      const params: unknown[] = [userId];

      if (filters.category) {
        conditions.push("category = ?");
        params.push(filters.category);
      }

      if (filters.equipment) {
        conditions.push("equipment = ?");
        params.push(filters.equipment);
      }

      if (filters.search) {
        conditions.push("name LIKE ?");
        params.push(`%${filters.search}%`);
      }

      if (filters.muscle) {
        // Override the first condition to include muscle filtering
        conditions[0] = `(
          (user_id IS NULL AND (primary_muscles LIKE ? OR secondary_muscles LIKE ?))
          OR (user_id = ? AND (primary_muscles LIKE ? OR secondary_muscles LIKE ?))
        )`;
        const pattern = `%${filters.muscle}%`;
        params[0] = pattern; // replace userId
        params.splice(1, 0, pattern, userId, pattern, pattern);
      }

      const sql = `SELECT * FROM exercises WHERE ${conditions.join(" AND ")} ORDER BY name ASC`;
      const rows = await db.query<ExerciseRow>(sql, params);
      return rows.map(mapRow);
    },

    async getById(userId: string, id: string) {
      const row = await db.queryFirst<ExerciseRow>(
        "SELECT * FROM exercises WHERE id = ? AND (user_id IS NULL OR user_id = ?)",
        [id, userId]
      );

      if (!row) throw new NotFoundError("Exercise");
      return mapRow(row);
    },

    async create(userId: string, input: CreateExerciseDto) {
      const id = generateId();
      await db.execute(
        `INSERT INTO exercises (id, user_id, name, category, primary_muscles, secondary_muscles, equipment, instructions, is_custom, is_bodyweight)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [
          id,
          userId,
          input.name,
          input.category,
          JSON.stringify(input.primaryMuscles),
          JSON.stringify(input.secondaryMuscles),
          input.equipment,
          input.instructions,
          input.isBodyweight ? 1 : 0,
        ]
      );

      const row = await db.queryFirst<ExerciseRow>(
        "SELECT * FROM exercises WHERE id = ?",
        [id]
      );
      return mapRow(row!);
    },

    async update(userId: string, id: string, input: UpdateExerciseDto) {
      const existing = await db.queryFirst<ExerciseRow>(
        "SELECT * FROM exercises WHERE id = ? AND user_id = ?",
        [id, userId]
      );

      if (!existing) throw new NotFoundError("Exercise");

      const sets: string[] = [];
      const params: unknown[] = [];

      if (input.name !== undefined) { sets.push("name = ?"); params.push(input.name); }
      if (input.category !== undefined) { sets.push("category = ?"); params.push(input.category); }
      if (input.primaryMuscles !== undefined) { sets.push("primary_muscles = ?"); params.push(JSON.stringify(input.primaryMuscles)); }
      if (input.secondaryMuscles !== undefined) { sets.push("secondary_muscles = ?"); params.push(JSON.stringify(input.secondaryMuscles)); }
      if (input.equipment !== undefined) { sets.push("equipment = ?"); params.push(input.equipment); }
      if (input.instructions !== undefined) { sets.push("instructions = ?"); params.push(input.instructions); }
      if (input.isBodyweight !== undefined) { sets.push("is_bodyweight = ?"); params.push(input.isBodyweight ? 1 : 0); }

      if (sets.length > 0) {
        params.push(id);
        await db.execute(
          `UPDATE exercises SET ${sets.join(", ")} WHERE id = ?`,
          params
        );
      }

      const row = await db.queryFirst<ExerciseRow>(
        "SELECT * FROM exercises WHERE id = ?",
        [id]
      );
      return mapRow(row!);
    },

    async delete(userId: string, id: string) {
      const existing = await db.queryFirst<ExerciseRow>(
        "SELECT * FROM exercises WHERE id = ? AND user_id = ?",
        [id, userId]
      );

      if (!existing) throw new NotFoundError("Exercise");

      await db.execute("DELETE FROM exercises WHERE id = ?", [id]);
    },
  };
}
