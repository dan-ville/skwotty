import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, notFound, serverError } from "@/lib/api-helpers";
import { createCoachingService, NotFoundError } from "@skwotty/core";
import { prisma } from "@/lib/db";
import { sendCoachingInviteEmail } from "@/lib/email";

const coachingService = createCoachingService(prisma, { sendCoachingInviteEmail });

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const { id } = await params;
    const result = await coachingService.declineInvite(session.user.id, id);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Invite");
    if (error instanceof Error && error.message === "Invite already responded to") {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return serverError("POST /api/coaching/invites/[id]/decline", error);
  }
}
