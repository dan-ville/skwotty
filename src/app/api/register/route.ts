import { NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { prisma } from "@/lib/db";
import { registerSchema } from "@/lib/validators";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const data = registerSchema.parse(body);

    const existing = await prisma.user.findUnique({
      where: { email: data.email },
    });

    if (existing) {
      return NextResponse.json(
        { error: "Email already registered" },
        { status: 400 }
      );
    }

    const hashedPassword = await hash(data.password, 12);

    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        hashedPassword,
      },
    });

    // Auto-claim any pending coaching invites for this email
    const pendingInvites = await prisma.coachingInvite.findMany({
      where: { email: data.email, claimedAt: null },
    });

    for (const invite of pendingInvites) {
      // Create CoachClient relationship
      const existingRelation = await prisma.coachClient.findUnique({
        where: { coachId_clientId: { coachId: invite.coachId, clientId: user.id } },
      });

      if (!existingRelation) {
        await prisma.coachClient.create({
          data: {
            coachId: invite.coachId,
            clientId: user.id,
            status: "pending",
          },
        });
      }

      // Mark invite as claimed
      await prisma.coachingInvite.update({
        where: { id: invite.id },
        data: { claimedAt: new Date() },
      });
    }

    return NextResponse.json(
      { id: user.id, name: user.name, email: user.email },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof Error && error.name === "ZodError") {
      return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
