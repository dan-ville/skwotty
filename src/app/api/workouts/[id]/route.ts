import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError } from "@/lib/api-helpers";
import { updateWorkoutDto, createWorkoutService, NotFoundError } from "@skwotty/core";
import { prisma } from "@/lib/db";

const workoutService = createWorkoutService(prisma);

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const { id } = await params;
    const workout = await workoutService.getById(session.user.id, id);
    return NextResponse.json(workout);
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Workout");
    return serverError("GET /api/workouts/[id]", error);
  }
}

export async function PUT(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = updateWorkoutDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const { id } = await params;
    const workout = await workoutService.update(session.user.id, id, parsed.data);
    return NextResponse.json(workout);
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Workout");
    return serverError("PUT /api/workouts/[id]", error);
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const { id } = await params;
    await workoutService.delete(session.user.id, id);
    return NextResponse.json({ message: "Workout deleted" });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Workout");
    return serverError("DELETE /api/workouts/[id]", error);
  }
}
