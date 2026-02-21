import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, serverError } from "@/lib/api-helpers";
import * as userService from "@/lib/services/user.service";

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
