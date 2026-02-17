import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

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
    }

    if (from || to) {
      const startedAt: Record<string, Date> = {};
      if (from) startedAt.gte = new Date(from);
      if (to) startedAt.lte = new Date(to);
      where.startedAt = startedAt;
    }

    const workouts = await prisma.workout.findMany({
      where,
      include: {
        exercises: {
          include: {
            exercise: true,
            sets: { orderBy: { setNumber: "asc" } },
          },
          orderBy: { order: "asc" },
        },
      },
      orderBy: { startedAt: "desc" },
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
    const { name, templateId, notes, bodyweight, status: requestedStatus } = body;
    const isPlanned = requestedStatus === "planned";
    const workoutStatus = isPlanned ? "planned" : "in_progress";
    const workoutStartedAt = isPlanned ? undefined : new Date();

    // If starting from a template, copy its exercises and create empty sets
    if (templateId) {
      const template = await prisma.template.findFirst({
        where: { id: templateId, userId },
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

      if (!template) {
        return NextResponse.json(
          { error: "Template not found" },
          { status: 404 }
        );
      }

      const workout = await prisma.workout.create({
        data: {
          name: name || template.name,
          status: workoutStatus,
          startedAt: workoutStartedAt,
          notes: notes || "",
          bodyweight: bodyweight ?? undefined,
          user: { connect: { id: userId } },
          template: { connect: { id: templateId } },
          exercises: {
            create: template.exercises.map((te) => ({
              exercise: { connect: { id: te.exerciseId } },
              order: te.order,
              supersetGroup: te.supersetGroup,
              notes: te.notes,
              sets: {
                create: te.sets && te.sets.length > 0
                  ? te.sets.map((ts) => ({
                      setNumber: ts.setNumber,
                      setType: ts.setType,
                      weight: ts.targetWeight ?? undefined,
                      completed: false,
                      isBodyweight: te.exercise.isBodyweight,
                    }))
                  : Array.from(
                      { length: te.targetSets || 3 },
                      (_, i) => ({
                        setNumber: i + 1,
                        setType: "working",
                        weight: te.targetWeight ?? undefined,
                        completed: false,
                        isBodyweight: te.exercise.isBodyweight,
                      })
                    ),
              },
            })),
          },
        },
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

      return NextResponse.json(workout, { status: 201 });
    }

    // Empty workout (no template)
    const workout = await prisma.workout.create({
      data: {
        name: name || "Workout",
        status: workoutStatus,
        startedAt: workoutStartedAt,
        notes: notes || "",
        bodyweight: bodyweight ?? undefined,
        user: { connect: { id: userId } },
      },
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

    return NextResponse.json(workout, { status: 201 });
  } catch (error) {
    console.error("POST /api/workouts error:", error);
    return NextResponse.json(
      { error: "Failed to create workout" },
      { status: 500 }
    );
  }
}
