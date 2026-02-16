import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const clients = await prisma.coachClient.findMany({
      where: { coachId: session.user.id, status: "accepted" },
      include: {
        client: { select: { id: true, name: true, email: true } },
      },
      orderBy: { acceptedAt: "desc" },
    });

    return NextResponse.json(clients);
  } catch (error) {
    console.error("GET /api/coaching/clients error:", error);
    return NextResponse.json(
      { error: "Failed to fetch clients" },
      { status: 500 }
    );
  }
}
