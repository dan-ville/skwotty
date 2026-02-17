import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

type RouteParams = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;
    const { id } = await params;

    const workout = await prisma.workout.findFirst({
      where: { id, userId },
    });

    if (!workout) {
      return NextResponse.json(
        { error: "Workout not found" },
        { status: 404 },
      );
    }

    const { exerciseIds } = await req.json();

    if (!Array.isArray(exerciseIds)) {
      return NextResponse.json(
        { error: "exerciseIds must be an array" },
        { status: 400 },
      );
    }

    await prisma.$transaction(
      exerciseIds.map((exerciseId: string, index: number) =>
        prisma.workoutExercise.update({
          where: { id: exerciseId },
          data: { order: index },
        }),
      ),
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("PUT /api/workouts/[id]/exercises/reorder error:", error);
    return NextResponse.json(
      { error: "Failed to reorder exercises" },
      { status: 500 },
    );
  }
}
