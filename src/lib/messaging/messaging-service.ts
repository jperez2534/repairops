import { MessageChannel, MessageVisibility } from "@prisma/client";
import { prisma } from "@/lib/db";
import { createAuditLog } from "@/lib/audit/audit-service";

export interface SendMessageInput {
  companyId: string;
  workOrderId: string;
  channel: MessageChannel;
  visibility: MessageVisibility;
  body: string;
  subject?: string;
  recipientEmail?: string;
  recipientPhone?: string;
  senderUserId?: string;
  direction?: "inbound" | "outbound";
}

export interface MessageProvider {
  sendSms(to: string, body: string): Promise<{ externalId?: string }>;
  sendEmail(to: string, subject: string, body: string): Promise<{ externalId?: string }>;
}

export class ConsoleProvider implements MessageProvider {
  async sendSms(to: string, body: string) {
    console.log(`[SMS -> ${to}] ${body}`);
    return { externalId: `console-sms-${Date.now()}` };
  }

  async sendEmail(to: string, subject: string, body: string) {
    console.log(`[EMAIL -> ${to}] ${subject}: ${body}`);
    return { externalId: `console-email-${Date.now()}` };
  }
}

export class TwilioSmsProvider implements MessageProvider {
  // TODO: Wire Twilio SDK with credentials from Secret Manager
  async sendSms(to: string, body: string) {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const from = process.env.TWILIO_FROM_NUMBER;

    if (!accountSid || !authToken || !from) {
      throw new Error("Twilio credentials not configured");
    }

    // TODO: Implement actual Twilio API call
    console.log(`[Twilio SMS -> ${to}] ${body}`);
    return { externalId: `twilio-${Date.now()}` };
  }

  async sendEmail(_to: string, _subject: string, _body: string): Promise<{ externalId?: string }> {
    throw new Error("Twilio provider does not support email");
  }
}

export class EmailProvider implements MessageProvider {
  // TODO: Wire SendGrid or Postmark with EMAIL_PROVIDER_API_KEY
  async sendSms(_to: string, _body: string): Promise<{ externalId?: string }> {
    throw new Error("Email provider does not support SMS");
  }

  async sendEmail(to: string, subject: string, body: string) {
    const apiKey = process.env.EMAIL_PROVIDER_API_KEY;
    if (!apiKey) {
      throw new Error("Email provider API key not configured");
    }

    // TODO: Implement actual SendGrid/Postmark API call
    console.log(`[Email -> ${to}] ${subject}: ${body}`);
    return { externalId: `email-${Date.now()}` };
  }
}

function getProvider(): MessageProvider {
  if (process.env.ENABLE_REAL_MESSAGING === "true") {
    return new TwilioSmsProvider();
  }
  return new ConsoleProvider();
}

export async function sendMessage(input: SendMessageInput) {
  const message = await prisma.message.create({
    data: {
      companyId: input.companyId,
      workOrderId: input.workOrderId,
      channel: input.channel,
      visibility: input.visibility,
      direction: input.direction ?? "outbound",
      subject: input.subject,
      body: input.body,
      recipientEmail: input.recipientEmail,
      recipientPhone: input.recipientPhone,
      senderUserId: input.senderUserId,
      sendStatus: "pending",
    },
  });

  try {
    const provider = getProvider();
    let externalId: string | undefined;

    if (input.channel === MessageChannel.SMS && input.recipientPhone) {
      const result = await provider.sendSms(input.recipientPhone, input.body);
      externalId = result.externalId;
    } else if (input.channel === MessageChannel.EMAIL && input.recipientEmail) {
      const emailProvider =
        process.env.ENABLE_REAL_MESSAGING === "true"
          ? new EmailProvider()
          : new ConsoleProvider();
      const result = await emailProvider.sendEmail(
        input.recipientEmail,
        input.subject ?? "RepairOps Update",
        input.body
      );
      externalId = result.externalId;
    } else if (input.channel === MessageChannel.IN_APP || input.channel === MessageChannel.SYSTEM) {
      externalId = `internal-${message.id}`;
    }

    await prisma.message.update({
      where: { id: message.id },
      data: {
        sendStatus: "sent",
        externalId,
        sentAt: new Date(),
      },
    });

    if (input.visibility !== "INTERNAL") {
      await createAuditLog({
        companyId: input.companyId,
        actorType: input.senderUserId ? "USER" : "SYSTEM",
        actorUserId: input.senderUserId,
        action: "TENANT_MESSAGE_SENT",
        entityType: "Message",
        entityId: message.id,
        workOrderId: input.workOrderId,
        metadata: { channel: input.channel, visibility: input.visibility },
      });
    }

    return { ...message, sendStatus: "sent" as const };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Send failed";
    await prisma.message.update({
      where: { id: message.id },
      data: { sendStatus: "failed", sendError: errorMessage },
    });
    throw error;
  }
}
