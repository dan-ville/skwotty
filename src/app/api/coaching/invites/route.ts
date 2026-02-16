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

    // Get invites where user is coach (sent) or client (received)
    const [sent, received, emailInvites] = await Promise.all([
      prisma.coachClient.findMany({
        where: { coachId: userId, status: "pending" },
        include: {
          client: { select: { id: true, name: true, email: true } },
        },
        orderBy: { invitedAt: "desc" },
      }),
      prisma.coachClient.findMany({
        where: { clientId: userId, status: "pending" },
        include: {
          coach: { select: { id: true, name: true, email: true } },
        },
        orderBy: { invitedAt: "desc" },
      }),
      prisma.coachingInvite.findMany({
        where: { coachId: userId, claimedAt: null },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    // Merge email invites into sent array so coaches see all pending invites
    const emailInvitesAsSent = emailInvites.map((inv) => ({
      id: inv.id,
      status: "pending",
      invitedAt: inv.createdAt.toISOString(),
      type: "email_invite" as const,
      client: { id: "", name: null, email: inv.email },
    }));

    return NextResponse.json({
      sent: [...sent, ...emailInvitesAsSent],
      received,
    });
  } catch (error) {
    console.error("GET /api/coaching/invites error:", error);
    return NextResponse.json(
      { error: "Failed to fetch invites" },
      { status: 500 }
    );
  }
}
