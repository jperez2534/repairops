import { AuditAction, ActorType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export interface AuditLogInput {
  companyId: string;
  actorType: ActorType;
  actorId?: string;
  actorUserId?: string;
  action: AuditAction;
  entityType: string;
  entityId: string;
  workOrderId?: string;
  beforeState?: unknown;
  afterState?: unknown;
  metadata?: unknown;
}

export async function createAuditLog(input: AuditLogInput) {
  return prisma.auditLog.create({
    data: {
      companyId: input.companyId,
      actorType: input.actorType,
      actorId: input.actorId,
      actorUserId: input.actorUserId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      workOrderId: input.workOrderId,
      beforeState: input.beforeState as Prisma.InputJsonValue | undefined,
      afterState: input.afterState as Prisma.InputJsonValue | undefined,
      metadata: input.metadata as Prisma.InputJsonValue | undefined,
    },
  });
}

export async function withAudit<T>(
  input: Omit<AuditLogInput, "beforeState" | "afterState"> & {
    getBeforeState?: () => Promise<unknown> | unknown;
    getAfterState?: (result: T) => Promise<unknown> | unknown;
  },
  fn: () => Promise<T>
): Promise<T> {
  const beforeState = input.getBeforeState ? await input.getBeforeState() : undefined;
  const result = await fn();
  const afterState = input.getAfterState ? await input.getAfterState(result) : undefined;

  await createAuditLog({
    ...input,
    beforeState,
    afterState,
  });

  return result;
}

export async function getWorkOrderAuditTrail(workOrderId: string, companyId: string) {
  return prisma.auditLog.findMany({
    where: { workOrderId, companyId },
    orderBy: { createdAt: "desc" },
    include: { actorUser: { select: { id: true, name: true, role: true } } },
  });
}
