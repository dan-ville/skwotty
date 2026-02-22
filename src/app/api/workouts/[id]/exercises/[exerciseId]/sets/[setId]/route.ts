import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError } from "@/lib/api-helpers";
import { updateSetDto, createWorkoutService, NotFoundError } from "@skwotty/core";
import { prisma } from "@/lib/db";

const workoutService = createWorkoutService(prisma);

type RouteParams = {
  params: Promise<{ id: string; exerciseId: string; setId: string }>;
};

export async function PUT(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = updateSetDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const { id: workoutId, exerciseId, setId } = await params;
    const set = await workoutService.updateSet(
      session.user.id, workoutId, exerciseId, setId, parsed.data,
    );
    return NextResponse.json(set);
  } catch (error) {
    if (error instanceof NotFoundError) return notFound(error.message.replace(" not found", ""));
    return serverError("PUT /api/workouts/[id]/exercises/[exerciseId]/sets/[setId]", error);
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const { id: workoutId, exerciseId, setId } = await params;
    await workoutService.deleteSet(session.user.id, workoutId, exerciseId, setId);
    return NextResponse.json({ message: "Set deleted" });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound(error.message.replace(" not found", ""));
    return serverError("DELETE /api/workouts/[id]/exercises/[exerciseId]/sets/[setId]", error);
  }
}
