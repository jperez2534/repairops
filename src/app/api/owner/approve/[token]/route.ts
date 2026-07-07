import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { validateSecureToken } from "@/lib/auth/secure-token";
import { createAuditLog } from "@/lib/audit/audit-service";
import { ApprovalStatus, WorkOrderStatus } from "@prisma/client";

const decisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED", "QUESTION"]),
  question: z.string().optional(),
  response: z.string().optional(),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const validated = await validateSecureToken(token, "OWNER_APPROVAL");

  if (!validated) {
    return NextResponse.json({ error: "Invalid or expired link" }, { status: 403 });
  }

  const approval = await prisma.approval.findUnique({
    where: { id: validated.entityId },
    include: {
      workOrder: {
        include: {
          property: true,
          attachments: true,
          assignedVendor: true,
        },
      },
      owner: true,
    },
  });

  if (!approval || approval.companyId !== validated.companyId) {
    return NextResponse.json({ error: "Approval not found" }, { status: 404 });
  }

  return NextResponse.json({
    approval: {
      id: approval.id,
      status: approval.status,
      amountRequested: approval.amountRequested,
      pmRecommendation: approval.pmRecommendation,
      aiDraftMessage: approval.aiDraftMessage,
    },
    workOrder: {
      title: approval.workOrder.title,
      aiSummary: approval.workOrder.aiSummary,
      description: approval.workOrder.description,
      estimateAmount: approval.workOrder.estimateAmount,
    },
    property: approval.workOrder.property,
    vendor: approval.workOrder.assignedVendor,
    attachments: approval.workOrder.attachments,
    owner: { name: approval.owner.name },
  });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const validated = await validateSecureToken(token, "OWNER_APPROVAL");

    if (!validated) {
      return NextResponse.json({ error: "Invalid or expired link" }, { status: 403 });
    }

    const body = decisionSchema.parse(await request.json());

    const approval = await prisma.approval.findUnique({
      where: { id: validated.entityId },
      include: { workOrder: true },
    });

    if (!approval || approval.status !== ApprovalStatus.PENDING) {
      return NextResponse.json({ error: "Approval not available" }, { status: 400 });
    }

    const statusMap = {
      APPROVED: ApprovalStatus.APPROVED,
      REJECTED: ApprovalStatus.REJECTED,
      QUESTION: ApprovalStatus.QUESTION,
    } as const;

    const woStatusMap = {
      APPROVED: WorkOrderStatus.OWNER_APPROVED,
      REJECTED: WorkOrderStatus.OWNER_REJECTED,
      QUESTION: WorkOrderStatus.WAITING_OWNER_APPROVAL,
    } as const;

    const updatedApproval = await prisma.approval.update({
      where: { id: approval.id },
      data: {
        status: statusMap[body.decision],
        ownerQuestion: body.question,
        ownerResponse: body.response,
        decidedAt: new Date(),
      },
    });

    await prisma.workOrder.update({
      where: { id: approval.workOrderId },
      data: { status: woStatusMap[body.decision] },
    });

    const auditActionMap = {
      APPROVED: "OWNER_APPROVED" as const,
      REJECTED: "OWNER_REJECTED" as const,
      QUESTION: "OWNER_QUESTION" as const,
    };

    await createAuditLog({
      companyId: approval.companyId,
      actorType: "OWNER",
      actorId: approval.ownerId,
      action: auditActionMap[body.decision],
      entityType: "Approval",
      entityId: approval.id,
      workOrderId: approval.workOrderId,
      afterState: { status: updatedApproval.status },
    });

    return NextResponse.json({ approval: updatedApproval });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Validation failed" }, { status: 400 });
    }
    return NextResponse.json({ error: "Failed to process decision" }, { status: 500 });
  }
}
