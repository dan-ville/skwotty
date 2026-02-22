import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError } from "@/lib/api-helpers";
import { addExerciseDto, createWorkoutService, NotFoundError } from "@skwotty/core";
import { prisma } from "@/lib/db";

const workoutService = createWorkoutService(prisma);

type RouteParams = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = addExerciseDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const { id: workoutId } = await params;
    const exercise = await workoutService.addExercise(session.user.id, workoutId, parsed.data);
    return NextResponse.json(exercise, { status: 201 });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound(error.message.replace(" not found", ""));
    return serverError("POST /api/workouts/[id]/exercises", error);
  }
}
