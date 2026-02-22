import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError } from "@/lib/api-helpers";
import { updateProgramDto, createProgramService, NotFoundError, ForbiddenError } from "@skwotty/core";
import { prisma } from "@/lib/db";

const programService = createProgramService(prisma);

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const { id } = await params;
    const program = await programService.getById(session.user.id, id);
    return NextResponse.json(program);
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Program");
    return serverError("GET /api/programs/[id]", error);
  }
}

export async function PUT(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = updateProgramDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const { id } = await params;
    const program = await programService.update(session.user.id, id, parsed.data);
    return NextResponse.json(program);
  } catch (error) {
    if (error instanceof NotFoundError) return notFound(error.message.replace(" not found", ""));
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return serverError("PUT /api/programs/[id]", error);
  }
}

export async function DELETE(_req: Request, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const { id } = await params;
    await programService.delete(session.user.id, id);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Program");
    return serverError("DELETE /api/programs/[id]", error);
  }
}
