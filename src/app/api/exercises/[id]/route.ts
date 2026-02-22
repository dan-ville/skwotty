import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError } from "@/lib/api-helpers";
import { updateExerciseDto, createExerciseService, NotFoundError } from "@skwotty/core";
import { prisma } from "@/lib/db";

const exerciseService = createExerciseService(prisma);

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const { id } = await params;
    const exercise = await exerciseService.getById(session.user.id, id);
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
    const exercise = await exerciseService.update(session.user.id, id, parsed.data);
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
    await exerciseService.delete(session.user.id, id);
    return NextResponse.json({ message: "Exercise deleted" });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Exercise");
    return serverError("DELETE /api/exercises/[id]", error);
  }
}
