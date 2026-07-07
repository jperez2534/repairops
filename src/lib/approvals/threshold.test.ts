import { describe, it, expect } from "vitest";
import { requiresOwnerApproval } from "@/lib/approvals/threshold";

describe("Approval Threshold", () => {
  it("requires approval above threshold", () => {
    expect(requiresOwnerApproval(750, 500, false)).toBe(true);
  });

  it("skips approval below threshold", () => {
    expect(requiresOwnerApproval(400, 500, false)).toBe(false);
  });

  it("skips approval with emergency override", () => {
    expect(requiresOwnerApproval(1000, 500, true)).toBe(false);
  });
});
