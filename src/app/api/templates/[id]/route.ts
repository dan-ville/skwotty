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

    const template = await prisma.template.findFirst({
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

    const existing = await prisma.template.findFirst({
      where: { id, userId },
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
      await prisma.templateExercise.deleteMany({
        where: { templateId: id },
      });

      updateData.exercises = {
        create: exercises.map(
          (
            ex: {
              exerciseId: string;
              order: number;
              targetSets?: number;
              targetRepsMin?: number;
              targetRepsMax?: number;
              targetWeight?: number;
              restSeconds?: number;
              supersetGroup?: string;
              notes?: string;
              sets?: {
                setNumber: number;
                setType?: string;
                targetWeight?: number | null;
                targetReps?: number | null;
                targetRpe?: number | null;
              }[];
            },
            index: number
          ) => {
            const setsData = ex.sets && ex.sets.length > 0
              ? ex.sets
              : Array.from({ length: ex.targetSets ?? 3 }, (_, i) => ({
                  setNumber: i + 1,
                  setType: "working" as const,
                  targetWeight: ex.targetWeight ?? null,
                  targetReps: null,
                  targetRpe: null,
                }));

            return {
              exercise: { connect: { id: ex.exerciseId } },
              order: ex.order ?? index,
              targetSets: ex.targetSets ?? setsData.length,
              targetRepsMin: ex.targetRepsMin ?? undefined,
              targetRepsMax: ex.targetRepsMax ?? undefined,
              targetWeight: ex.targetWeight ?? undefined,
              restSeconds: ex.restSeconds ?? undefined,
              supersetGroup: ex.supersetGroup ?? undefined,
              notes: ex.notes ?? "",
              sets: {
                create: setsData.map((s) => ({
                  setNumber: s.setNumber,
                  setType: s.setType ?? "working",
                  targetWeight: s.targetWeight ?? null,
                  targetReps: s.targetReps ?? null,
                  targetRpe: s.targetRpe ?? null,
                })),
              },
            };
          }
        ),
      };
    }

    const template = await prisma.template.update({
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
    const userId = session.user.id;
    const { id } = await params;

    const existing = await prisma.template.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Template not found" },
        { status: 404 }
      );
    }

    await prisma.template.delete({ where: { id } });

    return NextResponse.json({ message: "Template deleted" });
  } catch (error) {
    console.error("DELETE /api/templates/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete template" },
      { status: 500 }
    );
  }
}
