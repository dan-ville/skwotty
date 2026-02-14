import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

type RouteParams = {
  params: Promise<{ id: string; exerciseId: string; setId: string }>;
};

export async function PUT(req: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;
    const { id: workoutId, exerciseId, setId } = await params;

    const workout = await prisma.workout.findFirst({
      where: { id: workoutId, userId },
    });

    if (!workout) {
      return NextResponse.json(
        { error: "Workout not found" },
        { status: 404 }
      );
    }

    const workoutExercise = await prisma.workoutExercise.findFirst({
      where: { id: exerciseId, workoutId },
    });

    if (!workoutExercise) {
      return NextResponse.json(
        { error: "Workout exercise not found" },
        { status: 404 }
      );
    }

    const existingSet = await prisma.workoutSet.findFirst({
      where: { id: setId, workoutExerciseId: exerciseId },
    });

    if (!existingSet) {
      return NextResponse.json({ error: "Set not found" }, { status: 404 });
    }

    const body = await req.json();
    const {
      setType,
      weight,
      reps,
      rpe,
      rir,
      completed,
      isBodyweight,
      distance,
      durationSec,
    } = body;

    const updateData: Record<string, unknown> = {};
    if (setType !== undefined) updateData.setType = setType;
    if (weight !== undefined) updateData.weight = weight;
    if (reps !== undefined) updateData.reps = reps;
    if (rpe !== undefined) updateData.rpe = rpe;
    if (rir !== undefined) updateData.rir = rir;
    if (isBodyweight !== undefined) updateData.isBodyweight = isBodyweight;
    if (distance !== undefined) updateData.distance = distance;
    if (durationSec !== undefined) updateData.durationSec = durationSec;

    if (completed !== undefined) {
      updateData.completed = completed;
      if (completed) {
        updateData.completedAt = new Date();
      } else {
        updateData.completedAt = null;
      }
    }

    const set = await prisma.workoutSet.update({
      where: { id: setId },
      data: updateData,
    });

    return NextResponse.json(set);
  } catch (error) {
    console.error(
      "PUT /api/workouts/[id]/exercises/[exerciseId]/sets/[setId] error:",
      error
    );
    return NextResponse.json(
      { error: "Failed to update set" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;
    const { id: workoutId, exerciseId, setId } = await params;

    const workout = await prisma.workout.findFirst({
      where: { id: workoutId, userId },
    });

    if (!workout) {
      return NextResponse.json(
        { error: "Workout not found" },
        { status: 404 }
      );
    }

    const workoutExercise = await prisma.workoutExercise.findFirst({
      where: { id: exerciseId, workoutId },
    });

    if (!workoutExercise) {
      return NextResponse.json(
        { error: "Workout exercise not found" },
        { status: 404 }
      );
    }

    const existingSet = await prisma.workoutSet.findFirst({
      where: { id: setId, workoutExerciseId: exerciseId },
    });

    if (!existingSet) {
      return NextResponse.json({ error: "Set not found" }, { status: 404 });
    }

    await prisma.workoutSet.delete({ where: { id: setId } });

    return NextResponse.json({ message: "Set deleted" });
  } catch (error) {
    console.error(
      "DELETE /api/workouts/[id]/exercises/[exerciseId]/sets/[setId] error:",
      error
    );
    return NextResponse.json(
      { error: "Failed to delete set" },
      { status: 500 }
    );
  }
}
