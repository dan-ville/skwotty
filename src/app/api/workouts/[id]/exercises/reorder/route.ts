import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError } from "@/lib/api-helpers";
import { reorderExercisesDto, createWorkoutService, NotFoundError } from "@skwotty/core";
import { prisma } from "@/lib/db";

const workoutService = createWorkoutService(prisma);

type RouteParams = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = reorderExercisesDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const { id } = await params;
    await workoutService.reorderExercises(session.user.id, id, parsed.data);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Workout");
    return serverError("PUT /api/workouts/[id]/exercises/reorder", error);
  }
}
