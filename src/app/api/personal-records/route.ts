import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const personalRecords = await prisma.personalRecord.findMany({
      where: { userId },
      include: { exercise: true },
      orderBy: { achievedAt: "desc" },
    });

    const grouped: Record<
      string,
      {
        exerciseId: string;
        exerciseName: string;
        records: {
          id: string;
          recordType: string;
          value: number;
          achievedAt: Date | null;
        }[];
      }
    > = {};

    for (const pr of personalRecords) {
      if (!grouped[pr.exerciseId]) {
        grouped[pr.exerciseId] = {
          exerciseId: pr.exerciseId,
          exerciseName: pr.exercise.name,
          records: [],
        };
      }
      grouped[pr.exerciseId].records.push({
        id: pr.id,
        recordType: pr.recordType,
        value: pr.value,
        achievedAt: pr.achievedAt,
      });
    }

    return NextResponse.json(Object.values(grouped));
  } catch (error) {
    console.error("GET /api/personal-records error:", error);
    return NextResponse.json(
      { error: "Failed to fetch personal records" },
      { status: 500 }
    );
  }
}
