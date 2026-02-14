import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    // Volume per workout over the last 30 days
    const recentWorkouts = await prisma.workout.findMany({
      where: {
        userId,
        status: "completed",
        startedAt: { gte: thirtyDaysAgo },
      },
      include: {
        exercises: {
          include: {
            sets: true,
          },
        },
      },
      orderBy: { startedAt: "asc" },
    });

    const volumeOverTime = recentWorkouts.map((workout) => {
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

    // Personal records per exercise
    const personalRecords = await prisma.personalRecord.findMany({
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

    // Workout frequency (workouts per week over last 30 days)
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
        const started = new Date(w.startedAt!);
        return started >= weekStart && started < weekEnd;
      }).length;

      weeklyBreakdown.push({
        weekStart: weekStart.toISOString().split("T")[0],
        count,
      });
    }

    // Muscle group distribution (based on exercises performed in last 30 days)
    const muscleDistribution: Record<string, number> = {};

    for (const workout of recentWorkouts) {
      for (const we of workout.exercises) {
        const completedSets = we.sets.filter((s) => s.completed).length;
        if (completedSets === 0) continue;

        // Fetch the exercise to get muscle data
        const exercise = await prisma.exercise.findUnique({
          where: { id: we.exerciseId },
        });

        if (!exercise) continue;

        try {
          const primaryMuscles: string[] = JSON.parse(
            exercise.primaryMuscles || "[]"
          );
          const secondaryMuscles: string[] = JSON.parse(
            exercise.secondaryMuscles || "[]"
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

    return NextResponse.json({
      volumeOverTime,
      personalRecords: Object.values(prsByExercise),
      frequency: {
        workoutsPerWeek,
        totalWorkouts: totalCompletedWorkouts,
        weeklyBreakdown,
      },
      muscleDistribution,
    });
  } catch (error) {
    console.error("GET /api/analytics error:", error);
    return NextResponse.json(
      { error: "Failed to fetch analytics" },
      { status: 500 }
    );
  }
}
