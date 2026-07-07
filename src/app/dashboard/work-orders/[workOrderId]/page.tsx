import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { WorkOrderDetailCards } from "@/components/work-orders/WorkOrderDetail";
import { Button } from "@/components/ui/button";

export default async function WorkOrderDetailPage({
  params,
}: {
  params: Promise<{ workOrderId: string }>;
}) {
  const { workOrderId } = await params;

  const workOrder = await prisma.workOrder.findUnique({
    where: { id: workOrderId },
    include: {
      property: true,
      tenant: true,
      assignedVendor: true,
      approvals: { orderBy: { createdAt: "desc" }, take: 1 },
      auditLogs: {
        orderBy: { createdAt: "desc" },
        take: 30,
        include: { actorUser: { select: { name: true, role: true } } },
      },
    },
  });

  if (!workOrder) notFound();

  return (
    <div className="min-h-screen">
      <header className="border-b bg-white">
        <div className="mx-auto max-w-5xl px-4 py-4 flex items-center justify-between">
          <div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/work-orders">← Back</Link>
            </Button>
            <h1 className="text-xl font-bold mt-1">{workOrder.title}</h1>
            <p className="text-sm text-muted-foreground font-mono">{workOrder.id}</p>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        <WorkOrderDetailCards workOrder={workOrder} />
      </main>
    </div>
  );
}
