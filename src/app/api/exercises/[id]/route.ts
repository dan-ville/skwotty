import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError, NotFoundError } from "@/lib/api-helpers";
import { updateExerciseDto } from "@/lib/dto/exercise.dto";
import * as exerciseService from "@/lib/services/exercise.service";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const { id } = await params;
    const exercise = await exerciseService.getExercise(session.user.id, id);
    return NextResponse.json(exercise);
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Exercise");
    return serverError("GET /api/exercises/[id]", error);
  }
}

export async function PUT(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = updateExerciseDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const { id } = await params;
    const exercise = await exerciseService.updateExercise(session.user.id, id, parsed.data);
    return NextResponse.json(exercise);
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Exercise");
    return serverError("PUT /api/exercises/[id]", error);
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const { id } = await params;
    await exerciseService.deleteExercise(session.user.id, id);
    return NextResponse.json({ message: "Exercise deleted" });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Exercise");
    return serverError("DELETE /api/exercises/[id]", error);
  }
}
