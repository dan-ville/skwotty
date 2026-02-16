import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createProgramSchema } from "@/lib/validators";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    // Programs where user is coach or assigned client
    const programs = await prisma.program.findMany({
      where: {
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
                  include: { exercise: { select: { name: true } } },
                  orderBy: { order: "asc" },
                },
              },
            },
            linkedWorkouts: {
              select: { id: true, status: true, startedAt: true },
              orderBy: { startedAt: "desc" },
            },
          },
          orderBy: [{ weekNumber: "asc" }, { dayOfWeek: "asc" }, { order: "asc" }],
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(programs);
  } catch (error) {
    console.error("GET /api/programs error:", error);
    return NextResponse.json(
      { error: "Failed to fetch programs" },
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
    const coachId = session.user.id;

    const body = await req.json();
    const parsed = createProgramSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0].message },
        { status: 400 }
      );
    }

    const { name, description, startDate, weeks, clientId, workouts } = parsed.data;

    // If assigning to a client, verify coach-client relationship
    if (clientId) {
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

    // Verify all templateIds belong to the coach
    const templateIds = workouts.map((w) => w.templateId);
    if (templateIds.length > 0) {
      const uniqueIds = [...new Set(templateIds)];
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

    const program = await prisma.program.create({
      data: {
        name,
        description,
        startDate: new Date(startDate),
        weeks,
        coach: { connect: { id: coachId } },
        ...(clientId ? { client: { connect: { id: clientId } } } : {}),
        workouts: {
          create: workouts.map((w) => ({
            name: w.name,
            dayOfWeek: w.dayOfWeek,
            weekNumber: w.weekNumber,
            order: w.order,
            template: { connect: { id: w.templateId } },
          })),
        },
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

    return NextResponse.json(program, { status: 201 });
  } catch (error) {
    console.error("POST /api/programs error:", error);
    return NextResponse.json(
      { error: "Failed to create program" },
      { status: 500 }
    );
  }
}
