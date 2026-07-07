/**
 * Gemini function calling definitions for RepairOps.
 * AI may suggest these tools; backend validates before execution.
 */

export const AI_FUNCTION_SCHEMAS = {
  createWorkOrder: {
    description: "Create a draft work order from tenant intake data",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        description: { type: "string" },
        propertyId: { type: "string" },
        unitId: { type: "string" },
        tenantId: { type: "string" },
      },
      required: ["title", "description", "propertyId"],
    },
    whenToUse: "After sufficient tenant info is collected",
    humanApprovalRequired: false,
  },

  updateWorkOrderClassification: {
    description: "Update AI classification fields on a work order",
    parameters: {
      type: "object",
      properties: {
        workOrderId: { type: "string" },
        category: { type: "string" },
        urgency: { type: "string" },
        emergencyPossible: { type: "boolean" },
        confidence: { type: "number" },
      },
      required: ["workOrderId", "category", "urgency"],
    },
    whenToUse: "After triage analysis",
    humanApprovalRequired: false,
  },

  recommendVendors: {
    description: "Get top vendor recommendations for a work order",
    parameters: {
      type: "object",
      properties: {
        workOrderId: { type: "string" },
        limit: { type: "number", default: 3 },
      },
      required: ["workOrderId"],
    },
    whenToUse: "When work order is ready for dispatch",
    humanApprovalRequired: false,
  },

  draftTenantMessage: {
    description: "Draft a status update message for the tenant",
    parameters: {
      type: "object",
      properties: {
        workOrderId: { type: "string" },
        status: { type: "string" },
        nextStep: { type: "string" },
      },
      required: ["workOrderId"],
    },
    whenToUse: "When coordinator wants to notify tenant",
    humanApprovalRequired: true, // MVP: human sends
  },

  draftOwnerApprovalRequest: {
    description: "Draft owner approval email for estimate above threshold",
    parameters: {
      type: "object",
      properties: {
        workOrderId: { type: "string" },
        amount: { type: "number" },
      },
      required: ["workOrderId", "amount"],
    },
    whenToUse: "When estimate exceeds approval threshold",
    humanApprovalRequired: true,
  },

  flagEmergency: {
    description: "Flag work order as possible emergency and escalate",
    parameters: {
      type: "object",
      properties: {
        workOrderId: { type: "string" },
        reason: { type: "string" },
      },
      required: ["workOrderId", "reason"],
    },
    whenToUse: "Active leaks, electrical hazards, gas smell, no heat/AC in extreme weather",
    humanApprovalRequired: false,
  },

  requestHumanReview: {
    description: "Escalate to coordinator when AI is uncertain",
    parameters: {
      type: "object",
      properties: {
        workOrderId: { type: "string" },
        reason: { type: "string" },
      },
      required: ["workOrderId", "reason"],
    },
    whenToUse: "Low confidence, ambiguous request, or safety uncertainty",
    humanApprovalRequired: false,
  },
} as const;

/**
 * Safety rules:
 * - AI may NOT dispatch vendor (unless automationMode = AUTO_DISPATCH)
 * - AI may NOT approve owner spending
 * - AI may NOT close work orders
 * - AI may NOT send external messages without human approval in MVP
 * - AI may NOT provide repair instructions or legal conclusions
 */

export function validateFunctionCall(
  name: keyof typeof AI_FUNCTION_SCHEMAS,
  args: Record<string, unknown>,
  context: { automationMode: string; userRole?: string }
): { allowed: boolean; reason?: string } {
  const schema = AI_FUNCTION_SCHEMAS[name];
  if (!schema) return { allowed: false, reason: "Unknown function" };

  if (schema.humanApprovalRequired) {
    return { allowed: false, reason: "Requires human approval in MVP" };
  }

  if (name === "recommendVendors" && context.automationMode === "MANUAL") {
    // Still allowed as recommendation only
  }

  for (const field of schema.parameters.required ?? []) {
    if (!(field in args)) {
      return { allowed: false, reason: `Missing required field: ${field}` };
    }
  }

  return { allowed: true };
}
