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

    const [user, clientCount, pendingInvites] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { isCoach: true },
      }),
      prisma.coachClient.count({
        where: { clientId: userId, status: "accepted" },
      }),
      prisma.coachClient.count({
        where: { clientId: userId, status: "pending" },
      }),
    ]);

    return NextResponse.json({
      isCoach: user?.isCoach ?? false,
      isClient: clientCount > 0,
      pendingInvites,
    });
  } catch (error) {
    console.error("GET /api/user/roles error:", error);
    return NextResponse.json(
      { error: "Failed to fetch roles" },
      { status: 500 }
    );
  }
}
