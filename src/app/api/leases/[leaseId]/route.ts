import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/rbac";
import { getLeaseBalance, getLeaseLedger } from "@/lib/leases/lease-service";
import { toApiError } from "@/lib/api/errors";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ leaseId: string }> }
) {
  try {
    const user = await requirePermission("leases:view");
    const { leaseId } = await params;

    const lease = await prisma.lease.findFirst({
      where: { id: leaseId, companyId: user.companyId },
      include: {
        property: true,
        unit: true,
        tenants: { include: { tenant: true } },
        recurringCharges: { include: { glAccount: { select: { code: true, name: true } } } },
        payments: { orderBy: { receivedDate: "desc" }, take: 50 },
      },
    });
    if (!lease) return NextResponse.json({ error: "Lease not found" }, { status: 404 });

    const [balance, ledger] = await Promise.all([
      getLeaseBalance(user.companyId, leaseId),
      getLeaseLedger(user.companyId, leaseId),
    ]);

    return NextResponse.json({ data: { lease, balance, ledger } });
  } catch (error) {
    return toApiError(error, "Failed to fetch lease");
  }
}
