import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { inviteClientSchema } from "@/lib/validators";
import { sendCoachingInviteEmail } from "@/lib/email";

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const coachId = session.user.id;

    const body = await req.json();
    const parsed = inviteClientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0].message },
        { status: 400 }
      );
    }

    const { email } = parsed.data;

    // Get coach name for email
    const coach = await prisma.user.findUnique({
      where: { id: coachId },
      select: { name: true, email: true },
    });
    const coachName = coach?.name || coach?.email || "A coach";

    // Find the client user by email
    const clientUser = await prisma.user.findUnique({
      where: { email },
    });

    if (clientUser) {
      // User exists — create CoachClient record
      if (clientUser.id === coachId) {
        return NextResponse.json(
          { error: "You cannot invite yourself" },
          { status: 400 }
        );
      }

      const existing = await prisma.coachClient.findUnique({
        where: { coachId_clientId: { coachId, clientId: clientUser.id } },
      });

      if (existing && existing.status === "accepted") {
        return NextResponse.json(
          { error: "This user is already your client" },
          { status: 409 }
        );
      }

      // Resend email for pending invites, or create new
      if (existing && existing.status === "pending") {
        await sendCoachingInviteEmail(email, coachName, false);
        return NextResponse.json(
          { ...existing, resent: true },
          { status: 200 }
        );
      }

      const invite = await prisma.coachClient.create({
        data: {
          coachId,
          clientId: clientUser.id,
        },
        include: {
          client: { select: { id: true, name: true, email: true } },
        },
      });

      await sendCoachingInviteEmail(email, coachName, false);

      return NextResponse.json(invite, { status: 201 });
    } else {
      // User doesn't exist — check for existing invite
      const existingInvite = await prisma.coachingInvite.findFirst({
        where: { email, coachId, claimedAt: null },
      });

      if (existingInvite) {
        // Resend email for existing unclaimed invite
        await sendCoachingInviteEmail(email, coachName, true, existingInvite.token);
        return NextResponse.json(
          { id: existingInvite.id, email: existingInvite.email, type: "email_invite", resent: true },
          { status: 200 }
        );
      }

      const invite = await prisma.coachingInvite.create({
        data: {
          email,
          coachId,
        },
      });

      await sendCoachingInviteEmail(email, coachName, true, invite.token);

      return NextResponse.json(
        { id: invite.id, email: invite.email, type: "email_invite" },
        { status: 201 }
      );
    }
  } catch (error) {
    console.error("POST /api/coaching/invite error:", error);
    return NextResponse.json(
      { error: "Failed to send invite" },
      { status: 500 }
    );
  }
}
