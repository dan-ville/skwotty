import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

type RouteParams = { params: Promise<{ id: string; exerciseId: string }> };

export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;
    const { id: workoutId, exerciseId } = await params;

    const workout = await prisma.workout.findFirst({
      where: { id: workoutId, userId },
    });

    if (!workout) {
      return NextResponse.json(
        { error: "Workout not found" },
        { status: 404 }
      );
    }

    const workoutExercise = await prisma.workoutExercise.findFirst({
      where: { id: exerciseId, workoutId },
      include: { sets: true },
    });

    if (!workoutExercise) {
      return NextResponse.json(
        { error: "Workout exercise not found" },
        { status: 404 }
      );
    }

    const body = await req.json();
    const { setType, weight, reps, rpe, rir, isBodyweight, distance, durationSec } = body;

    const maxSetNumber = workoutExercise.sets.reduce(
      (max, s) => Math.max(max, s.setNumber),
      0
    );

    const set = await prisma.workoutSet.create({
      data: {
        workoutExerciseId: exerciseId,
        setNumber: maxSetNumber + 1,
        setType: setType || "working",
        weight: weight ?? null,
        reps: reps ?? null,
        rpe: rpe ?? null,
        rir: rir ?? null,
        completed: false,
        isBodyweight: isBodyweight ?? false,
        distance: distance ?? null,
        durationSec: durationSec ?? null,
      },
    });

    return NextResponse.json(set, { status: 201 });
  } catch (error) {
    console.error(
      "POST /api/workouts/[id]/exercises/[exerciseId]/sets error:",
      error
    );
    return NextResponse.json(
      { error: "Failed to add set" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;
    const { id: workoutId, exerciseId } = await params;

    const workout = await prisma.workout.findFirst({
      where: { id: workoutId, userId },
    });

    if (!workout) {
      return NextResponse.json(
        { error: "Workout not found" },
        { status: 404 }
      );
    }

    const workoutExercise = await prisma.workoutExercise.findFirst({
      where: { id: exerciseId, workoutId },
    });

    if (!workoutExercise) {
      return NextResponse.json(
        { error: "Workout exercise not found" },
        { status: 404 }
      );
    }

    const body = await req.json();
    const { sets } = body;

    if (!Array.isArray(sets)) {
      return NextResponse.json(
        { error: "sets must be an array" },
        { status: 400 }
      );
    }

    const updatedSets = await Promise.all(
      sets.map(
        (set: {
          id: string;
          setNumber?: number;
          setType?: string;
          weight?: number | null;
          reps?: number | null;
          rpe?: number | null;
          rir?: number | null;
          completed?: boolean;
          isBodyweight?: boolean;
          distance?: number | null;
          durationSec?: number | null;
        }) =>
          prisma.workoutSet.update({
            where: { id: set.id },
            data: {
              ...(set.setNumber !== undefined && { setNumber: set.setNumber }),
              ...(set.setType !== undefined && { setType: set.setType }),
              ...(set.weight !== undefined && { weight: set.weight }),
              ...(set.reps !== undefined && { reps: set.reps }),
              ...(set.rpe !== undefined && { rpe: set.rpe }),
              ...(set.rir !== undefined && { rir: set.rir }),
              ...(set.completed !== undefined && {
                completed: set.completed,
                ...(set.completed && { completedAt: new Date() }),
              }),
              ...(set.isBodyweight !== undefined && {
                isBodyweight: set.isBodyweight,
              }),
              ...(set.distance !== undefined && { distance: set.distance }),
              ...(set.durationSec !== undefined && {
                durationSec: set.durationSec,
              }),
            },
          })
      )
    );

    return NextResponse.json(updatedSets);
  } catch (error) {
    console.error(
      "PUT /api/workouts/[id]/exercises/[exerciseId]/sets error:",
      error
    );
    return NextResponse.json(
      { error: "Failed to update sets" },
      { status: 500 }
    );
  }
}
