import { NotFoundError, ForbiddenError } from "../errors";
import { generateId } from "../db/seed-exercises";
import type { AsyncDatabase } from "../db/async-database";
import type { CreateProgramDto, UpdateProgramDto, StartWorkoutDto } from "../dto/program.dto";

// ── Row types ──

interface ProgramRow {
  id: string;
  coach_id: string;
  client_id: string | null;
  name: string;
  description: string;
  start_date: string;
  weeks: number;
  status: string;
  created_at: string;
  updated_at: string;
}

interface ProgramWorkoutRow {
  id: string;
  program_id: string;
  name: string;
  day_of_week: number;
  week_number: number;
  order: number;
  source_workout_id: string | null;
}

interface UserInfoRow {
  id: string;
  name: string | null;
  email: string | null;
}

interface WorkoutRow {
  id: string;
  user_id: string;
  name: string;
  status: string;
  started_at: string | null;
  completed_at: string | null;
}

interface WorkoutExerciseRow {
  id: string;
  workout_id: string;
  exercise_id: string;
  order: number;
  superset_group: number | null;
  notes: string;
  rest_seconds: number | null;
}

interface WorkoutSetRow {
  id: string;
  workout_exercise_id: string;
  set_number: number;
  set_type: string;
  weight: number | null;
  reps: number | null;
  completed: number;
  is_bodyweight: number;
}

interface ExerciseInfoRow {
  name: string;
  equipment: string;
}

// ── Mappers ──

function mapProgram(row: ProgramRow) {
  return {
    id: row.id,
    coachId: row.coach_id,
    clientId: row.client_id,
    name: row.name,
    description: row.description,
    startDate: row.start_date,
    weeks: row.weeks,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapProgramWorkout(row: ProgramWorkoutRow) {
  return {
    id: row.id,
    programId: row.program_id,
    name: row.name,
    dayOfWeek: row.day_of_week,
    weekNumber: row.week_number,
    order: row.order,
    sourceWorkoutId: row.source_workout_id,
  };
}

function toIso(d: Date): string {
  return d.toISOString().replace("T", " ").replace("Z", "").slice(0, 19);
}

// ── Load helpers ──

async function loadProgramWithIncludes(db: AsyncDatabase, programId: string) {
  const program = await db.queryFirst<ProgramRow>(
    "SELECT * FROM programs WHERE id = ?",
    [programId]
  );
  if (!program) return null;

  const coach = await db.queryFirst<UserInfoRow>(
    "SELECT id, name, email FROM users WHERE id = ?",
    [program.coach_id]
  );

  const client = program.client_id
    ? await db.queryFirst<UserInfoRow>(
        "SELECT id, name, email FROM users WHERE id = ?",
        [program.client_id]
      )
    : null;

  const pwRows = await db.query<ProgramWorkoutRow>(
    'SELECT * FROM program_workouts WHERE program_id = ? ORDER BY week_number ASC, day_of_week ASC, "order" ASC',
    [programId]
  );

  const workouts = [];
  for (const pw of pwRows) {
    const linkedWorkouts = await db.query<WorkoutRow>(
      "SELECT id, status, started_at, completed_at FROM workouts WHERE program_workout_id = ? ORDER BY started_at DESC",
      [pw.id]
    );

    let sourceWorkout = null;
    if (pw.source_workout_id) {
      const sw = await db.queryFirst<{ id: string; name: string }>(
        "SELECT id, name FROM workouts WHERE id = ?",
        [pw.source_workout_id]
      );
      if (sw) {
        const swExercises = await db.query<{ exercise_id: string; order: number }>(
          'SELECT exercise_id, "order" FROM workout_exercises WHERE workout_id = ? ORDER BY "order" ASC',
          [sw.id]
        );
        const exercises = [];
        for (const swe of swExercises) {
          const exInfo = await db.queryFirst<ExerciseInfoRow>(
            "SELECT name, equipment FROM exercises WHERE id = ?",
            [swe.exercise_id]
          );
          exercises.push({
            exerciseId: swe.exercise_id,
            order: swe.order,
            exercise: exInfo ? { name: exInfo.name, equipment: exInfo.equipment } : null,
          });
        }
        sourceWorkout = { id: sw.id, name: sw.name, exercises };
      }
    }

    workouts.push({
      ...mapProgramWorkout(pw),
      linkedWorkouts: linkedWorkouts.map((lw) => ({
        id: lw.id,
        status: lw.status,
        startedAt: lw.started_at,
        completedAt: lw.completed_at,
      })),
      sourceWorkout,
    });
  }

  return {
    ...mapProgram(program),
    coach: coach ? { id: coach.id, name: coach.name, email: coach.email } : null,
    client: client ? { id: client.id, name: client.name, email: client.email } : null,
    workouts,
  };
}

export function createProgramService(db: AsyncDatabase) {
  return {
    async list(userId: string) {
      const rows = await db.query<ProgramRow>(
        "SELECT * FROM programs WHERE coach_id = ? OR client_id = ? ORDER BY created_at DESC",
        [userId, userId]
      );

      const results = [];
      for (const row of rows) {
        const full = await loadProgramWithIncludes(db, row.id);
        if (full) results.push(full);
      }
      return results;
    },

    async getById(userId: string, id: string) {
      const program = await db.queryFirst<ProgramRow>(
        "SELECT * FROM programs WHERE id = ? AND (coach_id = ? OR client_id = ?)",
        [id, userId, userId]
      );
      if (!program) throw new NotFoundError("Program");

      return loadProgramWithIncludes(db, id);
    },

    async create(coachId: string, input: CreateProgramDto) {
      if (input.clientId) {
        const relationship = await db.queryFirst<{ id: string }>(
          "SELECT id FROM coach_clients WHERE coach_id = ? AND client_id = ? AND status = 'accepted'",
          [coachId, input.clientId]
        );
        if (!relationship) throw new ForbiddenError("Not a valid coach-client relationship");
      }

      // Verify all referenced templates exist
      const sourceWorkoutIds = input.workouts
        .map((w) => w.sourceWorkoutId)
        .filter((id): id is string => !!id);

      if (sourceWorkoutIds.length > 0) {
        const uniqueIds = [...new Set(sourceWorkoutIds)];
        const placeholders = uniqueIds.map(() => "?").join(", ");
        const found = await db.query<{ id: string }>(
          `SELECT id FROM workouts WHERE id IN (${placeholders}) AND user_id = ? AND status = 'template'`,
          [...uniqueIds, coachId]
        );
        if (found.length !== uniqueIds.length) {
          throw new NotFoundError("One or more template workouts");
        }
      }

      const programId = generateId();
      await db.execute(
        "INSERT INTO programs (id, coach_id, client_id, name, description, start_date, weeks) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
          programId,
          coachId,
          input.clientId || null,
          input.name,
          input.description,
          input.startDate,
          input.weeks,
        ]
      );

      for (const w of input.workouts) {
        await db.execute(
          'INSERT INTO program_workouts (id, program_id, name, day_of_week, week_number, "order", source_workout_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [generateId(), programId, w.name, w.dayOfWeek, w.weekNumber, w.order, w.sourceWorkoutId ?? null]
        );
      }

      return loadProgramWithIncludes(db, programId);
    },

    async update(coachId: string, id: string, input: UpdateProgramDto) {
      const existing = await db.queryFirst<ProgramRow>(
        "SELECT * FROM programs WHERE id = ? AND coach_id = ?",
        [id, coachId]
      );
      if (!existing) throw new NotFoundError("Program");

      if (input.clientId && input.clientId !== existing.client_id) {
        const relationship = await db.queryFirst<{ id: string }>(
          "SELECT id FROM coach_clients WHERE coach_id = ? AND client_id = ? AND status = 'accepted'",
          [coachId, input.clientId]
        );
        if (!relationship) throw new ForbiddenError("Not a valid coach-client relationship");
      }

      const setClauses: string[] = [];
      const params: unknown[] = [];

      if (input.name !== undefined) { setClauses.push("name = ?"); params.push(input.name); }
      if (input.description !== undefined) { setClauses.push("description = ?"); params.push(input.description); }
      if (input.startDate !== undefined) { setClauses.push("start_date = ?"); params.push(input.startDate); }
      if (input.weeks !== undefined) { setClauses.push("weeks = ?"); params.push(input.weeks); }
      if (input.status !== undefined) { setClauses.push("status = ?"); params.push(input.status); }
      if (input.clientId !== undefined) { setClauses.push("client_id = ?"); params.push(input.clientId || null); }

      if (setClauses.length > 0) {
        setClauses.push("updated_at = datetime('now')");
        params.push(id);
        await db.execute(
          `UPDATE programs SET ${setClauses.join(", ")} WHERE id = ?`,
          params
        );
      }

      if (input.workouts) {
        // Verify source workouts
        const sourceWorkoutIds = input.workouts
          .map((w) => w.sourceWorkoutId)
          .filter((swId): swId is string => !!swId);

        if (sourceWorkoutIds.length > 0) {
          const uniqueIds = [...new Set(sourceWorkoutIds)];
          const placeholders = uniqueIds.map(() => "?").join(", ");
          const found = await db.query<{ id: string }>(
            `SELECT id FROM workouts WHERE id IN (${placeholders}) AND user_id = ? AND status = 'template'`,
            [...uniqueIds, coachId]
          );
          if (found.length !== uniqueIds.length) {
            throw new NotFoundError("One or more template workouts");
          }
        }

        await db.execute("DELETE FROM program_workouts WHERE program_id = ?", [id]);

        for (const w of input.workouts) {
          await db.execute(
            'INSERT INTO program_workouts (id, program_id, name, day_of_week, week_number, "order", source_workout_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [generateId(), id, w.name, w.dayOfWeek, w.weekNumber, w.order, w.sourceWorkoutId ?? null]
          );
        }
      }

      return loadProgramWithIncludes(db, id);
    },

    async delete(coachId: string, id: string) {
      const program = await db.queryFirst<ProgramRow>(
        "SELECT * FROM programs WHERE id = ? AND coach_id = ?",
        [id, coachId]
      );
      if (!program) throw new NotFoundError("Program");

      await db.execute("DELETE FROM programs WHERE id = ?", [id]);
    },

    async startWorkout(userId: string, programId: string, input: StartWorkoutDto) {
      const program = await db.queryFirst<ProgramRow>(
        "SELECT * FROM programs WHERE id = ? AND status = 'active' AND (client_id = ? OR coach_id = ?)",
        [programId, userId, userId]
      );
      if (!program) throw new NotFoundError("Program");

      const programWorkout = await db.queryFirst<ProgramWorkoutRow>(
        "SELECT * FROM program_workouts WHERE id = ? AND program_id = ?",
        [input.programWorkoutId, programId]
      );
      if (!programWorkout) throw new NotFoundError("Program workout");

      if (!programWorkout.source_workout_id) {
        throw new NotFoundError("Source workout for this program workout");
      }

      // Load source workout template with exercises and sets
      const sourceWeRows = await db.query<WorkoutExerciseRow>(
        'SELECT * FROM workout_exercises WHERE workout_id = ? ORDER BY "order" ASC',
        [programWorkout.source_workout_id]
      );

      const sourceWorkout = await db.queryFirst<WorkoutRow>(
        "SELECT * FROM workouts WHERE id = ?",
        [programWorkout.source_workout_id]
      );
      if (!sourceWorkout) throw new NotFoundError("Source workout template");

      const workoutId = generateId();
      await db.execute(
        "INSERT INTO workouts (id, user_id, name, status, started_at, source_workout_id, program_workout_id) VALUES (?, ?, ?, 'in_progress', ?, ?, ?)",
        [workoutId, userId, programWorkout.name, toIso(new Date()), programWorkout.source_workout_id, input.programWorkoutId]
      );

      for (const we of sourceWeRows) {
        const weId = generateId();
        await db.execute(
          `INSERT INTO workout_exercises (id, workout_id, exercise_id, "order", superset_group, notes, rest_seconds)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [weId, workoutId, we.exercise_id, we.order, we.superset_group, we.notes, we.rest_seconds]
        );

        const sourceSets = await db.query<WorkoutSetRow>(
          "SELECT * FROM workout_sets WHERE workout_exercise_id = ? ORDER BY set_number ASC",
          [we.id]
        );

        for (const ws of sourceSets) {
          await db.execute(
            "INSERT INTO workout_sets (id, workout_exercise_id, set_number, set_type, weight, completed, is_bodyweight) VALUES (?, ?, ?, ?, ?, 0, ?)",
            [generateId(), weId, ws.set_number, ws.set_type, ws.weight, ws.is_bodyweight ? 1 : 0]
          );
        }
      }

      // Return the workout with includes
      const result = await db.queryFirst<{
        id: string; user_id: string; name: string; description: string; status: string;
        started_at: string | null; completed_at: string | null; notes: string;
      }>(
        "SELECT * FROM workouts WHERE id = ?",
        [workoutId]
      );

      const exercises = [];
      const weRows = await db.query<WorkoutExerciseRow & { weight_unit: string; is_warmup: number }>(
        'SELECT * FROM workout_exercises WHERE workout_id = ? ORDER BY "order" ASC',
        [workoutId]
      );

      for (const we of weRows) {
        const exercise = await db.queryFirst<{
          id: string; name: string; category: string; primary_muscles: string;
          secondary_muscles: string; equipment: string; instructions: string;
          is_custom: number; is_bodyweight: number; created_at: string; user_id: string | null;
        }>("SELECT * FROM exercises WHERE id = ?", [we.exercise_id]);

        const sets = await db.query<WorkoutSetRow & { rpe: number | null; rir: number | null; completed_at: string | null; duration_sec: number | null; distance: number | null }>(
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
          restSeconds: we.rest_seconds,
          exercise: exercise ? {
            id: exercise.id,
            userId: exercise.user_id,
            name: exercise.name,
            category: exercise.category,
            primaryMuscles: exercise.primary_muscles,
            secondaryMuscles: exercise.secondary_muscles,
            equipment: exercise.equipment,
            instructions: exercise.instructions,
            isCustom: !!exercise.is_custom,
            isBodyweight: !!exercise.is_bodyweight,
            createdAt: exercise.created_at,
          } : null,
          sets: sets.map((s) => ({
            id: s.id,
            workoutExerciseId: s.workout_exercise_id,
            setNumber: s.set_number,
            setType: s.set_type,
            weight: s.weight,
            reps: s.reps,
            rpe: s.rpe,
            rir: s.rir,
            completed: !!s.completed,
            completedAt: s.completed_at,
            isBodyweight: !!s.is_bodyweight,
          })),
        });
      }

      return {
        id: result!.id,
        userId: result!.user_id,
        name: result!.name,
        status: result!.status,
        startedAt: result!.started_at,
        exercises,
      };
    },
  };
}
