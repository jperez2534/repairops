import { describe, it, expect } from "vitest";
import { Role } from "@prisma/client";
import { hasPermission } from "@/lib/auth/rbac";

describe("RBAC", () => {
  it("grants coordinator dispatch permission", () => {
    expect(hasPermission(Role.MAINTENANCE_COORDINATOR, "work_orders:dispatch")).toBe(true);
  });

  it("denies tenant internal notes access", () => {
    expect(hasPermission(Role.TENANT, "messages:view_internal")).toBe(false);
  });

  it("grants owner approval decide permission", () => {
    expect(hasPermission(Role.OWNER, "owner_approval:decide")).toBe(true);
  });

  it("denies vendor company management", () => {
    expect(hasPermission(Role.VENDOR, "company:manage")).toBe(false);
  });
});
