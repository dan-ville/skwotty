import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, serverError } from "@/lib/api-helpers";
import { createCoachingService } from "@skwotty/core";
import { prisma } from "@/lib/db";
import { sendCoachingInviteEmail } from "@/lib/email";

const coachingService = createCoachingService(prisma, { sendCoachingInviteEmail });

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const invites = await coachingService.listInvites(session.user.id);
    return NextResponse.json(invites);
  } catch (error) {
    return serverError("GET /api/coaching/invites", error);
  }
}
