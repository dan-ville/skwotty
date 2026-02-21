import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, serverError } from "@/lib/api-helpers";
import { createTemplateDto } from "@/lib/dto/template.dto";
import * as templateService from "@/lib/services/template.service";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const templates = await templateService.listTemplates(session.user.id);
    return NextResponse.json(templates);
  } catch (error) {
    return serverError("GET /api/templates", error);
  }
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = createTemplateDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const template = await templateService.createTemplate(session.user.id, parsed.data);
    return NextResponse.json(template, { status: 201 });
  } catch (error) {
    return serverError("POST /api/templates", error);
  }
}
