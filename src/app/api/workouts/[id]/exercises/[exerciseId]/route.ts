import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError } from "@/lib/api-helpers";
import { updateWorkoutExerciseDto, createWorkoutService, NotFoundError } from "@skwotty/core";
import { prisma } from "@/lib/db";

const workoutService = createWorkoutService(prisma);

type RouteParams = { params: Promise<{ id: string; exerciseId: string }> };

export async function PUT(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = updateWorkoutExerciseDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const { id: workoutId, exerciseId } = await params;
    const exercise = await workoutService.updateExercise(
      session.user.id, workoutId, exerciseId, parsed.data,
    );
    return NextResponse.json(exercise);
  } catch (error) {
    if (error instanceof NotFoundError) return notFound(error.message.replace(" not found", ""));
    return serverError("PUT /api/workouts/[id]/exercises/[exerciseId]", error);
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const { id: workoutId, exerciseId } = await params;
    await workoutService.deleteExercise(session.user.id, workoutId, exerciseId);
    return NextResponse.json({ message: "Exercise removed from workout" });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound(error.message.replace(" not found", ""));
    return serverError("DELETE /api/workouts/[id]/exercises/[exerciseId]", error);
  }
}
