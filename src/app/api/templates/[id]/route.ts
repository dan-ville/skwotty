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

export async function GET(req: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;

    const template = await prisma.workout.findFirst({
      where: { id, userId: session.user.id, status: "template" },
      include: workoutIncludes,
    });

    if (!template) {
      return NextResponse.json(
        { error: "Template not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(template);
  } catch (error) {
    console.error("GET /api/templates/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to fetch template" },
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
      where: { id, userId, status: "template" },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Template not found" },
        { status: 404 }
      );
    }

    const body = await req.json();
    const { name, description, exercises } = body;

    const updateData: Record<string, unknown> = {};
    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;

    if (exercises !== undefined) {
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
          ) => {
            const setsData =
              ex.sets && ex.sets.length > 0
                ? ex.sets
                : Array.from({ length: 3 }, (_, i) => ({
                    setNumber: i + 1,
                    setType: "working" as const,
                    weight: undefined as number | null | undefined,
                    reps: undefined as number | null | undefined,
                    rpe: undefined as number | null | undefined,
                  }));

            return {
              exercise: { connect: { id: ex.exerciseId } },
              order: ex.order ?? index,
              restSeconds: ex.restSeconds ?? undefined,
              supersetGroup: ex.supersetGroup ?? undefined,
              notes: ex.notes ?? "",
              sets: {
                create: setsData.map((s) => ({
                  setNumber: s.setNumber,
                  setType: s.setType ?? "working",
                  weight: s.weight ?? undefined,
                  reps: s.reps ?? undefined,
                  rpe: s.rpe ?? undefined,
                  completed: false,
                })),
              },
            };
          },
        ),
      };
    }

    const template = await prisma.workout.update({
      where: { id },
      data: updateData,
      include: workoutIncludes,
    });

    return NextResponse.json(template);
  } catch (error) {
    console.error("PUT /api/templates/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update template" },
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
    const { id } = await params;

    const existing = await prisma.workout.findFirst({
      where: { id, userId: session.user.id, status: "template" },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Template not found" },
        { status: 404 }
      );
    }

    await prisma.workout.delete({ where: { id } });

    return NextResponse.json({ message: "Template deleted" });
  } catch (error) {
    console.error("DELETE /api/templates/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete template" },
      { status: 500 }
    );
  }
}
