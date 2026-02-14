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
          include: { exercise: true },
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
            },
            index: number
          ) => ({
            exerciseId: ex.exerciseId,
            order: ex.order ?? index,
            targetSets: ex.targetSets ?? null,
            targetRepsMin: ex.targetRepsMin ?? null,
            targetRepsMax: ex.targetRepsMax ?? null,
            targetWeight: ex.targetWeight ?? null,
            restSeconds: ex.restSeconds ?? null,
            supersetGroup: ex.supersetGroup ?? null,
            notes: ex.notes ?? null,
          })
        ),
      };
    }

    const template = await prisma.template.update({
      where: { id },
      data: updateData,
      include: {
        exercises: {
          include: { exercise: true },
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
