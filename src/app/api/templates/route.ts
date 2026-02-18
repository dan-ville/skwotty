import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

const workoutIncludes = {
  exercises: {
    include: {
      exercise: true,
      sets: { orderBy: { setNumber: "asc" as const } },
    },
    orderBy: { order: "asc" as const },
  },
};

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const templates = await prisma.workout.findMany({
      where: { userId: session.user.id, status: "template" },
      include: workoutIncludes,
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

    const template = await prisma.workout.create({
      data: {
        name,
        description: description || "",
        status: "template",
        user: { connect: { id: userId } },
        exercises: {
          create: (exercises || []).map(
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
        },
      },
      include: workoutIncludes,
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
