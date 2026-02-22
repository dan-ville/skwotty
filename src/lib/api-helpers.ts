import { NextResponse } from "next/server";
import { ZodError } from "zod";

// Re-export error classes from core for backwards compatibility
export { NotFoundError, ForbiddenError } from "@skwotty/core";

// ── HTTP response factories ──

export function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export function validationError(error: ZodError) {
  return NextResponse.json(
    { error: "Validation failed", details: error.flatten().fieldErrors },
    { status: 400 },
  );
}

export function notFound(resource: string) {
  return NextResponse.json(
    { error: `${resource} not found` },
    { status: 404 },
  );
}

export function serverError(context: string, error: unknown) {
  console.error(`${context} error:`, error);
  return NextResponse.json(
    { error: "Internal server error" },
    { status: 500 },
  );
}
