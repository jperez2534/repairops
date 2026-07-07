import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/rbac";
import { recordLeasePayment } from "@/lib/leases/lease-service";
import { toApiError } from "@/lib/api/errors";
import { PaymentMethod } from "@prisma/client";

const paymentSchema = z.object({
  amount: z.number().positive(),
  method: z.nativeEnum(PaymentMethod).optional(),
  receivedDate: z.string().optional(),
  reference: z.string().max(120).optional(),
  memo: z.string().max(300).optional(),
  tenantId: z.string().optional(),
  bankAccountId: z.string().optional(),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ leaseId: string }> }
) {
  try {
    const user = await requirePermission("leases:view");
    const { leaseId } = await params;

    const payments = await prisma.leasePayment.findMany({
      where: { companyId: user.companyId, leaseId },
      orderBy: { receivedDate: "desc" },
    });
    return NextResponse.json({ data: payments });
  } catch (error) {
    return toApiError(error, "Failed to fetch payments");
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ leaseId: string }> }
) {
  try {
    const user = await requirePermission("payments:record");
    const { leaseId } = await params;
    const body = paymentSchema.parse(await request.json());

    const result = await recordLeasePayment({
      companyId: user.companyId,
      leaseId,
      amount: body.amount,
      method: body.method,
      receivedDate: body.receivedDate ? new Date(body.receivedDate) : undefined,
      reference: body.reference,
      memo: body.memo,
      tenantId: body.tenantId,
      bankAccountId: body.bankAccountId,
      createdByUserId: user.id,
    });

    return NextResponse.json({ data: result }, { status: 201 });
  } catch (error) {
    return toApiError(error, "Failed to record payment");
  }
}
