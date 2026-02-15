import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category");
    const muscle = searchParams.get("muscle");
    const equipment = searchParams.get("equipment");
    const search = searchParams.get("search");

    const where: Record<string, unknown> = {
      OR: [{ userId: null }, { userId }],
    };

    if (category) {
      where.category = category;
    }

    if (equipment) {
      where.equipment = equipment;
    }

    if (search) {
      where.name = { contains: search, mode: "insensitive" };
    }

    if (muscle) {
      where.OR = [
        { userId: null, primaryMuscles: { contains: muscle, mode: "insensitive" } },
        { userId, primaryMuscles: { contains: muscle, mode: "insensitive" } },
        { userId: null, secondaryMuscles: { contains: muscle, mode: "insensitive" } },
        { userId, secondaryMuscles: { contains: muscle, mode: "insensitive" } },
      ];
    }

    const exercises = await prisma.exercise.findMany({
      where,
      orderBy: { name: "asc" },
    });

    return NextResponse.json(exercises);
  } catch (error) {
    console.error("GET /api/exercises error:", error);
    return NextResponse.json(
      { error: "Failed to fetch exercises" },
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
    const {
      name,
      category,
      primaryMuscles,
      secondaryMuscles,
      equipment,
      instructions,
      isBodyweight,
    } = body;

    if (!name || !category) {
      return NextResponse.json(
        { error: "Name and category are required" },
        { status: 400 }
      );
    }

    const exercise = await prisma.exercise.create({
      data: {
        name,
        category,
        primaryMuscles: primaryMuscles
          ? JSON.stringify(primaryMuscles)
          : JSON.stringify([]),
        secondaryMuscles: secondaryMuscles
          ? JSON.stringify(secondaryMuscles)
          : JSON.stringify([]),
        equipment: equipment || "other",
        instructions: instructions || "",
        isCustom: true,
        isBodyweight: isBodyweight || false,
        user: { connect: { id: userId } },
      },
    });

    return NextResponse.json(exercise, { status: 201 });
  } catch (error) {
    console.error("POST /api/exercises error:", error);
    return NextResponse.json(
      { error: "Failed to create exercise" },
      { status: 500 }
    );
  }
}
