import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission, assertCompanyAccess } from "@/lib/auth/rbac";
import { recommendVendors } from "@/lib/vendors/recommendation";
import { createAuditLog } from "@/lib/audit/audit-service";
import { createSecureToken, buildPublicUrl } from "@/lib/auth/secure-token";
import { sendMessage } from "@/lib/messaging/messaging-service";
import { WorkOrderStatus, MessageChannel, MessageVisibility } from "@prisma/client";

const dispatchSchema = z.object({
  vendorId: z.string(),
  estimateAmount: z.number().optional(),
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
      include: { property: true },
    });

    if (!workOrder) {
      return NextResponse.json({ error: "Work order not found" }, { status: 404 });
    }

    assertCompanyAccess(user, workOrder.companyId);

    const vendors = await prisma.vendor.findMany({
      where: { companyId: workOrder.companyId, isActive: true },
    });

    const recommendations = recommendVendors({
      vendors,
      category: workOrder.category,
      propertyZipCode: workOrder.property.zipCode,
      propertyId: workOrder.propertyId,
      isEmergency: workOrder.emergencyFlag,
    });

    await createAuditLog({
      companyId: workOrder.companyId,
      actorType: "SYSTEM",
      action: "VENDOR_RECOMMENDED",
      entityType: "WorkOrder",
      entityId: workOrderId,
      workOrderId,
      metadata: {
        recommendations: recommendations.map((r) => ({
          vendorId: r.vendor.id,
          score: r.score,
          explanation: r.explanation,
        })),
      },
    });

    return NextResponse.json({
      recommendations: recommendations.map((r) => ({
        vendorId: r.vendor.id,
        companyName: r.vendor.companyName,
        score: r.score,
        explanation: r.explanation,
        contactEmail: r.vendor.contactEmail,
        contactPhone: r.vendor.contactPhone,
        emergencyAvailable: r.vendor.emergencyAvailable,
        rating: r.vendor.rating,
      })),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === "AuthError" || error.name === "ForbiddenError")) {
      return NextResponse.json({ error: error.message }, { status: error.name === "AuthError" ? 401 : 403 });
    }
    return NextResponse.json({ error: "Failed to get recommendations" }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ workOrderId: string }> }
) {
  try {
    const user = await requirePermission("work_orders:dispatch");
    const { workOrderId } = await params;
    const body = dispatchSchema.parse(await request.json());

    const workOrder = await prisma.workOrder.findUnique({
      where: { id: workOrderId },
      include: { tenant: true, property: true },
    });

    if (!workOrder) {
      return NextResponse.json({ error: "Work order not found" }, { status: 404 });
    }

    assertCompanyAccess(user, workOrder.companyId);

    const vendor = await prisma.vendor.findFirst({
      where: { id: body.vendorId, companyId: workOrder.companyId, isActive: true },
    });

    if (!vendor) {
      return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
    }

    const token = await createSecureToken({
      companyId: workOrder.companyId,
      type: "VENDOR_JOB",
      entityId: workOrderId,
    });

    const jobUrl = buildPublicUrl(`/vendor/job/${token}`);

    const updated = await prisma.workOrder.update({
      where: { id: workOrderId },
      data: {
        assignedVendorId: vendor.id,
        assignedCoordinatorId: user.id,
        status: WorkOrderStatus.WAITING_VENDOR_ACCEPTANCE,
        vendorDispatchedAt: new Date(),
        ...(body.estimateAmount != null && { estimateAmount: body.estimateAmount }),
      },
    });

    await createAuditLog({
      companyId: workOrder.companyId,
      actorType: "USER",
      actorUserId: user.id,
      action: "VENDOR_DISPATCHED",
      entityType: "WorkOrder",
      entityId: workOrderId,
      workOrderId,
      afterState: { vendorId: vendor.id, status: updated.status },
      metadata: { jobUrl },
    });

    if (vendor.contactEmail) {
      await sendMessage({
        companyId: workOrder.companyId,
        workOrderId,
        channel: MessageChannel.EMAIL,
        visibility: MessageVisibility.VENDOR_VISIBLE,
        body: `New maintenance job: ${workOrder.aiSummary ?? workOrder.title}. View and respond: ${jobUrl}`,
        subject: `Maintenance Job - ${workOrder.property.addressLine1}`,
        recipientEmail: vendor.contactEmail,
        senderUserId: user.id,
      });
    }

    if (vendor.contactPhone) {
      await sendMessage({
        companyId: workOrder.companyId,
        workOrderId,
        channel: MessageChannel.SMS,
        visibility: MessageVisibility.VENDOR_VISIBLE,
        body: `RepairOps job at ${workOrder.property.addressLine1}. Respond: ${jobUrl}`,
        recipientPhone: vendor.contactPhone,
        senderUserId: user.id,
      });
    }

    return NextResponse.json({ workOrder: updated, jobUrl });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Validation failed" }, { status: 400 });
    }
    if (error instanceof Error && (error.name === "AuthError" || error.name === "ForbiddenError")) {
      return NextResponse.json({ error: error.message }, { status: error.name === "AuthError" ? 401 : 403 });
    }
    return NextResponse.json({ error: "Failed to dispatch vendor" }, { status: 500 });
  }
}
