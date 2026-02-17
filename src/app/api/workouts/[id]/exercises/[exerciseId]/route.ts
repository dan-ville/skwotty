import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

type RouteParams = { params: Promise<{ id: string; exerciseId: string }> };

export async function PUT(req: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;
    const { id: workoutId, exerciseId } = await params;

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

    const body = await req.json();
    const { order, supersetGroup, notes, restSeconds, weightUnit } = body;

    const updateData: Record<string, unknown> = {};
    if (order !== undefined) updateData.order = order;
    if (supersetGroup !== undefined) updateData.supersetGroup = supersetGroup;
    if (notes !== undefined) updateData.notes = notes;
    if (restSeconds !== undefined) updateData.restSeconds = restSeconds;
    if (weightUnit !== undefined) updateData.weightUnit = weightUnit;

    const updated = await prisma.workoutExercise.update({
      where: { id: exerciseId },
      data: updateData,
      include: {
        exercise: true,
        sets: { orderBy: { setNumber: "asc" } },
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error(
      "PUT /api/workouts/[id]/exercises/[exerciseId] error:",
      error
    );
    return NextResponse.json(
      { error: "Failed to update workout exercise" },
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
    const { id: workoutId, exerciseId } = await params;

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

    await prisma.workoutExercise.delete({ where: { id: exerciseId } });

    return NextResponse.json({ message: "Exercise removed from workout" });
  } catch (error) {
    console.error(
      "DELETE /api/workouts/[id]/exercises/[exerciseId] error:",
      error
    );
    return NextResponse.json(
      { error: "Failed to remove exercise from workout" },
      { status: 500 }
    );
  }
}
