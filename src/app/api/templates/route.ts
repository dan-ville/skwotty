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
          include: {
            exercise: true,
            sets: { orderBy: { setNumber: "asc" } },
          },
          orderBy: { order: "asc" },
        },
      },
      orderBy: { name: "asc" },
    })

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
        description: description || "",
        user: { connect: { id: userId } },
        exercises: {
          create: (exercises || []).map(
            (
              ex: {
                exerciseId: string
                order: number
                targetSets?: number
                targetRepsMin?: number
                targetRepsMax?: number
                targetWeight?: number
                restSeconds?: number
                supersetGroup?: string
                notes?: string
                sets?: {
                  setNumber: number
                  setType?: string
                  targetWeight?: number | null
                  targetReps?: number | null
                  targetRpe?: number | null
                }[]
              },
              index: number,
            ) => {
              const setsData =
                ex.sets && ex.sets.length > 0
                  ? ex.sets
                  : Array.from({ length: ex.targetSets ?? 3 }, (_, i) => ({
                      setNumber: i + 1,
                      setType: "working" as const,
                      targetWeight: ex.targetWeight ?? null,
                      targetReps: null,
                      targetRpe: null,
                    }))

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
              }
            },
          ),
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
    })

    return NextResponse.json(template, { status: 201 });
  } catch (error) {
    console.error("POST /api/templates error:", error);
    return NextResponse.json(
      { error: "Failed to create template" },
      { status: 500 }
    );
  }
}
