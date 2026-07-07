import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/rbac";
import { getTrialBalance } from "@/lib/accounting/ledger";
import { toApiError } from "@/lib/api/errors";

export async function GET(request: NextRequest) {
  try {
    const user = await requirePermission("accounting:view");
    const asOfParam = request.nextUrl.searchParams.get("asOf");
    const asOf = asOfParam ? new Date(asOfParam) : undefined;

    const trialBalance = await getTrialBalance(prisma, user.companyId, asOf);
    return NextResponse.json({ data: trialBalance });
  } catch (error) {
    return toApiError(error, "Failed to compute trial balance");
  }
}
