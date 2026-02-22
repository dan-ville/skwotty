import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError } from "@/lib/api-helpers";
import { createWorkoutDto, listWorkoutsQuery, createWorkoutService, NotFoundError } from "@skwotty/core";
import { prisma } from "@/lib/db";

const workoutService = createWorkoutService(prisma);

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const { searchParams } = new URL(req.url);
  const parsed = listWorkoutsQuery.safeParse({
    status: searchParams.get("status") ?? undefined,
    from: searchParams.get("from") ?? undefined,
    to: searchParams.get("to") ?? undefined,
  });
  if (!parsed.success) return validationError(parsed.error);

  try {
    const workouts = await workoutService.list(session.user.id, parsed.data);
    return NextResponse.json(workouts);
  } catch (error) {
    return serverError("GET /api/workouts", error);
  }
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = createWorkoutDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const workout = await workoutService.create(session.user.id, parsed.data);
    return NextResponse.json(workout, { status: 201 });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Source workout");
    return serverError("POST /api/workouts", error);
  }
}
