import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission, assertCompanyAccess } from "@/lib/auth/rbac";
import { validateTransition } from "@/lib/work-orders/state-machine";
import { createAuditLog } from "@/lib/audit/audit-service";
import { getApprovalThreshold } from "@/lib/approvals/threshold";
import { WorkOrderStatus } from "@prisma/client";

const transitionSchema = z.object({
  toStatus: z.nativeEnum(WorkOrderStatus),
  overrideReason: z.string().optional(),
  isHumanOverride: z.boolean().optional(),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ workOrderId: string }> }
) {
  try {
    const user = await requirePermission("work_orders:view");
    const { workOrderId } = await params;

    const workOrder = await prisma.workOrder.findUnique({
      where: { id: workOrderId },
      include: {
        property: { include: { owners: { include: { owner: true } } } },
        unit: true,
        tenant: true,
        assignedVendor: true,
        assignedCoordinator: true,
        attachments: true,
        approvals: { include: { owner: true }, orderBy: { createdAt: "desc" } },
        invoices: { include: { vendor: true } },
        messages: {
          where: user.role === "TENANT" ? { visibility: "TENANT_VISIBLE" } : undefined,
          orderBy: { createdAt: "asc" },
        },
        auditLogs: { orderBy: { createdAt: "desc" }, take: 50 },
      },
    });

    if (!workOrder) {
      return NextResponse.json({ error: "Work order not found" }, { status: 404 });
    }

    assertCompanyAccess(user, workOrder.companyId);

    return NextResponse.json(workOrder);
  } catch (error) {
    if (error instanceof Error && (error.name === "AuthError" || error.name === "ForbiddenError")) {
      return NextResponse.json({ error: error.message }, { status: error.name === "AuthError" ? 401 : 403 });
    }
    return NextResponse.json({ error: "Failed to fetch work order" }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ workOrderId: string }> }
) {
  try {
    const user = await requirePermission("work_orders:update");
    const { workOrderId } = await params;
    const body = transitionSchema.parse(await request.json());

    const workOrder = await prisma.workOrder.findUnique({
      where: { id: workOrderId },
    });

    if (!workOrder) {
      return NextResponse.json({ error: "Work order not found" }, { status: 404 });
    }

    assertCompanyAccess(user, workOrder.companyId);

    const threshold = await getApprovalThreshold(
      workOrder.companyId,
      workOrder.propertyId
    );

    const validation = validateTransition(workOrder.status, body.toStatus, {
      role: user.role,
      estimateAmount: workOrder.estimateAmount ? Number(workOrder.estimateAmount) : null,
      approvalThreshold: threshold.threshold,
      emergencyOverride: workOrder.emergencyOverrideUsed,
      overrideReason: body.overrideReason,
      isHumanOverride: body.isHumanOverride,
    });

    if (!validation.allowed) {
      return NextResponse.json({ error: validation.reason }, { status: 400 });
    }

    const beforeState = { status: workOrder.status };
    const updated = await prisma.workOrder.update({
      where: { id: workOrderId },
      data: {
        status: body.toStatus,
        ...(body.toStatus === WorkOrderStatus.CLOSED && { closedAt: new Date() }),
        ...(body.toStatus === WorkOrderStatus.COMPLETED_PENDING_REVIEW && {
          completedAt: new Date(),
        }),
      },
    });

    await createAuditLog({
      companyId: workOrder.companyId,
      actorType: "USER",
      actorUserId: user.id,
      action: body.isHumanOverride ? "HUMAN_OVERRIDE" : "STATUS_CHANGED",
      entityType: "WorkOrder",
      entityId: workOrderId,
      workOrderId,
      beforeState,
      afterState: { status: updated.status },
      metadata: body.overrideReason ? { overrideReason: body.overrideReason } : undefined,
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Validation failed" }, { status: 400 });
    }
    if (error instanceof Error && (error.name === "AuthError" || error.name === "ForbiddenError")) {
      return NextResponse.json({ error: error.message }, { status: error.name === "AuthError" ? 401 : 403 });
    }
    return NextResponse.json({ error: "Failed to update work order" }, { status: 500 });
  }
}
