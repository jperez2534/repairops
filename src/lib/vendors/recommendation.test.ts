import { describe, it, expect } from "vitest";
import { WorkOrderCategory, VendorTrade } from "@prisma/client";
import { recommendVendors, scoreVendor } from "@/lib/vendors/recommendation";

const mockVendors = [
  {
    id: "v1",
    companyId: "c1",
    companyName: "Austin Flow Plumbing",
    contactName: null,
    contactEmail: "a@example.com",
    contactPhone: null,
    trades: [VendorTrade.PLUMBING],
    serviceZipCodes: ["78745"],
    emergencyAvailable: true,
    preferredPropertyIds: ["prop1"],
    insuranceVerified: true,
    licenseVerified: true,
    avgResponseTimeHours: 2,
    rating: 4.8,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: "v2",
    companyId: "c1",
    companyName: "Wrong Trade HVAC",
    contactName: null,
    contactEmail: "b@example.com",
    contactPhone: null,
    trades: [VendorTrade.HVAC],
    serviceZipCodes: ["78745"],
    emergencyAvailable: false,
    preferredPropertyIds: [],
    insuranceVerified: false,
    licenseVerified: false,
    avgResponseTimeHours: 8,
    rating: 3.0,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: "v3",
    companyId: "c1",
    companyName: "Far Away Plumbing",
    contactName: null,
    contactEmail: "c@example.com",
    contactPhone: null,
    trades: [VendorTrade.PLUMBING],
    serviceZipCodes: ["90210"],
    emergencyAvailable: true,
    preferredPropertyIds: [],
    insuranceVerified: true,
    licenseVerified: true,
    avgResponseTimeHours: 1,
    rating: 5.0,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

describe("Vendor Recommendation", () => {
  it("returns vendors matching trade and zip", () => {
    const results = recommendVendors({
      vendors: mockVendors,
      category: WorkOrderCategory.PLUMBING,
      propertyZipCode: "78745",
      propertyId: "prop1",
      isEmergency: true,
    });

    expect(results).toHaveLength(1);
    expect(results[0].vendor.id).toBe("v1");
    expect(results[0].explanation).toContain("78745");
  });

  it("excludes vendors outside service area", () => {
    const result = scoreVendor(mockVendors[2], {
      category: WorkOrderCategory.PLUMBING,
      propertyZipCode: "78745",
      propertyId: "prop2",
      isEmergency: false,
    });
    expect(result).toBeNull();
  });

  it("prefers property-specific vendors", () => {
    const score1 = scoreVendor(mockVendors[0], {
      category: WorkOrderCategory.PLUMBING,
      propertyZipCode: "78745",
      propertyId: "prop1",
      isEmergency: false,
    });
    const score2 = scoreVendor(
      { ...mockVendors[0], preferredPropertyIds: [] },
      {
        category: WorkOrderCategory.PLUMBING,
        propertyZipCode: "78745",
        propertyId: "prop2",
        isEmergency: false,
      }
    );
    expect(score1!.score).toBeGreaterThan(score2!.score);
  });
});
