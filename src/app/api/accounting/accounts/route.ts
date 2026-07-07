import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/rbac";
import { getTrialBalance } from "@/lib/accounting/ledger";
import { toApiError } from "@/lib/api/errors";
import { GLAccountType, GLAccountSubtype } from "@prisma/client";

const createSchema = z.object({
  code: z.string().min(1).max(20),
  name: z.string().min(1).max(120),
  type: z.nativeEnum(GLAccountType),
  subtype: z.nativeEnum(GLAccountSubtype).optional(),
  description: z.string().max(500).optional(),
  parentId: z.string().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requirePermission("accounting:view");
    const withBalances = request.nextUrl.searchParams.get("balances") === "true";

    const accounts = await prisma.gLAccount.findMany({
      where: { companyId: user.companyId },
      orderBy: { code: "asc" },
    });

    if (!withBalances) {
      return NextResponse.json({ data: accounts });
    }

    const trialBalance = await getTrialBalance(prisma, user.companyId);
    const balanceByAccount = new Map(
      trialBalance.rows.map((r) => [r.glAccountId, r.balance])
    );
    const data = accounts.map((a) => ({
      ...a,
      balance: balanceByAccount.get(a.id) ?? 0,
    }));
    return NextResponse.json({ data, trialBalance });
  } catch (error) {
    return toApiError(error, "Failed to fetch accounts");
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("accounting:manage");
    const body = createSchema.parse(await request.json());

    const account = await prisma.gLAccount.create({
      data: {
        companyId: user.companyId,
        code: body.code,
        name: body.name,
        type: body.type,
        subtype: body.subtype ?? GLAccountSubtype.OTHER,
        description: body.description,
        parentId: body.parentId,
      },
    });
    return NextResponse.json({ data: account }, { status: 201 });
  } catch (error) {
    return toApiError(error, "Failed to create account");
  }
}
