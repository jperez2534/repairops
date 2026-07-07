import { WorkOrderCategory, Vendor, VendorTrade } from "@prisma/client";

const CATEGORY_TO_TRADE: Record<WorkOrderCategory, VendorTrade[]> = {
  PLUMBING: [VendorTrade.PLUMBING],
  HVAC: [VendorTrade.HVAC],
  ELECTRICAL: [VendorTrade.ELECTRICAL],
  APPLIANCE: [VendorTrade.APPLIANCE, VendorTrade.GENERAL_HANDYMAN],
  PEST: [VendorTrade.PEST],
  LOCK_KEY: [VendorTrade.LOCK_KEY, VendorTrade.GENERAL_HANDYMAN],
  ROOF_GUTTER: [VendorTrade.ROOF_GUTTER, VendorTrade.GENERAL_HANDYMAN],
  WATER_INTRUSION: [VendorTrade.PLUMBING, VendorTrade.ROOF_GUTTER],
  STRUCTURAL: [VendorTrade.GENERAL_HANDYMAN, VendorTrade.OTHER],
  LANDSCAPING: [VendorTrade.LANDSCAPING],
  CLEANING: [VendorTrade.CLEANING],
  GENERAL_HANDYMAN: [VendorTrade.GENERAL_HANDYMAN],
  OTHER: [VendorTrade.GENERAL_HANDYMAN, VendorTrade.OTHER],
};

export interface VendorRecommendation {
  vendor: Vendor;
  score: number;
  explanation: string;
}

export interface RecommendVendorsInput {
  vendors: Vendor[];
  category: WorkOrderCategory;
  propertyZipCode: string;
  propertyId: string;
  isEmergency: boolean;
  limit?: number;
}

export function scoreVendor(
  vendor: Vendor,
  input: Omit<RecommendVendorsInput, "vendors" | "limit">
): VendorRecommendation | null {
  if (!vendor.isActive) return null;

  const matchingTrades = CATEGORY_TO_TRADE[input.category] ?? [VendorTrade.OTHER];
  const tradeMatch = vendor.trades.some((t) => matchingTrades.includes(t));
  if (!tradeMatch) return null;

  const zipMatch = vendor.serviceZipCodes.includes(input.propertyZipCode);
  if (!zipMatch) return null;

  let score = 0;
  const reasons: string[] = [];

  score += 30;
  reasons.push(`Matches ${input.category.toLowerCase()} trade`);

  score += 25;
  reasons.push(`Services zip ${input.propertyZipCode}`);

  if (vendor.preferredPropertyIds.includes(input.propertyId)) {
    score += 20;
    reasons.push("Preferred vendor for this property");
  }

  if (input.isEmergency && vendor.emergencyAvailable) {
    score += 15;
    reasons.push("Available for emergencies");
  } else if (input.isEmergency && !vendor.emergencyAvailable) {
    score -= 10;
  }

  if (vendor.avgResponseTimeHours != null) {
    const responseBonus = Math.max(0, 15 - vendor.avgResponseTimeHours);
    score += responseBonus;
    reasons.push(`Avg response: ${vendor.avgResponseTimeHours}h`);
  }

  if (vendor.rating != null) {
    score += vendor.rating * 2;
    reasons.push(`Rating: ${vendor.rating}/5`);
  }

  if (vendor.insuranceVerified) {
    score += 3;
    reasons.push("Insurance verified");
  }

  if (vendor.licenseVerified) {
    score += 3;
    reasons.push("License verified");
  }

  return {
    vendor,
    score,
    explanation: reasons.join("; "),
  };
}

export function recommendVendors(input: RecommendVendorsInput): VendorRecommendation[] {
  const limit = input.limit ?? 3;

  return input.vendors
    .map((vendor) => scoreVendor(vendor, input))
    .filter((r): r is VendorRecommendation => r !== null)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
