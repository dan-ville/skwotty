import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError, NotFoundError } from "@/lib/api-helpers";
import { updateTemplateDto } from "@/lib/dto/template.dto";
import * as templateService from "@/lib/services/template.service";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const { id } = await params;
    const template = await templateService.getTemplate(session.user.id, id);
    return NextResponse.json(template);
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Template");
    return serverError("GET /api/templates/[id]", error);
  }
}

export async function PUT(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = updateTemplateDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const { id } = await params;
    const template = await templateService.updateTemplate(session.user.id, id, parsed.data);
    return NextResponse.json(template);
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Template");
    return serverError("PUT /api/templates/[id]", error);
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const { id } = await params;
    await templateService.deleteTemplate(session.user.id, id);
    return NextResponse.json({ message: "Template deleted" });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Template");
    return serverError("DELETE /api/templates/[id]", error);
  }
}
