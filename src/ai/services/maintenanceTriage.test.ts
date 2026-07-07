import { describe, it, expect, vi, beforeEach } from "vitest";
import { TriageResultSchema, NEEDS_REVIEW_FALLBACK } from "@/ai/schemas";

vi.mock("@/ai/client", () => ({
  generateJsonWithRetry: vi.fn(),
}));

import { triageMaintenanceRequest } from "@/ai/services/maintenanceTriage";
import { generateJsonWithRetry } from "@/ai/client";

const mockGenerate = vi.mocked(generateJsonWithRetry);

describe("AI Triage Service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns valid structured triage result", async () => {
    const validResult = {
      summary: "Kitchen sink leak",
      category: "PLUMBING",
      urgency: "URGENT",
      trade: "plumber",
      emergencyPossible: false,
      habitabilityConcern: true,
      safetyConcern: false,
      followUpQuestions: ["Is water still flowing?"],
      tenantSafetyMessage: null,
      recommendedNextStep: "Dispatch plumber",
      confidence: 0.85,
      reasoningSummary: "Active water leak",
    };

    mockGenerate.mockResolvedValueOnce(validResult);

    const result = await triageMaintenanceRequest({
      tenantRequest: "Water under sink",
      propertyContext: "Single family home",
    });

    expect(result.summary).toBe("Kitchen sink leak");
    expect(TriageResultSchema.safeParse(result).success).toBe(true);
  });

  it("falls back to NEEDS_REVIEW on validation failure", async () => {
    mockGenerate.mockRejectedValue(new Error("Validation failed"));

    const result = await triageMaintenanceRequest({
      tenantRequest: "Something broke",
      propertyContext: "Apartment",
    });

    expect(result.urgency).toBe("NEEDS_REVIEW");
    expect(result).toEqual(NEEDS_REVIEW_FALLBACK);
  });

  it("flags emergency for electrical hazard", async () => {
    mockGenerate.mockResolvedValueOnce({
      summary: "Electrical hazard - outlet sparking",
      category: "ELECTRICAL",
      urgency: "EMERGENCY",
      trade: "electrician",
      emergencyPossible: true,
      habitabilityConcern: true,
      safetyConcern: true,
      followUpQuestions: [],
      tenantSafetyMessage: "Avoid using the outlet. If you smell burning, leave the area.",
      recommendedNextStep: "Escalate immediately",
      confidence: 0.92,
      reasoningSummary: "Active electrical hazard",
    });

    const result = await triageMaintenanceRequest({
      tenantRequest: "Outlet sparked and smells like burning",
      propertyContext: "Multifamily unit",
    });

    expect(result.emergencyPossible).toBe(true);
    expect(result.safetyConcern).toBe(true);
  });
});
