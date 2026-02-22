import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, serverError } from "@/lib/api-helpers";
import { createUserService } from "@skwotty/core";
import { prisma } from "@/lib/db";
import { compare, hash } from "bcryptjs";

const userService = createUserService(prisma, { compare, hash });

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const roles = await userService.getRoles(session.user.id);
    return NextResponse.json(roles);
  } catch (error) {
    return serverError("GET /api/user/roles", error);
  }
}
