import { WorkOrderStatus, Role } from "@prisma/client";
import { hasPermission } from "@/lib/auth/rbac";

export interface TransitionContext {
  role: Role;
  estimateAmount?: number | null;
  approvalThreshold?: number;
  emergencyOverride?: boolean;
  vendorAccepted?: boolean;
  overrideReason?: string;
  isHumanOverride?: boolean;
}

export interface TransitionResult {
  allowed: boolean;
  reason?: string;
  requiresNotification?: boolean;
  notificationType?: "tenant" | "vendor" | "owner" | "coordinator" | "emergency";
  auditAction?: string;
}

const TRANSITIONS: Record<WorkOrderStatus, WorkOrderStatus[]> = {
  NEW: ["NEEDS_TENANT_INFO", "NEEDS_REVIEW", "READY_TO_DISPATCH", "ESCALATED", "CANCELLED"],
  NEEDS_TENANT_INFO: ["NEEDS_REVIEW", "READY_TO_DISPATCH", "ESCALATED", "CANCELLED"],
  NEEDS_REVIEW: ["READY_TO_DISPATCH", "NEEDS_TENANT_INFO", "ESCALATED", "CANCELLED"],
  READY_TO_DISPATCH: ["VENDOR_ASSIGNED", "ESCALATED", "CANCELLED"],
  VENDOR_ASSIGNED: ["WAITING_VENDOR_ACCEPTANCE", "READY_TO_DISPATCH", "ESCALATED", "CANCELLED"],
  WAITING_VENDOR_ACCEPTANCE: [
    "VENDOR_ACCEPTED",
    "READY_TO_DISPATCH",
    "ESCALATED",
    "CANCELLED",
  ],
  VENDOR_ACCEPTED: ["SCHEDULED", "IN_PROGRESS", "WAITING_OWNER_APPROVAL", "ESCALATED", "CANCELLED"],
  SCHEDULED: ["IN_PROGRESS", "VENDOR_ACCEPTED", "ESCALATED", "CANCELLED"],
  IN_PROGRESS: [
    "WAITING_OWNER_APPROVAL",
    "COMPLETED_PENDING_REVIEW",
    "ESCALATED",
    "CANCELLED",
  ],
  WAITING_OWNER_APPROVAL: ["OWNER_APPROVED", "OWNER_REJECTED", "ESCALATED", "CANCELLED"],
  OWNER_APPROVED: ["IN_PROGRESS", "SCHEDULED", "COMPLETED_PENDING_REVIEW", "CANCELLED"],
  OWNER_REJECTED: ["NEEDS_REVIEW", "CANCELLED", "ESCALATED"],
  COMPLETED_PENDING_REVIEW: ["INVOICE_PENDING", "CLOSED", "IN_PROGRESS"],
  INVOICE_PENDING: ["INVOICE_REVIEW", "CLOSED"],
  INVOICE_REVIEW: ["CLOSED", "INVOICE_PENDING"],
  CLOSED: [],
  CANCELLED: [],
  ESCALATED: [
    "NEEDS_REVIEW",
    "READY_TO_DISPATCH",
    "VENDOR_ASSIGNED",
    "IN_PROGRESS",
    "CANCELLED",
  ],
};

const PERMISSION_REQUIRED: Partial<Record<WorkOrderStatus, string>> = {
  READY_TO_DISPATCH: "work_orders:dispatch",
  VENDOR_ASSIGNED: "work_orders:dispatch",
  WAITING_VENDOR_ACCEPTANCE: "work_orders:dispatch",
  WAITING_OWNER_APPROVAL: "owner_approval:request",
  OWNER_APPROVED: "owner_approval:decide",
  OWNER_REJECTED: "owner_approval:decide",
  CLOSED: "work_orders:close",
};

const NOTIFICATION_MAP: Partial<
  Record<`${WorkOrderStatus}->${WorkOrderStatus}`, TransitionResult["notificationType"]>
> = {
  "WAITING_VENDOR_ACCEPTANCE->VENDOR_ACCEPTED": "tenant",
  "VENDOR_ASSIGNED->WAITING_VENDOR_ACCEPTANCE": "vendor",
  "IN_PROGRESS->WAITING_OWNER_APPROVAL": "owner",
  "NEW->ESCALATED": "emergency",
  "NEEDS_REVIEW->ESCALATED": "emergency",
  "IN_PROGRESS->COMPLETED_PENDING_REVIEW": "tenant",
  "INVOICE_REVIEW->CLOSED": "tenant",
};

export function getAllowedTransitions(from: WorkOrderStatus): WorkOrderStatus[] {
  return TRANSITIONS[from] ?? [];
}

export function validateTransition(
  from: WorkOrderStatus,
  to: WorkOrderStatus,
  context: TransitionContext
): TransitionResult {
  // Emergency can escalate from almost any active state
  if (to === "ESCALATED" && from !== "CLOSED" && from !== "CANCELLED") {
    if (!context.isHumanOverride && !hasEmergencyEscalationPath(from)) {
      // Still allow if emergency flag context
    }
    return {
      allowed: true,
      requiresNotification: true,
      notificationType: "emergency",
      auditAction: "EMERGENCY_ESCALATED",
    };
  }

  const allowed = TRANSITIONS[from]?.includes(to);
  if (!allowed) {
    return { allowed: false, reason: `Invalid transition: ${from} -> ${to}` };
  }

  const requiredPermission = PERMISSION_REQUIRED[to];
  if (requiredPermission && !hasPermission(context.role, requiredPermission as never)) {
    if (!context.isHumanOverride) {
      return { allowed: false, reason: `Missing permission for transition to ${to}` };
    }
  }

  // Owner approval gate — high estimates require owner approval before work begins
  if (to === "IN_PROGRESS") {
    const estimate = context.estimateAmount ?? 0;
    const threshold = context.approvalThreshold ?? 500;
    const needsOwnerApproval = estimate > threshold && !context.emergencyOverride;
    const ownerApproved =
      from === "OWNER_APPROVED" || from === "WAITING_OWNER_APPROVAL";

    if (needsOwnerApproval && !ownerApproved) {
      return {
        allowed: false,
        reason: `Estimate $${estimate} exceeds approval threshold $${threshold}. Owner approval required.`,
      };
    }
  }

  if (context.isHumanOverride && !context.overrideReason?.trim()) {
    return { allowed: false, reason: "Human override requires a reason" };
  }

  const notificationType =
    NOTIFICATION_MAP[`${from}->${to}` as `${WorkOrderStatus}->${WorkOrderStatus}`];

  return {
    allowed: true,
    requiresNotification: !!notificationType,
    notificationType,
    auditAction: context.isHumanOverride ? "HUMAN_OVERRIDE" : "STATUS_CHANGED",
  };
}

function hasEmergencyEscalationPath(from: WorkOrderStatus): boolean {
  return getAllowedTransitions(from).includes("ESCALATED");
}

export function requiresOwnerApproval(
  estimateAmount: number,
  threshold: number,
  emergencyOverride: boolean
): boolean {
  return estimateAmount > threshold && !emergencyOverride;
}

export interface TransitionHooks {
  onStatusChange?: (params: {
    workOrderId: string;
    from: WorkOrderStatus;
    to: WorkOrderStatus;
    notificationType?: TransitionResult["notificationType"];
  }) => Promise<void>;
  onAudit?: (params: {
    workOrderId: string;
    from: WorkOrderStatus;
    to: WorkOrderStatus;
    auditAction: string;
    metadata?: Record<string, unknown>;
  }) => Promise<void>;
}

export async function executeTransition(
  workOrderId: string,
  from: WorkOrderStatus,
  to: WorkOrderStatus,
  context: TransitionContext,
  hooks?: TransitionHooks
): Promise<TransitionResult> {
  const result = validateTransition(from, to, context);
  if (!result.allowed) return result;

  if (hooks?.onAudit) {
    await hooks.onAudit({
      workOrderId,
      from,
      to,
      auditAction: result.auditAction ?? "STATUS_CHANGED",
      metadata: context.isHumanOverride
        ? { overrideReason: context.overrideReason }
        : undefined,
    });
  }

  if (result.requiresNotification && hooks?.onStatusChange) {
    await hooks.onStatusChange({
      workOrderId,
      from,
      to,
      notificationType: result.notificationType,
    });
  }

  return result;
}
