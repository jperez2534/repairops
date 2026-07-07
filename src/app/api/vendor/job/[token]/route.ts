import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { validateSecureToken } from "@/lib/auth/secure-token";
import { createAuditLog } from "@/lib/audit/audit-service";
import { WorkOrderStatus } from "@prisma/client";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const validated = await validateSecureToken(token, "VENDOR_JOB");

  if (!validated) {
    return NextResponse.json({ error: "Invalid or expired link" }, { status: 403 });
  }

  const workOrder = await prisma.workOrder.findUnique({
    where: { id: validated.entityId },
    include: {
      property: true,
      unit: true,
      attachments: true,
      assignedVendor: true,
    },
  });

  if (!workOrder || workOrder.companyId !== validated.companyId) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  return NextResponse.json({
    workOrder: {
      id: workOrder.id,
      title: workOrder.title,
      aiSummary: workOrder.aiSummary,
      description: workOrder.description,
      urgency: workOrder.urgency,
      category: workOrder.category,
      emergencyFlag: workOrder.emergencyFlag,
      accessNotes: workOrder.accessNotes,
      petNotes: workOrder.petNotes,
      preferredTimes: workOrder.preferredTimes,
      status: workOrder.status,
      scheduledAt: workOrder.scheduledAt,
    },
    property: workOrder.property,
    unit: workOrder.unit,
    attachments: workOrder.attachments,
  });
}

const vendorActionSchema = z.object({
  action: z.enum(["accept", "decline", "propose_time"]),
  proposedTime: z.string().optional(),
  note: z.string().optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const validated = await validateSecureToken(token, "VENDOR_JOB");

    if (!validated) {
      return NextResponse.json({ error: "Invalid or expired link" }, { status: 403 });
    }

    const body = vendorActionSchema.parse(await request.json());

    const workOrder = await prisma.workOrder.findUnique({
      where: { id: validated.entityId },
    });

    if (!workOrder) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    if (body.action === "accept") {
      const updated = await prisma.workOrder.update({
        where: { id: workOrder.id },
        data: {
          status: WorkOrderStatus.VENDOR_ACCEPTED,
          vendorAcceptedAt: new Date(),
        },
      });

      await createAuditLog({
        companyId: workOrder.companyId,
        actorType: "VENDOR",
        actorId: workOrder.assignedVendorId ?? undefined,
        action: "VENDOR_ACCEPTED",
        entityType: "WorkOrder",
        entityId: workOrder.id,
        workOrderId: workOrder.id,
        metadata: { note: body.note },
      });

      return NextResponse.json({ workOrder: updated });
    }

    if (body.action === "decline") {
      const updated = await prisma.workOrder.update({
        where: { id: workOrder.id },
        data: {
          status: WorkOrderStatus.READY_TO_DISPATCH,
          assignedVendorId: null,
          vendorDeclinedAt: new Date(),
        },
      });

      await createAuditLog({
        companyId: workOrder.companyId,
        actorType: "VENDOR",
        actorId: workOrder.assignedVendorId ?? undefined,
        action: "VENDOR_DECLINED",
        entityType: "WorkOrder",
        entityId: workOrder.id,
        workOrderId: workOrder.id,
        metadata: { note: body.note },
      });

      return NextResponse.json({ workOrder: updated });
    }

    if (body.action === "propose_time" && body.proposedTime) {
      const updated = await prisma.workOrder.update({
        where: { id: workOrder.id },
        data: {
          status: WorkOrderStatus.SCHEDULED,
          scheduledAt: new Date(body.proposedTime),
          vendorAcceptedAt: new Date(),
        },
      });

      await createAuditLog({
        companyId: workOrder.companyId,
        actorType: "VENDOR",
        actorId: workOrder.assignedVendorId ?? undefined,
        action: "VENDOR_ACCEPTED",
        entityType: "WorkOrder",
        entityId: workOrder.id,
        workOrderId: workOrder.id,
        metadata: { proposedTime: body.proposedTime, note: body.note },
      });

      return NextResponse.json({ workOrder: updated });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Validation failed" }, { status: 400 });
    }
    return NextResponse.json({ error: "Failed to process action" }, { status: 500 });
  }
}
