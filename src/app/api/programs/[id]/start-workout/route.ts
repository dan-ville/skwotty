import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError } from "@/lib/api-helpers";
import { startWorkoutDto, createProgramService, NotFoundError } from "@skwotty/core";
import { prisma } from "@/lib/db";

const programService = createProgramService(prisma);

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = startWorkoutDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const { id: programId } = await params;
    const workout = await programService.startWorkout(session.user.id, programId, parsed.data);
    return NextResponse.json(workout, { status: 201 });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound(error.message.replace(" not found", ""));
    return serverError("POST /api/programs/[id]/start-workout", error);
  }
}
