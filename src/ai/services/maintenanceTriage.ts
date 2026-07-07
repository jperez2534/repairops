import { generateJsonWithRetry } from "@/ai/client";
import { buildTriagePrompt, TRIAGE_REPAIR_PROMPT } from "@/ai/prompts/triage";
import { buildOwnerApprovalPrompt, OWNER_APPROVAL_REPAIR_PROMPT } from "@/ai/prompts/ownerApproval";
import {
  buildTenantUpdatePrompt,
  buildTimelineSummaryPrompt,
  TENANT_UPDATE_REPAIR_PROMPT,
} from "@/ai/prompts/tenantUpdate";
import {
  TriageResultSchema,
  OwnerApprovalDraftSchema,
  TenantUpdateDraftSchema,
  TimelineSummarySchema,
  NEEDS_REVIEW_FALLBACK,
  type TriageResult,
  type OwnerApprovalDraft,
  type TenantUpdateDraft,
  type TimelineSummary,
} from "@/ai/schemas";

export interface TriageInput {
  tenantRequest: string;
  propertyContext: string;
  weatherContext?: string;
}

export async function triageMaintenanceRequest(input: TriageInput): Promise<TriageResult> {
  try {
    return await generateJsonWithRetry({
      prompt: buildTriagePrompt(input),
      repairPrompt: TRIAGE_REPAIR_PROMPT,
      validate: (data) => TriageResultSchema.parse(data),
    });
  } catch {
    return NEEDS_REVIEW_FALLBACK;
  }
}

export async function draftOwnerApprovalRequest(input: {
  propertyAddress: string;
  issueSummary: string;
  vendorName: string;
  estimateAmount: number;
  pmNotes?: string;
}): Promise<OwnerApprovalDraft> {
  try {
    return await generateJsonWithRetry({
      prompt: buildOwnerApprovalPrompt(input),
      repairPrompt: OWNER_APPROVAL_REPAIR_PROMPT,
      validate: (data) => OwnerApprovalDraftSchema.parse(data),
    });
  } catch {
    return {
      subject: `Approval needed: ${input.issueSummary}`,
      body: `We need your approval for a ${input.issueSummary} repair at ${input.propertyAddress}. Estimated cost: $${input.estimateAmount.toFixed(2)}. Vendor: ${input.vendorName}.`,
      amountSummary: `Estimated repair cost: $${input.estimateAmount.toFixed(2)}`,
      recommendation: input.pmNotes ?? "Please review and approve at your earliest convenience.",
    };
  }
}

export async function draftTenantStatusUpdate(input: {
  tenantName: string;
  workOrderSummary: string;
  status: string;
  nextStep?: string;
  isEmergency?: boolean;
}): Promise<TenantUpdateDraft> {
  try {
    return await generateJsonWithRetry({
      prompt: buildTenantUpdatePrompt(input),
      repairPrompt: TENANT_UPDATE_REPAIR_PROMPT,
      validate: (data) => TenantUpdateDraftSchema.parse(data),
    });
  } catch {
    return {
      body: `Hi ${input.tenantName}, we're working on your maintenance request (${input.workOrderSummary}). Current status: ${input.status}. We'll keep you updated.`,
      channel: "SMS",
    };
  }
}

export async function summarizeWorkOrderTimeline(input: {
  workOrderId: string;
  events: Array<{ date: string; action: string; detail?: string }>;
}): Promise<TimelineSummary> {
  try {
    return await generateJsonWithRetry({
      prompt: buildTimelineSummaryPrompt(input),
      validate: (data) => TimelineSummarySchema.parse(data),
    });
  } catch {
    return {
      summary: "Timeline summary unavailable",
      keyEvents: input.events.map((e) => ({ date: e.date, event: e.action })),
      currentStatus: "Unknown",
      nextSteps: ["Review work order manually"],
    };
  }
}
