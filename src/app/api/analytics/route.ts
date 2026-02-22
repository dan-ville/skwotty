import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, serverError } from "@/lib/api-helpers";
import { createAnalyticsService } from "@skwotty/core";
import { prisma } from "@/lib/db";

const analyticsService = createAnalyticsService(prisma);

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const analytics = await analyticsService.getAnalytics(session.user.id);
    return NextResponse.json(analytics);
  } catch (error) {
    return serverError("GET /api/analytics", error);
  }
}
