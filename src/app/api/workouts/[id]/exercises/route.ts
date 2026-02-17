import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

type RouteParams = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;
    const { id: workoutId } = await params;

    const workout = await prisma.workout.findFirst({
      where: { id: workoutId, userId },
      include: { exercises: true },
    });

    if (!workout) {
      return NextResponse.json(
        { error: "Workout not found" },
        { status: 404 }
      );
    }

    const body = await req.json();
    const { exerciseId, supersetGroup, notes, sets, isWarmup } = body;

    if (!exerciseId) {
      return NextResponse.json(
        { error: "exerciseId is required" },
        { status: 400 }
      );
    }

    const exercise = await prisma.exercise.findFirst({
      where: {
        id: exerciseId,
        OR: [{ userId: null }, { userId }],
      },
    });

    if (!exercise) {
      return NextResponse.json(
        { error: "Exercise not found" },
        { status: 404 }
      );
    }

    const maxOrder = workout.exercises.reduce(
      (max, e) => Math.max(max, e.order),
      -1
    );

    const numSets = sets || 3;

    const workoutExercise = await prisma.workoutExercise.create({
      data: {
        workout: { connect: { id: workoutId } },
        exercise: { connect: { id: exerciseId } },
        order: maxOrder + 1,
        supersetGroup: supersetGroup ?? undefined,
        notes: notes || "",
        isWarmup: isWarmup ?? false,
        sets: {
          create: Array.from({ length: numSets }, (_, i) => ({
            setNumber: i + 1,
            setType: "working",
            completed: false,
            isBodyweight: exercise.isBodyweight,
          })),
        },
      },
      include: {
        exercise: true,
        sets: { orderBy: { setNumber: "asc" } },
      },
    });

    return NextResponse.json(workoutExercise, { status: 201 });
  } catch (error) {
    console.error("POST /api/workouts/[id]/exercises error:", error);
    return NextResponse.json(
      { error: "Failed to add exercise to workout" },
      { status: 500 }
    );
  }
}
