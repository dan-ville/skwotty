import { NextResponse } from "next/server";
import { ZodError } from "zod";

// ── Typed errors for service layer ──

export class NotFoundError extends Error {
  constructor(resource: string) {
    super(`${resource} not found`);
    this.name = "NotFoundError";
  }
}

export class ForbiddenError extends Error {
  constructor(message = "Forbidden") {
    super(message);
    this.name = "ForbiddenError";
  }
}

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
