import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission, assertCompanyAccess } from "@/lib/auth/rbac";
import { sendMessage } from "@/lib/messaging/messaging-service";
import { draftTenantStatusUpdate } from "@/ai/services/maintenanceTriage";
import { prisma } from "@/lib/db";
import { MessageChannel, MessageVisibility } from "@prisma/client";

const sendSchema = z.object({
  workOrderId: z.string(),
  channel: z.enum(["SMS", "EMAIL", "IN_APP"]).default("SMS"),
  customBody: z.string().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("messages:send");
    const body = sendSchema.parse(await request.json());

    const workOrder = await prisma.workOrder.findUnique({
      where: { id: body.workOrderId },
      include: { tenant: true },
    });

    if (!workOrder) {
      return NextResponse.json({ error: "Work order not found" }, { status: 404 });
    }

    assertCompanyAccess(user, workOrder.companyId);

    const draft = body.customBody
      ? { body: body.customBody }
      : await draftTenantStatusUpdate({
          tenantName: workOrder.tenant?.name ?? "Tenant",
          workOrderSummary: workOrder.aiSummary ?? workOrder.title,
          status: workOrder.status,
          isEmergency: workOrder.emergencyFlag,
        });

    const visibility = MessageVisibility.TENANT_VISIBLE;
    const channel = body.channel as MessageChannel;

    const message = await sendMessage({
      companyId: workOrder.companyId,
      workOrderId: workOrder.id,
      channel,
      visibility,
      body: draft.body,
      recipientEmail: workOrder.tenant?.email ?? undefined,
      recipientPhone: workOrder.tenant?.phone ?? undefined,
      senderUserId: user.id,
    });

    return NextResponse.json({ message });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Validation failed" }, { status: 400 });
    }
    if (error instanceof Error && (error.name === "AuthError" || error.name === "ForbiddenError")) {
      return NextResponse.json({ error: error.message }, { status: error.name === "AuthError" ? 401 : 403 });
    }
    return NextResponse.json({ error: "Failed to send message" }, { status: 500 });
  }
}

// Webhook placeholders
export async function PUT(request: NextRequest) {
  // TODO: Implement Twilio inbound SMS webhook
  const payload = await request.json();
  console.log("[Webhook] Inbound SMS:", payload);
  return NextResponse.json({ received: true });
}
