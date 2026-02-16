import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;
    const { id: programId } = await params;

    const body = await req.json();
    const { programWorkoutId } = body;

    if (!programWorkoutId) {
      return NextResponse.json(
        { error: "programWorkoutId is required" },
        { status: 400 }
      );
    }

    // Verify program is assigned to this user as client or coach
    const program = await prisma.program.findFirst({
      where: {
        id: programId,
        status: "active",
        OR: [{ clientId: userId }, { coachId: userId }],
      },
    });
    if (!program) {
      return NextResponse.json(
        { error: "Program not found or not assigned to you" },
        { status: 404 }
      );
    }

    // Get the program workout with its template
    const programWorkout = await prisma.programWorkout.findFirst({
      where: { id: programWorkoutId, programId },
      include: {
        template: {
          include: {
            exercises: {
              include: {
                exercise: true,
                sets: { orderBy: { setNumber: "asc" } },
              },
              orderBy: { order: "asc" },
            },
          },
        },
      },
    });

    if (!programWorkout) {
      return NextResponse.json(
        { error: "Program workout not found" },
        { status: 404 }
      );
    }

    // Create a real workout from the template (cross-user copy)
    const workout = await prisma.workout.create({
      data: {
        name: programWorkout.name,
        status: "in_progress",
        startedAt: new Date(),
        user: { connect: { id: userId } },
        programWorkout: { connect: { id: programWorkoutId } },
        exercises: {
          create: programWorkout.template.exercises.map((te) => ({
            exercise: { connect: { id: te.exerciseId } },
            order: te.order,
            supersetGroup: te.supersetGroup,
            notes: te.notes,
            sets: {
              create:
                te.sets && te.sets.length > 0
                  ? te.sets.map((ts) => ({
                      setNumber: ts.setNumber,
                      setType: ts.setType,
                      weight: ts.targetWeight ?? undefined,
                      completed: false,
                      isBodyweight: te.exercise.isBodyweight,
                    }))
                  : Array.from({ length: te.targetSets || 3 }, (_, i) => ({
                      setNumber: i + 1,
                      setType: "working",
                      weight: te.targetWeight ?? undefined,
                      completed: false,
                      isBodyweight: te.exercise.isBodyweight,
                    })),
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
  } catch (error) {
    console.error("POST /api/programs/[id]/start-workout error:", error);
    return NextResponse.json(
      { error: "Failed to start workout" },
      { status: 500 }
    );
  }
}
