import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

const workoutIncludes = {
  exercises: {
    include: {
      exercise: true,
      sets: { orderBy: { setNumber: "asc" as const } },
    },
    orderBy: { order: "asc" as const },
  },
};

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const from = searchParams.get("from");
    const to = searchParams.get("to");

    const where: Record<string, unknown> = { userId };

    if (status) {
      where.status = status;
    } else {
      // By default, exclude templates from workout list
      where.status = { not: "template" };
    }

    if (from || to) {
      const startedAt: Record<string, Date> = {};
      if (from) startedAt.gte = new Date(from);
      if (to) startedAt.lte = new Date(to);
      where.startedAt = startedAt;
    }

    const orderBy = status === "template"
      ? { name: "asc" as const }
      : { startedAt: "desc" as const };

    const workouts = await prisma.workout.findMany({
      where,
      include: workoutIncludes,
      orderBy,
    });

    return NextResponse.json(workouts);
  } catch (error) {
    console.error("GET /api/workouts error:", error);
    return NextResponse.json(
      { error: "Failed to fetch workouts" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const body = await req.json();
    const {
      name,
      description,
      sourceWorkoutId,
      notes,
      bodyweight,
      status: requestedStatus,
      exercises: exercisesInput,
    } = body;

    const isTemplate = requestedStatus === "template";
    const isPlanned = requestedStatus === "planned";
    const workoutStatus = isTemplate
      ? "template"
      : isPlanned
        ? "planned"
        : "in_progress";
    const workoutStartedAt =
      isTemplate || isPlanned ? undefined : new Date();

    // If starting from a source workout (template-workout), copy its exercises
    if (sourceWorkoutId) {
      const source = await prisma.workout.findFirst({
        where: { id: sourceWorkoutId, userId },
        include: workoutIncludes,
      });

      if (!source) {
        return NextResponse.json(
          { error: "Source workout not found" },
          { status: 404 }
        );
      }

      const workout = await prisma.workout.create({
        data: {
          name: name || source.name,
          description: description ?? source.description ?? "",
          status: workoutStatus,
          startedAt: workoutStartedAt,
          sourceWorkoutId,
          notes: notes || "",
          bodyweight: bodyweight ?? undefined,
          user: { connect: { id: userId } },
          exercises: {
            create: source.exercises.map((we) => ({
              exercise: { connect: { id: we.exerciseId } },
              order: we.order,
              supersetGroup: we.supersetGroup,
              notes: we.notes,
              restSeconds: we.restSeconds,
              sets: {
                create: we.sets.map((ws) => ({
                  setNumber: ws.setNumber,
                  setType: ws.setType,
                  weight: ws.weight ?? undefined,
                  completed: false,
                  isBodyweight: ws.isBodyweight,
                })),
              },
            })),
          },
        },
        include: workoutIncludes,
      });

      // Update lastUsedAt on the source
      await prisma.workout.update({
        where: { id: sourceWorkoutId },
        data: { lastUsedAt: new Date() },
      });

      return NextResponse.json(workout, { status: 201 });
    }

    // Batch create with exercises array (for template/planned creation)
    if (exercisesInput && Array.isArray(exercisesInput) && exercisesInput.length > 0) {
      const workout = await prisma.workout.create({
        data: {
          name: name || (isTemplate ? "New Template" : "Workout"),
          description: description || "",
          status: workoutStatus,
          startedAt: workoutStartedAt,
          notes: notes || "",
          bodyweight: bodyweight ?? undefined,
          user: { connect: { id: userId } },
          exercises: {
            create: exercisesInput.map(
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
                    completed: false,
                  })),
                },
              }),
            ),
          },
        },
        include: workoutIncludes,
      });

      return NextResponse.json(workout, { status: 201 });
    }

    // Empty workout (no template, no exercises)
    const workout = await prisma.workout.create({
      data: {
        name: name || "Workout",
        description: description || "",
        status: workoutStatus,
        startedAt: workoutStartedAt,
        notes: notes || "",
        bodyweight: bodyweight ?? undefined,
        user: { connect: { id: userId } },
      },
      include: workoutIncludes,
    });

    return NextResponse.json(workout, { status: 201 });
  } catch (error) {
    console.error("POST /api/workouts error:", error);
    return NextResponse.json(
      { error: "Failed to create workout" },
      { status: 500 }
    );
  }
}
