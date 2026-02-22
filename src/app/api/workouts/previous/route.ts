import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, serverError } from "@/lib/api-helpers";
import { previousSetsQuery, createWorkoutService } from "@skwotty/core";
import { prisma } from "@/lib/db";

const workoutService = createWorkoutService(prisma);

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const parsed = previousSetsQuery.safeParse({
    exerciseId: req.nextUrl.searchParams.get("exerciseId") ?? undefined,
  });
  if (!parsed.success) return validationError(parsed.error);

  try {
    const sets = await workoutService.getPreviousSets(session.user.id, parsed.data);
    return NextResponse.json(sets);
  } catch (error) {
    return serverError("GET /api/workouts/previous", error);
  }
}
