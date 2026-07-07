import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { LedgerError } from "@/lib/accounting/ledger";

/**
 * Maps thrown errors to consistent HTTP JSON responses, matching the
 * AuthError / ForbiddenError convention used across the API routes.
 */
export function toApiError(error: unknown, context: string): NextResponse {
  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: "Validation failed", details: error.flatten() },
      { status: 400 }
    );
  }
  if (error instanceof LedgerError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof Error && error.name === "AuthError") {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof Error && error.name === "ForbiddenError") {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  console.error(`${context}:`, error);
  return NextResponse.json({ error: context }, { status: 500 });
}
