import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, serverError } from "@/lib/api-helpers";
import * as analyticsService from "@/lib/services/analytics.service";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const records = await analyticsService.getPersonalRecords(session.user.id);
    return NextResponse.json(records);
  } catch (error) {
    return serverError("GET /api/personal-records", error);
  }
}
