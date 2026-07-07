export function buildTenantUpdatePrompt(input: {
  tenantName: string;
  workOrderSummary: string;
  status: string;
  nextStep?: string;
  isEmergency?: boolean;
}): string {
  return `Draft a brief, friendly tenant status update message for a maintenance work order.

Tenant: ${input.tenantName}
Issue: ${input.workOrderSummary}
Current status: ${input.status}
Next step: ${input.nextStep ?? "Our team is working on it"}
Emergency: ${input.isEmergency ? "yes" : "no"}

Return JSON:
{
  "subject": "optional email subject",
  "body": "message body — plain language, no repair instructions",
  "channel": "SMS or EMAIL"
}

Keep SMS under 320 characters if channel is SMS.
Do not provide repair instructions or legal advice.
Return only valid JSON.`;
}

export const TENANT_UPDATE_REPAIR_PROMPT = `Fix this invalid JSON to match the tenant update schema:
{{INVALID_OUTPUT}}
Return only valid JSON.`;

export function buildTimelineSummaryPrompt(input: {
  workOrderId: string;
  events: Array<{ date: string; action: string; detail?: string }>;
}): string {
  return `Summarize this maintenance work order timeline for a property manager.

Work order: ${input.workOrderId}
Events:
${input.events.map((e) => `- ${e.date}: ${e.action}${e.detail ? ` — ${e.detail}` : ""}`).join("\n")}

Return JSON:
{
  "summary": "2-3 sentence overview",
  "keyEvents": [{ "date": "ISO date", "event": "description" }],
  "currentStatus": "current state",
  "nextSteps": ["action 1", "action 2"]
}

Return only valid JSON.`;
}
