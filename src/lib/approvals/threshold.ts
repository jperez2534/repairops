import { prisma } from "@/lib/db";
import { Decimal } from "@prisma/client/runtime/library";

export interface ApprovalThresholdResult {
  threshold: number;
  source: "owner" | "property" | "company";
}

export async function getApprovalThreshold(
  companyId: string,
  propertyId: string,
  ownerId?: string
): Promise<ApprovalThresholdResult> {
  if (ownerId) {
    const owner = await prisma.owner.findFirst({
      where: { id: ownerId, companyId },
    });
    if (owner?.approvalThresholdOverride != null) {
      return {
        threshold: decimalToNumber(owner.approvalThresholdOverride),
        source: "owner",
      };
    }
  }

  const property = await prisma.property.findFirst({
    where: { id: propertyId, companyId },
  });
  if (property?.approvalThresholdOverride != null) {
    return {
      threshold: decimalToNumber(property.approvalThresholdOverride),
      source: "property",
    };
  }

  const settings = await prisma.companySettings.findUnique({
    where: { companyId },
  });

  return {
    threshold: settings
      ? decimalToNumber(settings.defaultApprovalThreshold)
      : parseFloat(process.env.DEFAULT_OWNER_APPROVAL_THRESHOLD ?? "500"),
    source: "company",
  };
}

export function requiresOwnerApproval(
  estimateAmount: number,
  threshold: number,
  emergencyOverride: boolean
): boolean {
  return estimateAmount > threshold && !emergencyOverride;
}

function decimalToNumber(value: Decimal | number): number {
  return typeof value === "number" ? value : value.toNumber();
}

export async function getPropertyOwner(companyId: string, propertyId: string) {
  const propertyOwner = await prisma.propertyOwner.findFirst({
    where: { propertyId, property: { companyId } },
    include: { owner: true },
    orderBy: { ownershipPercent: "desc" },
  });
  return propertyOwner?.owner ?? null;
}
