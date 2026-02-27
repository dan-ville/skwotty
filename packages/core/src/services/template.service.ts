import { NotFoundError } from "../errors";
import { generateId } from "../db/seed-exercises";
import type { AsyncDatabase } from "../db/async-database";
import type { CreateTemplateDto, UpdateTemplateDto } from "../dto/template.dto";

// ── Row types ──

interface WorkoutRow {
  id: string;
  user_id: string;
  name: string;
  description: string;
  status: string;
  started_at: string | null;
  completed_at: string | null;
  duration_sec: number | null;
  notes: string;
  bodyweight: number | null;
  last_used_at: string | null;
  source_workout_id: string | null;
  program_workout_id: string | null;
}

interface WorkoutExerciseRow {
  id: string;
  workout_id: string;
  exercise_id: string;
  order: number;
  superset_group: number | null;
  notes: string;
  is_warmup: number;
  rest_seconds: number | null;
  weight_unit: string;
}

interface WorkoutSetRow {
  id: string;
  workout_exercise_id: string;
  set_number: number;
  set_type: string;
  weight: number | null;
  reps: number | null;
  rpe: number | null;
  rir: number | null;
  completed: number;
  completed_at: string | null;
  duration_sec: number | null;
  distance: number | null;
  is_bodyweight: number;
}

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

// ── Mappers ──

function mapWorkoutRow(row: WorkoutRow) {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    description: row.description,
    status: row.status,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    durationSec: row.duration_sec,
    notes: row.notes,
    bodyweight: row.bodyweight,
    lastUsedAt: row.last_used_at,
    sourceWorkoutId: row.source_workout_id,
    programWorkoutId: row.program_workout_id,
  };
}

function mapExerciseRow(row: ExerciseRow) {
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

function mapSetRow(row: WorkoutSetRow) {
  return {
    id: row.id,
    workoutExerciseId: row.workout_exercise_id,
    setNumber: row.set_number,
    setType: row.set_type,
    weight: row.weight,
    reps: row.reps,
    rpe: row.rpe,
    rir: row.rir,
    completed: !!row.completed,
    completedAt: row.completed_at,
    durationSec: row.duration_sec,
    distance: row.distance,
    isBodyweight: !!row.is_bodyweight,
  };
}

async function loadTemplateWithIncludes(db: AsyncDatabase, workoutId: string) {
  const workout = await db.queryFirst<WorkoutRow>(
    "SELECT * FROM workouts WHERE id = ?",
    [workoutId]
  );
  if (!workout) return null;

  const weRows = await db.query<WorkoutExerciseRow>(
    'SELECT * FROM workout_exercises WHERE workout_id = ? ORDER BY "order" ASC',
    [workoutId]
  );

  const exercises = [];
  for (const we of weRows) {
    const exercise = await db.queryFirst<ExerciseRow>(
      "SELECT * FROM exercises WHERE id = ?",
      [we.exercise_id]
    );
    const sets = await db.query<WorkoutSetRow>(
      "SELECT * FROM workout_sets WHERE workout_exercise_id = ? ORDER BY set_number ASC",
      [we.id]
    );
    exercises.push({
      id: we.id,
      workoutId: we.workout_id,
      exerciseId: we.exercise_id,
      order: we.order,
      supersetGroup: we.superset_group,
      notes: we.notes,
      isWarmup: !!we.is_warmup,
      restSeconds: we.rest_seconds,
      weightUnit: we.weight_unit,
      exercise: exercise ? mapExerciseRow(exercise) : null,
      sets: sets.map(mapSetRow),
    });
  }

  return { ...mapWorkoutRow(workout), exercises };
}

async function createExercisesAndSets(
  db: AsyncDatabase,
  workoutId: string,
  exercises: CreateTemplateDto["exercises"],
) {
  for (let index = 0; index < exercises.length; index++) {
    const ex = exercises[index];
    const weId = generateId();
    await db.execute(
      `INSERT INTO workout_exercises (id, workout_id, exercise_id, "order", superset_group, notes, rest_seconds)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        weId,
        workoutId,
        ex.exerciseId,
        ex.order ?? index,
        ex.supersetGroup ?? null,
        ex.notes ?? "",
        ex.restSeconds ?? null,
      ]
    );

    const setsData = ex.sets && ex.sets.length > 0
      ? ex.sets
      : Array.from({ length: 3 }, (_, i) => ({
          setNumber: i + 1,
          setType: "working" as const,
        }));

    for (const s of setsData) {
      await db.execute(
        "INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, weight, reps, rpe, completed) VALUES (?, ?, ?, ?, ?, ?, ?, 0)",
        [
          generateId(),
          weId,
          s.setNumber,
          s.setType ?? "working",
          "weight" in s ? ((s as any).weight ?? null) : null,
          "reps" in s ? ((s as any).reps ?? null) : null,
          "rpe" in s ? ((s as any).rpe ?? null) : null,
        ]
      );
    }
  }
}

export function createTemplateService(db: AsyncDatabase) {
  return {
    async list(userId: string) {
      const rows = await db.query<WorkoutRow>(
        "SELECT * FROM workouts WHERE user_id = ? AND status = 'template' ORDER BY name ASC",
        [userId]
      );

      const results = [];
      for (const row of rows) {
        const full = await loadTemplateWithIncludes(db, row.id);
        if (full) results.push(full);
      }
      return results;
    },

    async getById(userId: string, id: string) {
      const template = await db.queryFirst<WorkoutRow>(
        "SELECT * FROM workouts WHERE id = ? AND user_id = ? AND status = 'template'",
        [id, userId]
      );
      if (!template) throw new NotFoundError("Template");

      return loadTemplateWithIncludes(db, id);
    },

    async create(userId: string, input: CreateTemplateDto) {
      const workoutId = generateId();
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, description, status) VALUES (?, ?, ?, ?, 'template')",
        [workoutId, userId, input.name, input.description]
      );

      await createExercisesAndSets(db, workoutId, input.exercises);

      return loadTemplateWithIncludes(db, workoutId);
    },

    async update(userId: string, id: string, input: UpdateTemplateDto) {
      const existing = await db.queryFirst<WorkoutRow>(
        "SELECT * FROM workouts WHERE id = ? AND user_id = ? AND status = 'template'",
        [id, userId]
      );
      if (!existing) throw new NotFoundError("Template");

      const setClauses: string[] = [];
      const params: unknown[] = [];

      if (input.name !== undefined) { setClauses.push("name = ?"); params.push(input.name); }
      if (input.description !== undefined) { setClauses.push("description = ?"); params.push(input.description); }

      if (setClauses.length > 0) {
        params.push(id);
        await db.execute(
          `UPDATE workouts SET ${setClauses.join(", ")} WHERE id = ?`,
          params
        );
      }

      if (input.exercises !== undefined) {
        await db.execute("DELETE FROM workout_exercises WHERE workout_id = ?", [id]);
        await createExercisesAndSets(db, id, input.exercises);
      }

      return loadTemplateWithIncludes(db, id);
    },

    async delete(userId: string, id: string) {
      const existing = await db.queryFirst<WorkoutRow>(
        "SELECT * FROM workouts WHERE id = ? AND user_id = ? AND status = 'template'",
        [id, userId]
      );
      if (!existing) throw new NotFoundError("Template");

      await db.execute("DELETE FROM workouts WHERE id = ?", [id]);
    },
  };
}
