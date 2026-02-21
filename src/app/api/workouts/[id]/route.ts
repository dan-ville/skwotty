import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

type RouteParams = { params: Promise<{ id: string }> };

const workoutIncludes = {
  exercises: {
    include: {
      exercise: true,
      sets: { orderBy: { setNumber: "asc" as const } },
    },
    orderBy: { order: "asc" as const },
  },
};

async function checkPersonalRecords(workoutId: string, userId: string) {
  const workoutWithExercises = await prisma.workout.findFirst({
    where: { id: workoutId },
    include: {
      exercises: {
        include: {
          exercise: true,
          sets: true,
        },
      },
    },
  });

  if (!workoutWithExercises) return;

  for (const we of workoutWithExercises.exercises) {
    for (const set of we.sets) {
      if (!set.completed || set.weight == null || set.reps == null) continue;

      // Check max weight PR
      const existingWeightPR = await prisma.personalRecord.findFirst({
        where: {
          userId,
          exerciseId: we.exerciseId,
          recordType: "max_weight",
        },
        orderBy: { value: "desc" },
      });

      if (!existingWeightPR || set.weight > existingWeightPR.value) {
        await prisma.personalRecord.create({
          data: {
            recordType: "max_weight",
            value: set.weight,
            achievedAt: new Date(),
            user: { connect: { id: userId } },
            exercise: { connect: { id: we.exerciseId } },
          },
        });
      }

      // Check estimated 1RM (Epley formula)
      const estimated1RM =
        set.reps === 1 ? set.weight : set.weight * (1 + set.reps / 30);

      const existing1RMPR = await prisma.personalRecord.findFirst({
        where: {
          userId,
          exerciseId: we.exerciseId,
          recordType: "estimated_1rm",
        },
        orderBy: { value: "desc" },
      });

      if (!existing1RMPR || estimated1RM > existing1RMPR.value) {
        await prisma.personalRecord.create({
          data: {
            recordType: "estimated_1rm",
            value: estimated1RM,
            achievedAt: new Date(),
            user: { connect: { id: userId } },
            exercise: { connect: { id: we.exerciseId } },
          },
        });
      }

      // Check max volume PR
      const volume = set.weight * set.reps;
      const existingVolumePR = await prisma.personalRecord.findFirst({
        where: {
          userId,
          exerciseId: we.exerciseId,
          recordType: "max_volume",
        },
        orderBy: { value: "desc" },
      });

      if (!existingVolumePR || volume > existingVolumePR.value) {
        await prisma.personalRecord.create({
          data: {
            recordType: "max_volume",
            value: volume,
            achievedAt: new Date(),
            user: { connect: { id: userId } },
            exercise: { connect: { id: we.exerciseId } },
          },
        });
      }
    }
  }
}

export async function GET(req: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;
    const { id } = await params;

    const workout = await prisma.workout.findFirst({
      where: { id, userId },
      include: workoutIncludes,
    });

    if (!workout) {
      return NextResponse.json(
        { error: "Workout not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(workout);
  } catch (error) {
    console.error("GET /api/workouts/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to fetch workout" },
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
    const { id } = await params;

    const existing = await prisma.workout.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Workout not found" },
        { status: 404 }
      );
    }

    const body = await req.json();
    const { name, description, status, notes, bodyweight, exercises, startedAt, completedAt } = body;

    const updateData: Record<string, unknown> = {};
    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (notes !== undefined) updateData.notes = notes;
    if (bodyweight !== undefined) updateData.bodyweight = bodyweight;

    // Determine if this is a completion with batch exercises (log workout flow)
    const isLogCompletion = exercises !== undefined && status === "completed" && existing.status === "planned";

    // Batch exercises update (for template/planned mode, including log completion)
    if (exercises !== undefined && (existing.status === "template" || existing.status === "planned")) {
      // Delete all existing exercises (cascades to sets)
      await prisma.workoutExercise.deleteMany({
        where: { workoutId: id },
      });

      updateData.exercises = {
        create: exercises.map(
          (
            ex: {
              exerciseId: string;
              order: number;
              restSeconds?: number;
              supersetGroup?: number | null;
              notes?: string;
              sets?: {
                setNumber: number;
                setType?: string;
                weight?: number | null;
                reps?: number | null;
                rpe?: number | null;
              }[];
            },
            index: number,
          ) => ({
            exercise: { connect: { id: ex.exerciseId } },
            order: ex.order ?? index,
            restSeconds: ex.restSeconds ?? undefined,
            supersetGroup: ex.supersetGroup ?? undefined,
            notes: ex.notes ?? "",
            sets: {
              create: (ex.sets && ex.sets.length > 0
                ? ex.sets
                : [{ setNumber: 1, setType: "working" }]
              ).map((s) => ({
                setNumber: s.setNumber,
                setType: s.setType ?? "working",
                weight: s.weight ?? undefined,
                reps: s.reps ?? undefined,
                rpe: s.rpe ?? undefined,
                completed: isLogCompletion ? (s.weight != null && s.reps != null) : false,
              })),
            },
          }),
        ),
      };
    }

    // Handle starting a planned workout
    if (status === "in_progress" && existing.status === "planned") {
      updateData.status = "in_progress";
      updateData.startedAt = new Date();
    } else if (status === "completed" && existing.status !== "completed") {
      updateData.status = "completed";
      updateData.completedAt = completedAt ? new Date(completedAt) : new Date();

      if (startedAt) {
        updateData.startedAt = new Date(startedAt);
      }

      const effectiveStartedAt = startedAt ? new Date(startedAt) : existing.startedAt;
      const effectiveCompletedAt = completedAt ? new Date(completedAt) : new Date();
      if (effectiveStartedAt) {
        updateData.durationSec = Math.floor(
          (effectiveCompletedAt.getTime() - new Date(effectiveStartedAt).getTime()) / 1000
        );
      }

      // Check for personal records after completing (skip here for log completion — handled after update)
      if (!isLogCompletion) {
        await checkPersonalRecords(id, userId);
      }
    } else if (status !== undefined) {
      updateData.status = status;
    }

    const workout = await prisma.workout.update({
      where: { id },
      data: updateData,
      include: workoutIncludes,
    });

    // For log completion, run PR detection after the update so new exercises exist
    if (isLogCompletion) {
      await checkPersonalRecords(id, userId);
    }

    return NextResponse.json(workout);
  } catch (error) {
    console.error("PUT /api/workouts/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update workout" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;
    const { id } = await params;

    const existing = await prisma.workout.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Workout not found" },
        { status: 404 }
      );
    }

    await prisma.workout.delete({ where: { id } });

    return NextResponse.json({ message: "Workout deleted" });
  } catch (error) {
    console.error("DELETE /api/workouts/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete workout" },
      { status: 500 }
    );
  }
}
