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

    const exercise = await prisma.exercise.findFirst({
      where: {
        id,
        OR: [{ userId: null }, { userId }],
      },
    });

    if (!exercise) {
      return NextResponse.json(
        { error: "Exercise not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(exercise);
  } catch (error) {
    console.error("GET /api/exercises/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to fetch exercise" },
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

    const existing = await prisma.exercise.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Exercise not found or not owned by user" },
        { status: 404 }
      );
    }

    const body = await req.json();
    const {
      name,
      category,
      primaryMuscles,
      secondaryMuscles,
      equipment,
      instructions,
      isBodyweight,
    } = body;

    const exercise = await prisma.exercise.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(category !== undefined && { category }),
        ...(primaryMuscles !== undefined && {
          primaryMuscles: JSON.stringify(primaryMuscles),
        }),
        ...(secondaryMuscles !== undefined && {
          secondaryMuscles: JSON.stringify(secondaryMuscles),
        }),
        ...(equipment !== undefined && { equipment }),
        ...(instructions !== undefined && { instructions }),
        ...(isBodyweight !== undefined && { isBodyweight }),
      },
    });

    return NextResponse.json(exercise);
  } catch (error) {
    console.error("PUT /api/exercises/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update exercise" },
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

    const existing = await prisma.exercise.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Exercise not found or not owned by user" },
        { status: 404 }
      );
    }

    await prisma.exercise.delete({ where: { id } });

    return NextResponse.json({ message: "Exercise deleted" });
  } catch (error) {
    console.error("DELETE /api/exercises/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete exercise" },
      { status: 500 }
    );
  }
}
