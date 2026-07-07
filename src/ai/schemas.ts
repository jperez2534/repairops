import { z } from "zod";

export const WorkOrderCategorySchema = z.enum([
  "PLUMBING",
  "HVAC",
  "ELECTRICAL",
  "APPLIANCE",
  "PEST",
  "LOCK_KEY",
  "ROOF_GUTTER",
  "WATER_INTRUSION",
  "STRUCTURAL",
  "LANDSCAPING",
  "CLEANING",
  "GENERAL_HANDYMAN",
  "OTHER",
]);

export const WorkOrderUrgencySchema = z.enum([
  "EMERGENCY",
  "URGENT",
  "ROUTINE",
  "COSMETIC",
  "NEEDS_REVIEW",
]);

export const TriageResultSchema = z.object({
  summary: z.string(),
  category: WorkOrderCategorySchema,
  urgency: WorkOrderUrgencySchema,
  trade: z.string(),
  emergencyPossible: z.boolean(),
  habitabilityConcern: z.boolean(),
  safetyConcern: z.boolean(),
  followUpQuestions: z.array(z.string()).max(5),
  tenantSafetyMessage: z.string().nullable(),
  recommendedNextStep: z.string(),
  confidence: z.number().min(0).max(1),
  reasoningSummary: z.string(),
});

export type TriageResult = z.infer<typeof TriageResultSchema>;

export const OwnerApprovalDraftSchema = z.object({
  subject: z.string(),
  body: z.string(),
  amountSummary: z.string(),
  recommendation: z.string(),
});

export type OwnerApprovalDraft = z.infer<typeof OwnerApprovalDraftSchema>;

export const TenantUpdateDraftSchema = z.object({
  subject: z.string().optional(),
  body: z.string(),
  channel: z.enum(["SMS", "EMAIL"]).optional(),
});

export type TenantUpdateDraft = z.infer<typeof TenantUpdateDraftSchema>;

export const TimelineSummarySchema = z.object({
  summary: z.string(),
  keyEvents: z.array(
    z.object({
      date: z.string(),
      event: z.string(),
    })
  ),
  currentStatus: z.string(),
  nextSteps: z.array(z.string()),
});

export type TimelineSummary = z.infer<typeof TimelineSummarySchema>;

export const NEEDS_REVIEW_FALLBACK: TriageResult = {
  summary: "Maintenance request requires human review",
  category: "OTHER",
  urgency: "NEEDS_REVIEW",
  trade: "general",
  emergencyPossible: false,
  habitabilityConcern: false,
  safetyConcern: false,
  followUpQuestions: [],
  tenantSafetyMessage: null,
  recommendedNextStep: "Coordinator should review and classify manually",
  confidence: 0,
  reasoningSummary: "AI triage failed validation; escalated to human review",
};
