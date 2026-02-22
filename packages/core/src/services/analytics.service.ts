export function createAnalyticsService(db: any) {
  return {
    async getAnalytics(userId: string) {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const recentWorkouts = await db.workout.findMany({
        where: {
          userId,
          status: "completed",
          startedAt: { gte: thirtyDaysAgo },
        },
        include: {
          exercises: {
            include: { sets: true },
          },
        },
        orderBy: { startedAt: "asc" },
      });

      // Volume per workout
      const volumeOverTime = recentWorkouts.map((workout: any) => {
        let totalVolume = 0;
        for (const exercise of workout.exercises) {
          for (const set of exercise.sets) {
            if (set.completed && set.weight != null && set.reps != null) {
              totalVolume += set.weight * set.reps;
            }
          }
        }
        return {
          date: workout.startedAt,
          workoutId: workout.id,
          workoutName: workout.name,
          totalVolume,
          durationSec: workout.durationSec,
        };
      });

      // Personal records grouped by exercise
      const personalRecords = await db.personalRecord.findMany({
        where: { userId },
        include: { exercise: true },
        orderBy: { achievedAt: "desc" },
      });

      const prsByExercise: Record<
        string,
        {
          exerciseId: string;
          exerciseName: string;
          records: typeof personalRecords;
        }
      > = {};

      for (const pr of personalRecords) {
        if (!prsByExercise[pr.exerciseId]) {
          prsByExercise[pr.exerciseId] = {
            exerciseId: pr.exerciseId,
            exerciseName: pr.exercise.name,
            records: [],
          };
        }
        prsByExercise[pr.exerciseId].records.push(pr);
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

        const count = recentWorkouts.filter((w: any) => {
          const started = new Date(w.startedAt!);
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
        for (const we of (workout as any).exercises) {
          const completedSets = we.sets.filter((s: any) => s.completed).length;
          if (completedSets === 0) continue;

          const exercise = await db.exercise.findUnique({
            where: { id: we.exerciseId },
          });

          if (!exercise) continue;

          try {
            const primaryMuscles: string[] = JSON.parse(
              exercise.primaryMuscles || "[]",
            );
            const secondaryMuscles: string[] = JSON.parse(
              exercise.secondaryMuscles || "[]",
            );

            for (const muscle of primaryMuscles) {
              muscleDistribution[muscle] =
                (muscleDistribution[muscle] || 0) + completedSets;
            }

            for (const muscle of secondaryMuscles) {
              muscleDistribution[muscle] =
                (muscleDistribution[muscle] || 0) +
                Math.round(completedSets * 0.5);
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
      const personalRecords = await db.personalRecord.findMany({
        where: { userId },
        include: { exercise: true },
        orderBy: { achievedAt: "desc" },
      });

      const grouped: Record<
        string,
        {
          exerciseId: string;
          exerciseName: string;
          records: {
            id: string;
            recordType: string;
            value: number;
            achievedAt: Date | null;
          }[];
        }
      > = {};

      for (const pr of personalRecords) {
        if (!grouped[pr.exerciseId]) {
          grouped[pr.exerciseId] = {
            exerciseId: pr.exerciseId,
            exerciseName: pr.exercise.name,
            records: [],
          };
        }
        grouped[pr.exerciseId].records.push({
          id: pr.id,
          recordType: pr.recordType,
          value: pr.value,
          achievedAt: pr.achievedAt,
        });
      }

      return Object.values(grouped);
    },
  };
}
