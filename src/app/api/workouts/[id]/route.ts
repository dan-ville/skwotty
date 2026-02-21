import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError, NotFoundError } from "@/lib/api-helpers";
import { updateWorkoutDto } from "@/lib/dto/workout.dto";
import * as workoutService from "@/lib/services/workout.service";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const { id } = await params;
    const workout = await workoutService.getWorkout(session.user.id, id);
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
    const workout = await workoutService.updateWorkout(session.user.id, id, parsed.data);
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
    await workoutService.deleteWorkout(session.user.id, id);
    return NextResponse.json({ message: "Workout deleted" });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Workout");
    return serverError("DELETE /api/workouts/[id]", error);
  }
}
