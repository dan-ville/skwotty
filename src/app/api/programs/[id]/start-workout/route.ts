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

    // Get the program workout
    const programWorkout = await prisma.programWorkout.findFirst({
      where: { id: programWorkoutId, programId },
    });

    if (!programWorkout) {
      return NextResponse.json(
        { error: "Program workout not found" },
        { status: 404 }
      );
    }

    if (!programWorkout.sourceWorkoutId) {
      return NextResponse.json(
        { error: "No source workout found for this program workout" },
        { status: 404 }
      );
    }

    const sourceWorkout = await prisma.workout.findFirst({
      where: { id: programWorkout.sourceWorkoutId },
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

    if (!sourceWorkout) {
      return NextResponse.json(
        { error: "Source workout template not found" },
        { status: 404 }
      );
    }

    const workout = await prisma.workout.create({
      data: {
        name: programWorkout.name,
        status: "in_progress",
        startedAt: new Date(),
        sourceWorkoutId: programWorkout.sourceWorkoutId,
        user: { connect: { id: userId } },
        programWorkout: { connect: { id: programWorkoutId } },
        exercises: {
          create: sourceWorkout.exercises.map((we) => ({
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
