import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError } from "@/lib/api-helpers";
import { updateSettingsDto, createUserService, NotFoundError } from "@skwotty/core";
import { prisma } from "@/lib/db";
import { compare, hash } from "bcryptjs";

const userService = createUserService(prisma, { compare, hash });

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const settings = await userService.getSettings(session.user.id);
    return NextResponse.json(settings);
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("User");
    return serverError("GET /api/user/settings", error);
  }
}

export async function PATCH(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = updateSettingsDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const user = await userService.updateSettings(session.user.id, parsed.data);
    return NextResponse.json(user);
  } catch (error) {
    return serverError("PATCH /api/user/settings", error);
  }
}
