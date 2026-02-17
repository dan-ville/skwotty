import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const exerciseId = req.nextUrl.searchParams.get("exerciseId");
    if (!exerciseId) {
      return NextResponse.json(
        { error: "exerciseId is required" },
        { status: 400 },
      );
    }

    // Find the most recent completed workout containing this exercise
    const previousWorkoutExercise = await prisma.workoutExercise.findFirst({
      where: {
        exerciseId,
        workout: {
          userId,
          status: "completed",
        },
      },
      orderBy: {
        workout: { completedAt: "desc" },
      },
      include: {
        sets: { orderBy: { setNumber: "asc" } },
      },
    });

    if (!previousWorkoutExercise) {
      return NextResponse.json([]);
    }

    const sets = previousWorkoutExercise.sets.map((s) => ({
      setNumber: s.setNumber,
      weight: s.weight,
      reps: s.reps,
      rpe: s.rpe,
    }));

    return NextResponse.json(sets);
  } catch (error) {
    console.error("GET /api/workouts/previous error:", error);
    return NextResponse.json(
      { error: "Failed to fetch previous workout data" },
      { status: 500 },
    );
  }
}
