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
            template: {
              select: {
                id: true,
                name: true,
                exercises: {
                  include: {
                    exercise: { select: { name: true, equipment: true } },
                    sets: { orderBy: { setNumber: "asc" } },
                  },
                  orderBy: { order: "asc" },
                },
              },
            },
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

    return NextResponse.json(program);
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

    // Only the coach can edit
    const existing = await prisma.program.findFirst({
      where: { id, coachId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Program not found" }, { status: 404 });
    }

    const body = await req.json();
    const { name, description, startDate, weeks, status, clientId, workouts } = body;

    // If client is changing, verify relationship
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

    // Update program and optionally replace workouts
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

    // If workouts array is provided, replace all program workouts
    if (workouts) {
      await prisma.programWorkout.deleteMany({ where: { programId: id } });

      const templateIds: string[] = workouts.map((w: { templateId: string }) => w.templateId);
      if (templateIds.length > 0) {
        const uniqueIds: string[] = [...new Set(templateIds)];
        const templates = await prisma.template.findMany({
          where: { id: { in: uniqueIds }, userId: coachId },
          select: { id: true },
        });
        if (templates.length !== uniqueIds.length) {
          return NextResponse.json(
            { error: "One or more templates not found" },
            { status: 404 }
          );
        }
      }

      updateData.workouts = {
        create: workouts.map(
          (w: { name: string; dayOfWeek: number; weekNumber: number; order: number; templateId: string }) => ({
            name: w.name,
            dayOfWeek: w.dayOfWeek,
            weekNumber: w.weekNumber,
            order: w.order,
            template: { connect: { id: w.templateId } },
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
          include: {
            template: {
              select: {
                id: true,
                name: true,
                exercises: {
                  include: { exercise: { select: { name: true } } },
                  orderBy: { order: "asc" },
                },
              },
            },
          },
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
