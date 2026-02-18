import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createProgramSchema } from "@/lib/validators";

const programIncludes = {
  coach: { select: { id: true, name: true, email: true } },
  client: { select: { id: true, name: true, email: true } },
  workouts: {
    include: {
      linkedWorkouts: {
        select: { id: true, status: true, startedAt: true },
        orderBy: { startedAt: "desc" as const },
      },
    },
    orderBy: [
      { weekNumber: "asc" as const },
      { dayOfWeek: "asc" as const },
      { order: "asc" as const },
    ],
  },
};

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const programs = await prisma.program.findMany({
      where: {
        OR: [{ coachId: userId }, { clientId: userId }],
      },
      include: programIncludes,
      orderBy: { createdAt: "desc" },
    });

    // Enrich program workouts with sourceWorkout data where available
    const enriched = await Promise.all(
      programs.map(async (program) => ({
        ...program,
        workouts: await Promise.all(
          program.workouts.map(async (pw) => {
            if (pw.sourceWorkoutId) {
              const sourceWorkout = await prisma.workout.findFirst({
                where: { id: pw.sourceWorkoutId },
                select: {
                  id: true,
                  name: true,
                  exercises: {
                    include: { exercise: { select: { name: true } } },
                    orderBy: { order: "asc" },
                  },
                },
              });
              return { ...pw, sourceWorkout };
            }
            return { ...pw, sourceWorkout: null };
          }),
        ),
      })),
    );

    return NextResponse.json(enriched);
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

    // Verify all referenced workouts/templates exist
    const sourceWorkoutIds = workouts
      .map((w) => w.sourceWorkoutId)
      .filter((id): id is string => !!id);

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
            sourceWorkoutId: w.sourceWorkoutId ?? undefined,
          })),
        },
      },
      include: programIncludes,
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
