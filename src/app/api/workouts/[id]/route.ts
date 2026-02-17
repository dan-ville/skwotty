import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

type RouteParams = { params: Promise<{ id: string }> };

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
      include: {
        exercises: {
          include: {
            exercise: true,
            sets: { orderBy: { setNumber: "asc" } },
          },
          orderBy: { order: "asc" },
        },
      },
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
    const { name, status, notes, bodyweight } = body;

    const updateData: Record<string, unknown> = {};
    if (name !== undefined) updateData.name = name;
    if (notes !== undefined) updateData.notes = notes;
    if (bodyweight !== undefined) updateData.bodyweight = bodyweight;

    // Handle starting a planned workout
    if (status === "in_progress" && existing.status === "planned") {
      updateData.status = "in_progress";
      updateData.startedAt = new Date();
    } else if (status === "completed" && existing.status !== "completed") {
      updateData.status = "completed";
      updateData.completedAt = new Date();

      if (existing.startedAt) {
        updateData.durationSec = Math.floor(
          (Date.now() - new Date(existing.startedAt).getTime()) / 1000
        );
      }

      // Check for personal records after completing
      const workoutWithExercises = await prisma.workout.findFirst({
        where: { id },
        include: {
          exercises: {
            include: {
              exercise: true,
              sets: true,
            },
          },
        },
      });

      if (workoutWithExercises) {
        for (const we of workoutWithExercises.exercises) {
          for (const set of we.sets) {
            if (!set.completed || set.weight == null || set.reps == null)
              continue;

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

            // Check max reps at weight PR (estimated 1RM using Epley formula)
            const estimated1RM =
              set.reps === 1
                ? set.weight
                : set.weight * (1 + set.reps / 30);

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

            // Check max volume (weight * reps) PR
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
    } else if (status !== undefined) {
      updateData.status = status;
    }

    const workout = await prisma.workout.update({
      where: { id },
      data: updateData,
      include: {
        exercises: {
          include: {
            exercise: true,
            sets: { orderBy: { setNumber: "asc" } },
          },
          orderBy: { order: "asc" },
        },
      },
    });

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
