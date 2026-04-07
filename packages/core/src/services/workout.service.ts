import { NotFoundError } from "../errors";
import { generateId } from "../db/seed-exercises";
import type { AsyncDatabase } from "../db/async-database";
import type {
  CreateWorkoutDto,
  UpdateWorkoutDto,
  ListWorkoutsQuery,
  AddExerciseDto,
  UpdateExerciseDto,
  ReorderExercisesDto,
  AddSetDto,
  UpdateSetDto,
  BatchUpdateSetsDto,
  PreviousSetsQuery,
} from "../dto/workout.dto";

// ── Row types (snake_case from SQLite) ──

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
  is_bodyweight: number;
  track_duration: number;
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

function mapWorkoutExerciseRow(row: WorkoutExerciseRow, exercise: ExerciseRow | null, sets: WorkoutSetRow[]) {
  return {
    id: row.id,
    workoutId: row.workout_id,
    exerciseId: row.exercise_id,
    order: row.order,
    supersetGroup: row.superset_group,
    notes: row.notes,
    isWarmup: !!row.is_warmup,
    restSeconds: row.rest_seconds,
    weightUnit: row.weight_unit,
    isBodyweight: !!row.is_bodyweight,
    trackDuration: !!row.track_duration,
    exercise: exercise ? mapExerciseRow(exercise) : null,
    sets: sets.map(mapSetRow),
  };
}

// ── Helpers ──

async function loadWorkoutWithIncludes(db: AsyncDatabase, workoutId: string) {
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
    exercises.push(mapWorkoutExerciseRow(we, exercise, sets));
  }

  return { ...mapWorkoutRow(workout), exercises };
}

async function loadWorkoutExerciseWithIncludes(db: AsyncDatabase, weId: string) {
  const we = await db.queryFirst<WorkoutExerciseRow>(
    "SELECT * FROM workout_exercises WHERE id = ?",
    [weId]
  );
  if (!we) return null;

  const exercise = await db.queryFirst<ExerciseRow>(
    "SELECT * FROM exercises WHERE id = ?",
    [we.exercise_id]
  );
  const sets = await db.query<WorkoutSetRow>(
    "SELECT * FROM workout_sets WHERE workout_exercise_id = ? ORDER BY set_number ASC",
    [we.id]
  );

  return mapWorkoutExerciseRow(we, exercise, sets);
}

function toIso(d: Date): string {
  return d.toISOString().replace("T", " ").replace("Z", "").slice(0, 19);
}

export function createWorkoutService(db: AsyncDatabase) {
  // ── Personal records detection ──

  async function checkPersonalRecords(workoutId: string, userId: string) {
    const weRows = await db.query<WorkoutExerciseRow>(
      "SELECT * FROM workout_exercises WHERE workout_id = ?",
      [workoutId]
    );

    for (const we of weRows) {
      const sets = await db.query<WorkoutSetRow>(
        "SELECT * FROM workout_sets WHERE workout_exercise_id = ?",
        [we.id]
      );

      for (const set of sets) {
        if (!set.completed || set.weight == null || set.reps == null) continue;

        // Max weight PR
        const existingWeightPR = await db.queryFirst<{ value: number }>(
          "SELECT value FROM personal_records WHERE user_id = ? AND exercise_id = ? AND record_type = 'max_weight' ORDER BY value DESC LIMIT 1",
          [userId, we.exercise_id]
        );

        if (!existingWeightPR || set.weight > existingWeightPR.value) {
          await db.execute(
            "INSERT INTO personal_records (id, user_id, exercise_id, record_type, value, achieved_at) VALUES (?, ?, ?, ?, ?, ?)",
            [generateId(), userId, we.exercise_id, "max_weight", set.weight, toIso(new Date())]
          );
        }

        // Estimated 1RM (Epley formula)
        const estimated1RM = set.reps === 1 ? set.weight : set.weight * (1 + set.reps / 30);

        const existing1RMPR = await db.queryFirst<{ value: number }>(
          "SELECT value FROM personal_records WHERE user_id = ? AND exercise_id = ? AND record_type = 'estimated_1rm' ORDER BY value DESC LIMIT 1",
          [userId, we.exercise_id]
        );

        if (!existing1RMPR || estimated1RM > existing1RMPR.value) {
          await db.execute(
            "INSERT INTO personal_records (id, user_id, exercise_id, record_type, value, achieved_at) VALUES (?, ?, ?, ?, ?, ?)",
            [generateId(), userId, we.exercise_id, "estimated_1rm", estimated1RM, toIso(new Date())]
          );
        }

        // Max volume PR
        const volume = set.weight * set.reps;
        const existingVolumePR = await db.queryFirst<{ value: number }>(
          "SELECT value FROM personal_records WHERE user_id = ? AND exercise_id = ? AND record_type = 'max_volume' ORDER BY value DESC LIMIT 1",
          [userId, we.exercise_id]
        );

        if (!existingVolumePR || volume > existingVolumePR.value) {
          await db.execute(
            "INSERT INTO personal_records (id, user_id, exercise_id, record_type, value, achieved_at) VALUES (?, ?, ?, ?, ?, ?)",
            [generateId(), userId, we.exercise_id, "max_volume", volume, toIso(new Date())]
          );
        }
      }
    }
  }

  // ── Verify ownership helper ──

  async function verifyWorkoutOwnership(userId: string, workoutId: string, exerciseId: string) {
    const workout = await db.queryFirst<WorkoutRow>(
      "SELECT * FROM workouts WHERE id = ? AND user_id = ?",
      [workoutId, userId]
    );
    if (!workout) throw new NotFoundError("Workout");

    const workoutExercise = await db.queryFirst<WorkoutExerciseRow>(
      "SELECT * FROM workout_exercises WHERE id = ? AND workout_id = ?",
      [exerciseId, workoutId]
    );
    if (!workoutExercise) throw new NotFoundError("Workout exercise");

    return workoutExercise;
  }

  // ── Helper: create exercises and sets for a workout ──

  async function createExercisesAndSets(
    workoutId: string,
    exercises: NonNullable<CreateWorkoutDto["exercises"]>,
    opts?: { markCompleted?: boolean },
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
        : [{ setNumber: 1, setType: "working" as const }];

      for (const s of setsData) {
        const completed = opts?.markCompleted
          ? ((s as any).weight != null && (s as any).reps != null)
          : false;
        await db.execute(
          "INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, weight, reps, rpe, completed, is_bodyweight) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
          [
            generateId(),
            weId,
            s.setNumber,
            s.setType ?? "working",
            (s as any).weight ?? null,
            (s as any).reps ?? null,
            (s as any).rpe ?? null,
            completed ? 1 : 0,
            (s as any).isBodyweight ? 1 : 0,
          ]
        );
      }
    }
  }

  return {
    // ── Workout CRUD ──

    /**
     * Fast workout list using JOINs instead of N+1 queries.
     * Returns the same shape as list() but in 3 queries instead of ~1100.
     */
    async listFast(userId: string, filters: ListWorkoutsQuery) {
      const conditions: string[] = ["w.user_id = ?"];
      const params: unknown[] = [userId];

      if (filters.status) {
        conditions.push("w.status = ?");
        params.push(filters.status);
      } else {
        conditions.push("w.status != 'template'");
      }

      if (filters.from) {
        conditions.push("w.started_at >= ?");
        params.push(filters.from);
      }
      if (filters.to) {
        conditions.push("w.started_at <= ?");
        params.push(filters.to);
      }

      const orderBy = filters.status === "template" ? "w.name ASC" : "w.started_at DESC";
      const where = conditions.join(" AND ");

      // Query 1: all matching workouts
      const workouts = await db.query<WorkoutRow>(
        `SELECT * FROM workouts w WHERE ${where} ORDER BY ${orderBy}`,
        params,
      );
      if (workouts.length === 0) return [];

      const workoutIds = workouts.map((w) => w.id);
      const placeholders = workoutIds.map(() => "?").join(",");

      // Query 2: all exercises for these workouts (with exercise name via JOIN)
      const exerciseRows = await db.query<WorkoutExerciseRow & { exercise_name: string | null; exercise_equipment: string | null; exercise_is_bodyweight: number | null }>(
        `SELECT we.*, e.name AS exercise_name, e.equipment AS exercise_equipment, e.is_bodyweight AS exercise_is_bodyweight
         FROM workout_exercises we
         LEFT JOIN exercises e ON e.id = we.exercise_id
         WHERE we.workout_id IN (${placeholders})
         ORDER BY we."order" ASC`,
        workoutIds,
      );

      const exerciseIds = exerciseRows.map((e) => e.id);

      // Query 3: all sets for these exercises
      let setRows: WorkoutSetRow[] = [];
      if (exerciseIds.length > 0) {
        const setPlaceholders = exerciseIds.map(() => "?").join(",");
        setRows = await db.query<WorkoutSetRow>(
          `SELECT * FROM workout_sets WHERE workout_exercise_id IN (${setPlaceholders}) ORDER BY set_number ASC`,
          exerciseIds,
        );
      }

      // Group in memory
      const setsByExercise = new Map<string, WorkoutSetRow[]>();
      for (const s of setRows) {
        const arr = setsByExercise.get(s.workout_exercise_id) || [];
        arr.push(s);
        setsByExercise.set(s.workout_exercise_id, arr);
      }

      const exercisesByWorkout = new Map<string, typeof exerciseRows>();
      for (const e of exerciseRows) {
        const arr = exercisesByWorkout.get(e.workout_id) || [];
        arr.push(e);
        exercisesByWorkout.set(e.workout_id, arr);
      }

      return workouts.map((w) => {
        const wExercises = exercisesByWorkout.get(w.id) || [];
        return {
          ...mapWorkoutRow(w),
          exercises: wExercises.map((we) => ({
            id: we.id,
            workoutId: we.workout_id,
            exerciseId: we.exercise_id,
            order: we.order,
            supersetGroup: we.superset_group,
            notes: we.notes,
            isWarmup: !!we.is_warmup,
            restSeconds: we.rest_seconds,
            weightUnit: we.weight_unit,
            isBodyweight: !!we.is_bodyweight,
            trackDuration: !!we.track_duration,
            exercise: {
              id: we.exercise_id,
              name: we.exercise_name,
              equipment: we.exercise_equipment,
              isBodyweight: !!we.exercise_is_bodyweight,
            },
            sets: (setsByExercise.get(we.id) || []).map(mapSetRow),
          })),
        };
      });
    },

    async list(userId: string, filters: ListWorkoutsQuery) {
      const conditions: string[] = ["user_id = ?"];
      const params: unknown[] = [userId];

      if (filters.status) {
        conditions.push("status = ?");
        params.push(filters.status);
      } else {
        conditions.push("status != 'template'");
      }

      if (filters.from) {
        conditions.push("started_at >= ?");
        params.push(filters.from);
      }
      if (filters.to) {
        conditions.push("started_at <= ?");
        params.push(filters.to);
      }

      const orderBy = filters.status === "template"
        ? "name ASC"
        : "started_at DESC";

      const rows = await db.query<WorkoutRow>(
        `SELECT * FROM workouts WHERE ${conditions.join(" AND ")} ORDER BY ${orderBy}`,
        params
      );

      const results = [];
      for (const row of rows) {
        const full = await loadWorkoutWithIncludes(db, row.id);
        if (full) results.push(full);
      }
      return results;
    },

    async getById(userId: string, id: string) {
      const workout = await db.queryFirst<WorkoutRow>(
        "SELECT * FROM workouts WHERE id = ? AND user_id = ?",
        [id, userId]
      );
      if (!workout) throw new NotFoundError("Workout");

      return loadWorkoutWithIncludes(db, id);
    },

    async create(userId: string, input: CreateWorkoutDto) {
      const isTemplate = input.status === "template";
      const isPlanned = input.status === "planned";
      const workoutStatus = isTemplate ? "template" : isPlanned ? "planned" : "in_progress";
      const workoutStartedAt = isTemplate || isPlanned ? null : toIso(new Date());

      // Path 1: From source workout
      if (input.sourceWorkoutId) {
        const source = await loadWorkoutWithIncludes(db, input.sourceWorkoutId);
        if (!source || source.userId !== userId) throw new NotFoundError("Source workout");

        const workoutId = generateId();
        await db.execute(
          `INSERT INTO workouts (id, user_id, name, description, status, started_at, source_workout_id, notes, bodyweight)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            workoutId,
            userId,
            input.name || source.name,
            input.description ?? source.description ?? "",
            workoutStatus,
            workoutStartedAt,
            input.sourceWorkoutId,
            input.notes || "",
            input.bodyweight ?? null,
          ]
        );

        // Copy exercises and sets from source
        for (const we of source.exercises) {
          const weId = generateId();
          await db.execute(
            `INSERT INTO workout_exercises (id, workout_id, exercise_id, "order", superset_group, notes, rest_seconds)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [weId, workoutId, we.exerciseId, we.order, we.supersetGroup, we.notes, we.restSeconds]
          );

          for (const s of we.sets) {
            await db.execute(
              "INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, weight, completed, is_bodyweight) VALUES (?, ?, ?, ?, ?, 0, ?)",
              [generateId(), weId, s.setNumber, s.setType, s.weight ?? null, s.isBodyweight ? 1 : 0]
            );
          }
        }

        // Update lastUsedAt on source
        await db.execute(
          "UPDATE workouts SET last_used_at = ? WHERE id = ?",
          [toIso(new Date()), input.sourceWorkoutId]
        );

        return loadWorkoutWithIncludes(db, workoutId);
      }

      // Path 2: With exercises array
      const workoutId = generateId();
      await db.execute(
        `INSERT INTO workouts (id, user_id, name, description, status, started_at, notes, bodyweight)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          workoutId,
          userId,
          input.name || (isTemplate ? "New Template" : "Workout"),
          input.description || "",
          workoutStatus,
          workoutStartedAt,
          input.notes || "",
          input.bodyweight ?? null,
        ]
      );

      if (input.exercises && input.exercises.length > 0) {
        await createExercisesAndSets(workoutId, input.exercises);
      }

      return loadWorkoutWithIncludes(db, workoutId);
    },

    async update(userId: string, id: string, input: UpdateWorkoutDto) {
      const existing = await db.queryFirst<WorkoutRow>(
        "SELECT * FROM workouts WHERE id = ? AND user_id = ?",
        [id, userId]
      );
      if (!existing) throw new NotFoundError("Workout");

      const sets: string[] = [];
      const params: unknown[] = [];

      if (input.name !== undefined) { sets.push("name = ?"); params.push(input.name); }
      if (input.description !== undefined) { sets.push("description = ?"); params.push(input.description); }
      if (input.notes !== undefined) { sets.push("notes = ?"); params.push(input.notes); }
      if (input.bodyweight !== undefined) { sets.push("bodyweight = ?"); params.push(input.bodyweight); }

      const isLogCompletion =
        input.exercises !== undefined &&
        input.status === "completed" &&
        existing.status === "planned";

      // Batch exercises update (template/planned mode)
      if (input.exercises !== undefined && (existing.status === "template" || existing.status === "planned")) {
        // Delete old exercises (cascade deletes sets too)
        await db.execute("DELETE FROM workout_exercises WHERE workout_id = ?", [id]);
        await createExercisesAndSets(id, input.exercises, {
          markCompleted: isLogCompletion,
        });
      }

      // Status transitions
      if (input.status === "in_progress" && existing.status === "planned") {
        sets.push("status = ?"); params.push("in_progress");
        sets.push("started_at = ?"); params.push(toIso(new Date()));
      } else if (input.status === "completed" && existing.status !== "completed") {
        sets.push("status = ?"); params.push("completed");

        const completedAt = input.completedAt ? new Date(input.completedAt) : new Date();
        sets.push("completed_at = ?"); params.push(toIso(completedAt));

        if (input.startedAt) {
          sets.push("started_at = ?"); params.push(toIso(new Date(input.startedAt)));
        }

        const effectiveStartedAt = input.startedAt
          ? new Date(input.startedAt)
          : existing.started_at ? new Date(existing.started_at) : null;
        if (effectiveStartedAt) {
          const durationSec = Math.max(0, Math.floor(
            (completedAt.getTime() - effectiveStartedAt.getTime()) / 1000
          ));
          sets.push("duration_sec = ?"); params.push(durationSec);
        }

        if (!isLogCompletion) {
          await checkPersonalRecords(id, userId);
        }
      } else if (input.status !== undefined) {
        sets.push("status = ?"); params.push(input.status);
      }

      if (sets.length > 0) {
        params.push(id);
        await db.execute(
          `UPDATE workouts SET ${sets.join(", ")} WHERE id = ?`,
          params
        );
      }

      if (isLogCompletion) {
        await checkPersonalRecords(id, userId);
      }

      return loadWorkoutWithIncludes(db, id);
    },

    async delete(userId: string, id: string) {
      const existing = await db.queryFirst<WorkoutRow>(
        "SELECT * FROM workouts WHERE id = ? AND user_id = ?",
        [id, userId]
      );
      if (!existing) throw new NotFoundError("Workout");

      await db.execute("DELETE FROM workouts WHERE id = ?", [id]);
    },

    // ── Exercise sub-resource operations ──

    async addExercise(userId: string, workoutId: string, input: AddExerciseDto) {
      const workout = await db.queryFirst<WorkoutRow>(
        "SELECT * FROM workouts WHERE id = ? AND user_id = ?",
        [workoutId, userId]
      );
      if (!workout) throw new NotFoundError("Workout");

      const exercise = await db.queryFirst<ExerciseRow>(
        "SELECT * FROM exercises WHERE id = ? AND (user_id IS NULL OR user_id = ?)",
        [input.exerciseId, userId]
      );
      if (!exercise) throw new NotFoundError("Exercise");

      const maxOrderRow = await db.queryFirst<{ max_order: number | null }>(
        'SELECT MAX("order") as max_order FROM workout_exercises WHERE workout_id = ?',
        [workoutId]
      );
      const maxOrder = maxOrderRow?.max_order ?? -1;

      const weId = generateId();
      const numSets = input.sets || 3;

      await db.execute(
        `INSERT INTO workout_exercises (id, workout_id, exercise_id, "order", superset_group, notes, is_warmup, is_bodyweight)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          weId,
          workoutId,
          input.exerciseId,
          maxOrder + 1,
          input.supersetGroup ?? null,
          input.notes || "",
          input.isWarmup ? 1 : 0,
          exercise.is_bodyweight ? 1 : 0,
        ]
      );

      for (let i = 0; i < numSets; i++) {
        await db.execute(
          "INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, completed, is_bodyweight) VALUES (?, ?, ?, 'working', 0, ?)",
          [generateId(), weId, i + 1, exercise.is_bodyweight ? 1 : 0]
        );
      }

      return loadWorkoutExerciseWithIncludes(db, weId);
    },

    async updateExercise(
      userId: string,
      workoutId: string,
      exerciseId: string,
      input: UpdateExerciseDto,
    ) {
      const workout = await db.queryFirst<WorkoutRow>(
        "SELECT * FROM workouts WHERE id = ? AND user_id = ?",
        [workoutId, userId]
      );
      if (!workout) throw new NotFoundError("Workout");

      const workoutExercise = await db.queryFirst<WorkoutExerciseRow>(
        "SELECT * FROM workout_exercises WHERE id = ? AND workout_id = ?",
        [exerciseId, workoutId]
      );
      if (!workoutExercise) throw new NotFoundError("Workout exercise");

      const setClauses: string[] = [];
      const params: unknown[] = [];
      if (input.order !== undefined) { setClauses.push('"order" = ?'); params.push(input.order); }
      if (input.supersetGroup !== undefined) { setClauses.push("superset_group = ?"); params.push(input.supersetGroup); }
      if (input.notes !== undefined) { setClauses.push("notes = ?"); params.push(input.notes); }
      if (input.restSeconds !== undefined) { setClauses.push("rest_seconds = ?"); params.push(input.restSeconds); }
      if (input.weightUnit !== undefined) { setClauses.push("weight_unit = ?"); params.push(input.weightUnit); }
      if (input.isBodyweight !== undefined) { setClauses.push("is_bodyweight = ?"); params.push(input.isBodyweight ? 1 : 0); }
      if (input.trackDuration !== undefined) { setClauses.push("track_duration = ?"); params.push(input.trackDuration ? 1 : 0); }

      if (setClauses.length > 0) {
        params.push(exerciseId);
        await db.execute(
          `UPDATE workout_exercises SET ${setClauses.join(", ")} WHERE id = ?`,
          params
        );
      }

      return loadWorkoutExerciseWithIncludes(db, exerciseId);
    },

    async deleteExercise(userId: string, workoutId: string, exerciseId: string) {
      const workout = await db.queryFirst<WorkoutRow>(
        "SELECT * FROM workouts WHERE id = ? AND user_id = ?",
        [workoutId, userId]
      );
      if (!workout) throw new NotFoundError("Workout");

      const workoutExercise = await db.queryFirst<WorkoutExerciseRow>(
        "SELECT * FROM workout_exercises WHERE id = ? AND workout_id = ?",
        [exerciseId, workoutId]
      );
      if (!workoutExercise) throw new NotFoundError("Workout exercise");

      await db.execute("DELETE FROM workout_exercises WHERE id = ?", [exerciseId]);
    },

    async reorderExercises(userId: string, workoutId: string, input: ReorderExercisesDto) {
      const workout = await db.queryFirst<WorkoutRow>(
        "SELECT * FROM workouts WHERE id = ? AND user_id = ?",
        [workoutId, userId]
      );
      if (!workout) throw new NotFoundError("Workout");

      for (let index = 0; index < input.exerciseIds.length; index++) {
        await db.execute(
          'UPDATE workout_exercises SET "order" = ? WHERE id = ?',
          [index, input.exerciseIds[index]]
        );
      }
    },

    // ── Set sub-resource operations ──

    async addSet(userId: string, workoutId: string, exerciseId: string, input: AddSetDto) {
      const workout = await db.queryFirst<WorkoutRow>(
        "SELECT * FROM workouts WHERE id = ? AND user_id = ?",
        [workoutId, userId]
      );
      if (!workout) throw new NotFoundError("Workout");

      const workoutExercise = await db.queryFirst<WorkoutExerciseRow>(
        "SELECT * FROM workout_exercises WHERE id = ? AND workout_id = ?",
        [exerciseId, workoutId]
      );
      if (!workoutExercise) throw new NotFoundError("Workout exercise");

      const maxSetRow = await db.queryFirst<{ max_set: number | null }>(
        "SELECT MAX(set_number) as max_set FROM workout_sets WHERE workout_exercise_id = ?",
        [exerciseId]
      );
      const maxSetNumber = maxSetRow?.max_set ?? 0;

      const setId = generateId();
      await db.execute(
        `INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, weight, reps, rpe, rir, completed, is_bodyweight, distance, duration_sec)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
        [
          setId,
          exerciseId,
          maxSetNumber + 1,
          input.setType || "working",
          input.weight ?? null,
          input.reps ?? null,
          input.rpe ?? null,
          input.rir ?? null,
          input.isBodyweight ? 1 : 0,
          input.distance ?? null,
          input.durationSec ?? null,
        ]
      );

      const row = await db.queryFirst<WorkoutSetRow>(
        "SELECT * FROM workout_sets WHERE id = ?",
        [setId]
      );
      return mapSetRow(row!);
    },

    async updateSet(
      userId: string,
      workoutId: string,
      exerciseId: string,
      setId: string,
      input: UpdateSetDto,
    ) {
      await verifyWorkoutOwnership(userId, workoutId, exerciseId);

      const existingSet = await db.queryFirst<WorkoutSetRow>(
        "SELECT * FROM workout_sets WHERE id = ? AND workout_exercise_id = ?",
        [setId, exerciseId]
      );
      if (!existingSet) throw new NotFoundError("Set");

      const setClauses: string[] = [];
      const params: unknown[] = [];

      if (input.setType !== undefined) { setClauses.push("set_type = ?"); params.push(input.setType); }
      if (input.weight !== undefined) { setClauses.push("weight = ?"); params.push(input.weight); }
      if (input.reps !== undefined) { setClauses.push("reps = ?"); params.push(input.reps); }
      if (input.rpe !== undefined) { setClauses.push("rpe = ?"); params.push(input.rpe); }
      if (input.rir !== undefined) { setClauses.push("rir = ?"); params.push(input.rir); }
      if (input.isBodyweight !== undefined) { setClauses.push("is_bodyweight = ?"); params.push(input.isBodyweight ? 1 : 0); }
      if (input.distance !== undefined) { setClauses.push("distance = ?"); params.push(input.distance); }
      if (input.durationSec !== undefined) { setClauses.push("duration_sec = ?"); params.push(input.durationSec); }
      if (input.completed !== undefined) {
        setClauses.push("completed = ?"); params.push(input.completed ? 1 : 0);
        setClauses.push("completed_at = ?"); params.push(input.completed ? toIso(new Date()) : null);
      }

      if (setClauses.length > 0) {
        params.push(setId);
        await db.execute(
          `UPDATE workout_sets SET ${setClauses.join(", ")} WHERE id = ?`,
          params
        );
      }

      const row = await db.queryFirst<WorkoutSetRow>(
        "SELECT * FROM workout_sets WHERE id = ?",
        [setId]
      );
      return mapSetRow(row!);
    },

    async batchUpdateSets(
      userId: string,
      workoutId: string,
      exerciseId: string,
      input: BatchUpdateSetsDto,
    ) {
      await verifyWorkoutOwnership(userId, workoutId, exerciseId);

      const results = [];
      for (const set of input.sets) {
        const setClauses: string[] = [];
        const params: unknown[] = [];

        if (set.setNumber !== undefined) { setClauses.push("set_number = ?"); params.push(set.setNumber); }
        if (set.setType !== undefined) { setClauses.push("set_type = ?"); params.push(set.setType); }
        if (set.weight !== undefined) { setClauses.push("weight = ?"); params.push(set.weight); }
        if (set.reps !== undefined) { setClauses.push("reps = ?"); params.push(set.reps); }
        if (set.rpe !== undefined) { setClauses.push("rpe = ?"); params.push(set.rpe); }
        if (set.rir !== undefined) { setClauses.push("rir = ?"); params.push(set.rir); }
        if (set.completed !== undefined) {
          setClauses.push("completed = ?"); params.push(set.completed ? 1 : 0);
          if (set.completed) { setClauses.push("completed_at = ?"); params.push(toIso(new Date())); }
        }
        if (set.isBodyweight !== undefined) { setClauses.push("is_bodyweight = ?"); params.push(set.isBodyweight ? 1 : 0); }
        if (set.distance !== undefined) { setClauses.push("distance = ?"); params.push(set.distance); }
        if (set.durationSec !== undefined) { setClauses.push("duration_sec = ?"); params.push(set.durationSec); }

        if (setClauses.length > 0) {
          params.push(set.id);
          await db.execute(
            `UPDATE workout_sets SET ${setClauses.join(", ")} WHERE id = ?`,
            params
          );
        }

        const row = await db.queryFirst<WorkoutSetRow>(
          "SELECT * FROM workout_sets WHERE id = ?",
          [set.id]
        );
        if (row) results.push(mapSetRow(row));
      }

      return results;
    },

    async deleteSet(userId: string, workoutId: string, exerciseId: string, setId: string) {
      await verifyWorkoutOwnership(userId, workoutId, exerciseId);

      const existingSet = await db.queryFirst<WorkoutSetRow>(
        "SELECT * FROM workout_sets WHERE id = ? AND workout_exercise_id = ?",
        [setId, exerciseId]
      );
      if (!existingSet) throw new NotFoundError("Set");

      await db.execute("DELETE FROM workout_sets WHERE id = ?", [setId]);
    },

    async reorderSets(userId: string, workoutId: string, exerciseId: string, setIds: string[]) {
      await verifyWorkoutOwnership(userId, workoutId, exerciseId);

      for (let i = 0; i < setIds.length; i++) {
        await db.execute(
          "UPDATE workout_sets SET set_number = ? WHERE id = ? AND workout_exercise_id = ?",
          [i + 1, setIds[i], exerciseId]
        );
      }
    },

    // ── Previous workout data ──

    async getPreviousSets(userId: string, query: PreviousSetsQuery) {
      // Find the most recent completed workout that had this exercise
      const row = await db.queryFirst<{ id: string }>(
        `SELECT we.id FROM workout_exercises we
         JOIN workouts w ON w.id = we.workout_id
         WHERE we.exercise_id = ? AND w.user_id = ? AND w.status = 'completed'
         ORDER BY w.completed_at DESC LIMIT 1`,
        [query.exerciseId, userId]
      );

      if (!row) return [];

      const sets = await db.query<WorkoutSetRow>(
        "SELECT * FROM workout_sets WHERE workout_exercise_id = ? ORDER BY set_number ASC",
        [row.id]
      );

      return sets.map((s) => ({
        setNumber: s.set_number,
        weight: s.weight,
        reps: s.reps,
        rpe: s.rpe,
      }));
    },
  };
}
