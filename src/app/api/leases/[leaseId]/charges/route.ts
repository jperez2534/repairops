import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/rbac";
import { postLeaseCharge } from "@/lib/leases/lease-service";
import { toApiError } from "@/lib/api/errors";
import { LeaseChargeCategory } from "@prisma/client";

const chargeSchema = z.object({
  category: z.nativeEnum(LeaseChargeCategory),
  amount: z.number().positive(),
  entryDate: z.string().optional(),
  memo: z.string().max(300).optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ leaseId: string }> }
) {
  try {
    const user = await requirePermission("leases:manage");
    const { leaseId } = await params;
    const body = chargeSchema.parse(await request.json());

    const entry = await postLeaseCharge({
      companyId: user.companyId,
      leaseId,
      category: body.category,
      amount: body.amount,
      entryDate: body.entryDate ? new Date(body.entryDate) : undefined,
      memo: body.memo,
      createdByUserId: user.id,
    });

    return NextResponse.json({ data: entry }, { status: 201 });
  } catch (error) {
    return toApiError(error, "Failed to post lease charge");
  }
}
