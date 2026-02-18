import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;
    const { id } = await params;

    const program = await prisma.program.findFirst({
      where: {
        id,
        OR: [{ coachId: userId }, { clientId: userId }],
      },
      include: {
        coach: { select: { id: true, name: true, email: true } },
        client: { select: { id: true, name: true, email: true } },
        workouts: {
          include: {
            linkedWorkouts: {
              select: { id: true, status: true, startedAt: true, completedAt: true },
              orderBy: { startedAt: "desc" },
            },
          },
          orderBy: [{ weekNumber: "asc" }, { dayOfWeek: "asc" }, { order: "asc" }],
        },
      },
    });

    if (!program) {
      return NextResponse.json({ error: "Program not found" }, { status: 404 });
    }

    // Enrich with sourceWorkout data
    const enrichedWorkouts = await Promise.all(
      program.workouts.map(async (pw) => {
        if (pw.sourceWorkoutId) {
          const sourceWorkout = await prisma.workout.findFirst({
            where: { id: pw.sourceWorkoutId },
            select: {
              id: true,
              name: true,
              exercises: {
                include: {
                  exercise: { select: { name: true, equipment: true } },
                },
                orderBy: { order: "asc" },
              },
            },
          });
          return { ...pw, sourceWorkout };
        }
        return { ...pw, sourceWorkout: null };
      }),
    );

    return NextResponse.json({ ...program, workouts: enrichedWorkouts });
  } catch (error) {
    console.error("GET /api/programs/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to fetch program" },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const coachId = session.user.id;
    const { id } = await params;

    const existing = await prisma.program.findFirst({
      where: { id, coachId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Program not found" }, { status: 404 });
    }

    const body = await req.json();
    const { name, description, startDate, weeks, status, clientId, workouts } = body;

    if (clientId && clientId !== existing.clientId) {
      const relationship = await prisma.coachClient.findFirst({
        where: { coachId, clientId, status: "accepted" },
      });
      if (!relationship) {
        return NextResponse.json(
          { error: "Not a valid coach-client relationship" },
          { status: 403 }
        );
      }
    }

    const updateData: Record<string, unknown> = {};
    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (startDate !== undefined) updateData.startDate = new Date(startDate);
    if (weeks !== undefined) updateData.weeks = weeks;
    if (status !== undefined) updateData.status = status;
    if (clientId !== undefined) {
      updateData.client = clientId
        ? { connect: { id: clientId } }
        : { disconnect: true };
    }

    if (workouts) {
      await prisma.programWorkout.deleteMany({ where: { programId: id } });

      // Verify references
      const sourceWorkoutIds: string[] = workouts
        .map((w: { sourceWorkoutId?: string }) => w.sourceWorkoutId)
        .filter((id: string | undefined): id is string => !!id);

      if (sourceWorkoutIds.length > 0) {
        const uniqueIds = [...new Set(sourceWorkoutIds)];
        const found = await prisma.workout.findMany({
          where: { id: { in: uniqueIds }, userId: coachId, status: "template" },
          select: { id: true },
        });
        if (found.length !== uniqueIds.length) {
          return NextResponse.json(
            { error: "One or more template workouts not found" },
            { status: 404 }
          );
        }
      }

      updateData.workouts = {
        create: workouts.map(
          (w: { name: string; dayOfWeek: number; weekNumber: number; order: number; sourceWorkoutId?: string }) => ({
            name: w.name,
            dayOfWeek: w.dayOfWeek,
            weekNumber: w.weekNumber,
            order: w.order,
            sourceWorkoutId: w.sourceWorkoutId ?? undefined,
          })
        ),
      };
    }

    const program = await prisma.program.update({
      where: { id },
      data: updateData,
      include: {
        coach: { select: { id: true, name: true, email: true } },
        client: { select: { id: true, name: true, email: true } },
        workouts: {
          orderBy: [{ weekNumber: "asc" }, { dayOfWeek: "asc" }, { order: "asc" }],
        },
      },
    });

    return NextResponse.json(program);
  } catch (error) {
    console.error("PUT /api/programs/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update program" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;

    const program = await prisma.program.findFirst({
      where: { id, coachId: session.user.id },
    });
    if (!program) {
      return NextResponse.json({ error: "Program not found" }, { status: 404 });
    }

    await prisma.program.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/programs/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete program" },
      { status: 500 }
    );
  }
}
