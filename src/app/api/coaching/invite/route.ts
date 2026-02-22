import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, serverError } from "@/lib/api-helpers";
import { inviteClientDto, createCoachingService } from "@skwotty/core";
import { prisma } from "@/lib/db";
import { sendCoachingInviteEmail } from "@/lib/email";

const coachingService = createCoachingService(prisma, { sendCoachingInviteEmail });

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = inviteClientDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const result = await coachingService.inviteClient(session.user.id, parsed.data);
    const status = "resent" in result && result.resent ? 200 : 201;
    return NextResponse.json(result, { status });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "You cannot invite yourself") {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      if (error.message === "This user is already your client") {
        return NextResponse.json({ error: error.message }, { status: 409 });
      }
    }
    return serverError("POST /api/coaching/invite", error);
  }
}
