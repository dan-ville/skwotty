import type { AsyncDatabase } from "../db/async-database";

interface WorkoutRow {
  id: string;
  name: string;
  started_at: string | null;
  duration_sec: number | null;
}

interface WorkoutExerciseRow {
  id: string;
  exercise_id: string;
}

interface WorkoutSetRow {
  completed: number;
  weight: number | null;
  reps: number | null;
}

interface PersonalRecordRow {
  id: string;
  user_id: string;
  exercise_id: string;
  record_type: string;
  value: number;
  achieved_at: string;
}

interface ExerciseRow {
  id: string;
  name: string;
  primary_muscles: string;
  secondary_muscles: string;
}

export function createAnalyticsService(db: AsyncDatabase) {
  return {
    async getAnalytics(userId: string) {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const thirtyDaysAgoIso = thirtyDaysAgo.toISOString().replace("T", " ").replace("Z", "").slice(0, 19);

      const recentWorkouts = await db.query<WorkoutRow>(
        "SELECT id, name, started_at, duration_sec FROM workouts WHERE user_id = ? AND status = 'completed' AND started_at >= ? ORDER BY started_at ASC",
        [userId, thirtyDaysAgoIso]
      );

      // Volume per workout
      const volumeOverTime = [];
      for (const workout of recentWorkouts) {
        const weRows = await db.query<WorkoutExerciseRow>(
          "SELECT id, exercise_id FROM workout_exercises WHERE workout_id = ?",
          [workout.id]
        );

        let totalVolume = 0;
        const exerciseIds = new Set<string>();
        for (const we of weRows) {
          exerciseIds.add(we.exercise_id);
          const sets = await db.query<WorkoutSetRow>(
            "SELECT completed, weight, reps FROM workout_sets WHERE workout_exercise_id = ?",
            [we.id]
          );
          for (const set of sets) {
            if (set.completed && set.weight != null && set.reps != null) {
              totalVolume += set.weight * set.reps;
            }
          }
        }

        volumeOverTime.push({
          date: workout.started_at,
          workoutId: workout.id,
          workoutName: workout.name,
          totalVolume,
          durationSec: workout.duration_sec,
        });
      }

      // Personal records grouped by exercise
      const personalRecords = await db.query<PersonalRecordRow>(
        "SELECT * FROM personal_records WHERE user_id = ? ORDER BY achieved_at DESC",
        [userId]
      );

      const prsByExercise: Record<
        string,
        {
          exerciseId: string;
          exerciseName: string;
          records: {
            id: string;
            recordType: string;
            value: number;
            achievedAt: string;
          }[];
        }
      > = {};

      for (const pr of personalRecords) {
        if (!prsByExercise[pr.exercise_id]) {
          const exercise = await db.queryFirst<ExerciseRow>(
            "SELECT name FROM exercises WHERE id = ?",
            [pr.exercise_id]
          );
          prsByExercise[pr.exercise_id] = {
            exerciseId: pr.exercise_id,
            exerciseName: exercise?.name ?? "Unknown",
            records: [],
          };
        }
        prsByExercise[pr.exercise_id].records.push({
          id: pr.id,
          recordType: pr.record_type,
          value: pr.value,
          achievedAt: pr.achieved_at,
        });
      }

      // Workout frequency
      const totalCompletedWorkouts = recentWorkouts.length;
      const weeksInPeriod = 30 / 7;
      const workoutsPerWeek =
        Math.round((totalCompletedWorkouts / weeksInPeriod) * 10) / 10;

      // Weekly breakdown
      const weeklyBreakdown: { weekStart: string; count: number }[] = [];
      const now = new Date();
      for (let i = 0; i < 4; i++) {
        const weekEnd = new Date(now);
        weekEnd.setDate(weekEnd.getDate() - i * 7);
        const weekStart = new Date(weekEnd);
        weekStart.setDate(weekStart.getDate() - 7);

        const count = recentWorkouts.filter((w) => {
          if (!w.started_at) return false;
          const started = new Date(w.started_at);
          return started >= weekStart && started < weekEnd;
        }).length;

        weeklyBreakdown.push({
          weekStart: weekStart.toISOString().split("T")[0],
          count,
        });
      }

      // Muscle group distribution
      const muscleDistribution: Record<string, number> = {};

      for (const workout of recentWorkouts) {
        const weRows = await db.query<WorkoutExerciseRow & { exercise_id: string }>(
          "SELECT id, exercise_id FROM workout_exercises WHERE workout_id = ?",
          [workout.id]
        );

        for (const we of weRows) {
          const setsForCount = await db.query<{ completed: number }>(
            "SELECT completed FROM workout_sets WHERE workout_exercise_id = ?",
            [we.id]
          );
          const completedSets = setsForCount.filter((s) => s.completed).length;
          if (completedSets === 0) continue;

          const exercise = await db.queryFirst<ExerciseRow>(
            "SELECT * FROM exercises WHERE id = ?",
            [we.exercise_id]
          );
          if (!exercise) continue;

          try {
            const primaryMuscles: string[] = JSON.parse(exercise.primary_muscles || "[]");
            const secondaryMuscles: string[] = JSON.parse(exercise.secondary_muscles || "[]");

            for (const muscle of primaryMuscles) {
              muscleDistribution[muscle] = (muscleDistribution[muscle] || 0) + completedSets;
            }
            for (const muscle of secondaryMuscles) {
              muscleDistribution[muscle] = (muscleDistribution[muscle] || 0) + Math.round(completedSets * 0.5);
            }
          } catch {
            // Skip if muscle data isn't valid JSON
          }
        }
      }

      return {
        volumeOverTime,
        personalRecords: Object.values(prsByExercise),
        frequency: {
          workoutsPerWeek,
          totalWorkouts: totalCompletedWorkouts,
          weeklyBreakdown,
        },
        muscleDistribution,
      };
    },

    async getPersonalRecords(userId: string) {
      const personalRecords = await db.query<PersonalRecordRow>(
        "SELECT * FROM personal_records WHERE user_id = ? ORDER BY achieved_at DESC",
        [userId]
      );

      const grouped: Record<
        string,
        {
          exerciseId: string;
          exerciseName: string;
          records: {
            id: string;
            recordType: string;
            value: number;
            achievedAt: string;
          }[];
        }
      > = {};

      for (const pr of personalRecords) {
        if (!grouped[pr.exercise_id]) {
          const exercise = await db.queryFirst<ExerciseRow>(
            "SELECT name FROM exercises WHERE id = ?",
            [pr.exercise_id]
          );
          grouped[pr.exercise_id] = {
            exerciseId: pr.exercise_id,
            exerciseName: exercise?.name ?? "Unknown",
            records: [],
          };
        }
        grouped[pr.exercise_id].records.push({
          id: pr.id,
          recordType: pr.record_type,
          value: pr.value,
          achievedAt: pr.achieved_at,
        });
      }

      return Object.values(grouped);
    },
  };
}
