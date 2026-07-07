import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { triageMaintenanceRequest } from "@/ai/services/maintenanceTriage";
import { createAuditLog } from "@/lib/audit/audit-service";
import { WorkOrderStatus } from "@prisma/client";

const intakeSchema = z.object({
  tenantName: z.string().min(1),
  tenantEmail: z.string().email().optional().or(z.literal("")),
  tenantPhone: z.string().optional(),
  addressLine1: z.string().min(1),
  addressLine2: z.string().optional(),
  city: z.string().min(1),
  state: z.string().min(2).max(2),
  zipCode: z.string().min(5),
  unitNumber: z.string().optional(),
  description: z.string().min(10),
  activelyDamaging: z.boolean().default(false),
  accessNotes: z.string().optional(),
  petNotes: z.string().optional(),
  preferredTimes: z.string().optional(),
  attachmentIds: z.array(z.string()).optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ companySlug: string }> }
) {
  try {
    const { companySlug } = await params;
    const body = await request.json();
    const data = intakeSchema.parse(body);

    const company = await prisma.company.findUnique({
      where: { slug: companySlug },
      include: { settings: true },
    });

    if (!company) {
      return NextResponse.json({ error: "Company not found" }, { status: 404 });
    }

    // Find or create property by address
    let property = await prisma.property.findFirst({
      where: {
        companyId: company.id,
        addressLine1: data.addressLine1,
        zipCode: data.zipCode,
      },
      include: { units: true },
    });

    if (!property) {
      property = await prisma.property.create({
        data: {
          companyId: company.id,
          type: "SINGLE_FAMILY",
          addressLine1: data.addressLine1,
          addressLine2: data.addressLine2,
          city: data.city,
          state: data.state,
          zipCode: data.zipCode,
          units: { create: { unitNumber: data.unitNumber ?? "1" } },
        },
        include: { units: true },
      });
    }

    const unit =
      property.units.find((u) => u.unitNumber === (data.unitNumber ?? "1")) ??
      property.units[0];

    if (!unit) {
      return NextResponse.json({ error: "Unit not found" }, { status: 400 });
    }

    let tenant = await prisma.tenant.findFirst({
      where: {
        unitId: unit.id,
        OR: [
          ...(data.tenantEmail ? [{ email: data.tenantEmail }] : []),
          ...(data.tenantPhone ? [{ phone: data.tenantPhone }] : []),
        ],
      },
    });

    if (!tenant) {
      tenant = await prisma.tenant.create({
        data: {
          unitId: unit.id,
          name: data.tenantName,
          email: data.tenantEmail || null,
          phone: data.tenantPhone || null,
        },
      });
    }

    const workOrder = await prisma.workOrder.create({
      data: {
        companyId: company.id,
        propertyId: property.id,
        unitId: unit.id,
        tenantId: tenant.id,
        title: data.description.slice(0, 100),
        description: data.description,
        activelyDamaging: data.activelyDamaging,
        accessNotes: data.accessNotes,
        petNotes: data.petNotes,
        preferredTimes: data.preferredTimes,
        status: WorkOrderStatus.NEW,
      },
    });

    if (data.attachmentIds?.length) {
      await prisma.attachment.updateMany({
        where: { id: { in: data.attachmentIds }, companyId: company.id },
        data: { workOrderId: workOrder.id },
      });
    }

    await createAuditLog({
      companyId: company.id,
      actorType: "TENANT",
      actorId: tenant.id,
      action: "WORK_ORDER_CREATED",
      entityType: "WorkOrder",
      entityId: workOrder.id,
      workOrderId: workOrder.id,
      afterState: { status: workOrder.status, description: data.description },
    });

    const propertyContext = `${property.type} at ${property.addressLine1}, ${property.city}, ${property.state} ${property.zipCode}`;
    const triage = await triageMaintenanceRequest({
      tenantRequest: data.description,
      propertyContext,
      weatherContext: data.activelyDamaging ? "Tenant reports active damage" : undefined,
    });

    const nextStatus: WorkOrderStatus = triage.emergencyPossible
      ? WorkOrderStatus.ESCALATED
      : triage.followUpQuestions.length > 0
        ? WorkOrderStatus.NEEDS_TENANT_INFO
        : WorkOrderStatus.NEEDS_REVIEW;

    const updated = await prisma.workOrder.update({
      where: { id: workOrder.id },
      data: {
        aiSummary: triage.summary,
        category: triage.category,
        urgency: triage.urgency,
        trade: triage.trade,
        aiConfidence: triage.confidence,
        emergencyFlag: triage.emergencyPossible,
        habitabilityFlag: triage.habitabilityConcern,
        safetyConcern: triage.safetyConcern,
        status: nextStatus,
      },
    });

    await createAuditLog({
      companyId: company.id,
      actorType: "AI",
      action: "AI_TRIAGE_COMPLETED",
      entityType: "WorkOrder",
      entityId: workOrder.id,
      workOrderId: workOrder.id,
      afterState: triage,
      metadata: { confidence: triage.confidence },
    });

    if (triage.emergencyPossible) {
      await createAuditLog({
        companyId: company.id,
        actorType: "AI",
        action: "EMERGENCY_ESCALATED",
        entityType: "WorkOrder",
        entityId: workOrder.id,
        workOrderId: workOrder.id,
        metadata: { reason: "AI detected possible emergency" },
      });
    }

    return NextResponse.json({
      workOrderId: updated.id,
      status: updated.status,
      emergencyFlag: updated.emergencyFlag,
      triage,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Validation failed", details: error.errors }, { status: 400 });
    }
    console.error("Intake error:", error);
    return NextResponse.json({ error: "Failed to submit request" }, { status: 500 });
  }
}
