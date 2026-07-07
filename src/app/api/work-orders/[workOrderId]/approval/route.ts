import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission, assertCompanyAccess } from "@/lib/auth/rbac";
import { getApprovalThreshold, getPropertyOwner, requiresOwnerApproval } from "@/lib/approvals/threshold";
import { draftOwnerApprovalRequest } from "@/ai/services/maintenanceTriage";
import { createAuditLog } from "@/lib/audit/audit-service";
import { createSecureToken, buildPublicUrl } from "@/lib/auth/secure-token";
import { sendMessage } from "@/lib/messaging/messaging-service";
import { WorkOrderStatus, MessageChannel, MessageVisibility } from "@prisma/client";

const approvalRequestSchema = z.object({
  amount: z.number().positive(),
  pmRecommendation: z.string().optional(),
  customMessage: z.string().optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ workOrderId: string }> }
) {
  try {
    const user = await requirePermission("owner_approval:request");
    const { workOrderId } = await params;
    const body = approvalRequestSchema.parse(await request.json());

    const workOrder = await prisma.workOrder.findUnique({
      where: { id: workOrderId },
      include: { property: true, assignedVendor: true },
    });

    if (!workOrder) {
      return NextResponse.json({ error: "Work order not found" }, { status: 404 });
    }

    assertCompanyAccess(user, workOrder.companyId);

    const owner = await getPropertyOwner(workOrder.companyId, workOrder.propertyId);
    if (!owner) {
      return NextResponse.json({ error: "No owner found for property" }, { status: 400 });
    }

    const threshold = await getApprovalThreshold(
      workOrder.companyId,
      workOrder.propertyId,
      owner.id
    );

    if (!requiresOwnerApproval(body.amount, threshold.threshold, workOrder.emergencyOverrideUsed)) {
      return NextResponse.json({
        error: `Amount $${body.amount} is below threshold $${threshold.threshold}`,
      }, { status: 400 });
    }

    const aiDraft = await draftOwnerApprovalRequest({
      propertyAddress: `${workOrder.property.addressLine1}, ${workOrder.property.city}`,
      issueSummary: workOrder.aiSummary ?? workOrder.title,
      vendorName: workOrder.assignedVendor?.companyName ?? "TBD",
      estimateAmount: body.amount,
      pmNotes: body.pmRecommendation,
    });

    const approval = await prisma.approval.create({
      data: {
        companyId: workOrder.companyId,
        workOrderId,
        ownerId: owner.id,
        amountRequested: body.amount,
        pmRecommendation: body.pmRecommendation,
        aiDraftMessage: body.customMessage ?? aiDraft.body,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    const token = await createSecureToken({
      companyId: workOrder.companyId,
      type: "OWNER_APPROVAL",
      entityId: approval.id,
    });

    const approvalUrl = buildPublicUrl(`/owner/approve/${token}`);

    await prisma.workOrder.update({
      where: { id: workOrderId },
      data: { status: WorkOrderStatus.WAITING_OWNER_APPROVAL, estimateAmount: body.amount },
    });

    await createAuditLog({
      companyId: workOrder.companyId,
      actorType: "USER",
      actorUserId: user.id,
      action: "OWNER_APPROVAL_REQUESTED",
      entityType: "Approval",
      entityId: approval.id,
      workOrderId,
      metadata: { amount: body.amount, approvalUrl },
    });

    await sendMessage({
      companyId: workOrder.companyId,
      workOrderId,
      channel: MessageChannel.EMAIL,
      visibility: MessageVisibility.OWNER_VISIBLE,
      subject: aiDraft.subject,
      body: `${body.customMessage ?? aiDraft.body}\n\nReview and respond: ${approvalUrl}`,
      recipientEmail: owner.email,
      senderUserId: user.id,
    });

    return NextResponse.json({ approval, approvalUrl });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Validation failed" }, { status: 400 });
    }
    if (error instanceof Error && (error.name === "AuthError" || error.name === "ForbiddenError")) {
      return NextResponse.json({ error: error.message }, { status: error.name === "AuthError" ? 401 : 403 });
    }
    return NextResponse.json({ error: "Failed to request approval" }, { status: 500 });
  }
}
