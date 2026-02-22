import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError } from "@/lib/api-helpers";
import { changePasswordDto, createUserService, NotFoundError } from "@skwotty/core";
import { prisma } from "@/lib/db";
import { compare, hash } from "bcryptjs";

const userService = createUserService(prisma, { compare, hash });

export async function PATCH(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = changePasswordDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    await userService.changePassword(session.user.id, parsed.data);
    return NextResponse.json({ message: "Password updated successfully" });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("User");
    if (error instanceof Error && error.message === "Current password is incorrect") {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return serverError("PATCH /api/user/password", error);
  }
}
