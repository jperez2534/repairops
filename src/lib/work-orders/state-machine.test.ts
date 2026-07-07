import { describe, it, expect } from "vitest";
import { WorkOrderStatus, Role } from "@prisma/client";
import {
  validateTransition,
  getAllowedTransitions,
  requiresOwnerApproval,
} from "@/lib/work-orders/state-machine";

describe("Work Order State Machine", () => {
  it("allows valid transitions from NEW", () => {
    expect(getAllowedTransitions(WorkOrderStatus.NEW)).toContain(WorkOrderStatus.NEEDS_REVIEW);
    expect(getAllowedTransitions(WorkOrderStatus.NEW)).toContain(WorkOrderStatus.ESCALATED);
  });

  it("rejects invalid transitions", () => {
    const result = validateTransition(WorkOrderStatus.NEW, WorkOrderStatus.CLOSED, {
      role: Role.ADMIN,
    });
    expect(result.allowed).toBe(false);
  });

  it("allows emergency escalation from active states", () => {
    const result = validateTransition(WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.ESCALATED, {
      role: Role.MAINTENANCE_COORDINATOR,
    });
    expect(result.allowed).toBe(true);
    expect(result.notificationType).toBe("emergency");
  });

  it("requires owner approval when estimate exceeds threshold", () => {
    expect(requiresOwnerApproval(600, 500, false)).toBe(true);
    expect(requiresOwnerApproval(400, 500, false)).toBe(false);
    expect(requiresOwnerApproval(600, 500, true)).toBe(false);
  });

  it("requires override reason for human override", () => {
    const result = validateTransition(WorkOrderStatus.NEEDS_REVIEW, WorkOrderStatus.READY_TO_DISPATCH, {
      role: Role.ADMIN,
      isHumanOverride: true,
    });
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("override");
  });

  it("blocks transition to IN_PROGRESS when estimate exceeds threshold", () => {
    const blocked = validateTransition(WorkOrderStatus.VENDOR_ACCEPTED, WorkOrderStatus.IN_PROGRESS, {
      role: Role.MAINTENANCE_COORDINATOR,
      estimateAmount: 800,
      approvalThreshold: 500,
      emergencyOverride: false,
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toContain("Owner approval required");
  });
});
