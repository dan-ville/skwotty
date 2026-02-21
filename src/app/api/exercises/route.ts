import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, serverError } from "@/lib/api-helpers";
import { listExercisesQuery, createExerciseDto } from "@/lib/dto/exercise.dto";
import * as exerciseService from "@/lib/services/exercise.service";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const { searchParams } = new URL(req.url);
  const parsed = listExercisesQuery.safeParse({
    category: searchParams.get("category") ?? undefined,
    muscle: searchParams.get("muscle") ?? undefined,
    equipment: searchParams.get("equipment") ?? undefined,
    search: searchParams.get("search") ?? undefined,
  });
  if (!parsed.success) return validationError(parsed.error);

  try {
    const exercises = await exerciseService.listExercises(session.user.id, parsed.data);
    return NextResponse.json(exercises);
  } catch (error) {
    return serverError("GET /api/exercises", error);
  }
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = createExerciseDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const exercise = await exerciseService.createExercise(session.user.id, parsed.data);
    return NextResponse.json(exercise, { status: 201 });
  } catch (error) {
    return serverError("POST /api/exercises", error);
  }
}
