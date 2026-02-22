import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError } from "@/lib/api-helpers";
import { createProgramDto, createProgramService, NotFoundError, ForbiddenError } from "@skwotty/core";
import { prisma } from "@/lib/db";

const programService = createProgramService(prisma);

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const programs = await programService.list(session.user.id);
    return NextResponse.json(programs);
  } catch (error) {
    return serverError("GET /api/programs", error);
  }
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = createProgramDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const program = await programService.create(session.user.id, parsed.data);
    return NextResponse.json(program, { status: 201 });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound(error.message.replace(" not found", ""));
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return serverError("POST /api/programs", error);
  }
}
