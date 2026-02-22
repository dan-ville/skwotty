import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError } from "@/lib/api-helpers";
import { addSetDto, batchUpdateSetsDto, createWorkoutService, NotFoundError } from "@skwotty/core";
import { prisma } from "@/lib/db";

const workoutService = createWorkoutService(prisma);

type RouteParams = { params: Promise<{ id: string; exerciseId: string }> };

export async function POST(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = addSetDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const { id: workoutId, exerciseId } = await params;
    const set = await workoutService.addSet(
      session.user.id, workoutId, exerciseId, parsed.data,
    );
    return NextResponse.json(set, { status: 201 });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound(error.message.replace(" not found", ""));
    return serverError("POST /api/workouts/[id]/exercises/[exerciseId]/sets", error);
  }
}

export async function PUT(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = batchUpdateSetsDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const { id: workoutId, exerciseId } = await params;
    const sets = await workoutService.batchUpdateSets(
      session.user.id, workoutId, exerciseId, parsed.data,
    );
    return NextResponse.json(sets);
  } catch (error) {
    if (error instanceof NotFoundError) return notFound(error.message.replace(" not found", ""));
    return serverError("PUT /api/workouts/[id]/exercises/[exerciseId]/sets", error);
  }
}
