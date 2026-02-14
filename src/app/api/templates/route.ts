import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const templates = await prisma.template.findMany({
      where: { userId },
      include: {
        exercises: {
          include: { exercise: true },
          orderBy: { order: "asc" },
        },
      },
      orderBy: { name: "asc" },
    });

    return NextResponse.json(templates);
  } catch (error) {
    console.error("GET /api/templates error:", error);
    return NextResponse.json(
      { error: "Failed to fetch templates" },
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
    const { name, description, exercises } = body;

    if (!name) {
      return NextResponse.json(
        { error: "Name is required" },
        { status: 400 }
      );
    }

    const template = await prisma.template.create({
      data: {
        name,
        description: description || null,
        userId,
        exercises: {
          create: (exercises || []).map(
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
        },
      },
      include: {
        exercises: {
          include: { exercise: true },
          orderBy: { order: "asc" },
        },
      },
    });

    return NextResponse.json(template, { status: 201 });
  } catch (error) {
    console.error("POST /api/templates error:", error);
    return NextResponse.json(
      { error: "Failed to create template" },
      { status: 500 }
    );
  }
}
