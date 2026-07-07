import { Role } from "@prisma/client";

export type Permission =
  | "work_orders:view"
  | "work_orders:create"
  | "work_orders:update"
  | "work_orders:dispatch"
  | "work_orders:close"
  | "owner_approval:request"
  | "owner_approval:decide"
  | "messages:send"
  | "messages:view_internal"
  | "vendors:manage"
  | "company:manage"
  | "reports:view"
  | "audit:view"
  | "accounting:view"
  | "accounting:manage"
  | "leases:view"
  | "leases:manage"
  | "payments:record";

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  ADMIN: [
    "work_orders:view",
    "work_orders:create",
    "work_orders:update",
    "work_orders:dispatch",
    "work_orders:close",
    "owner_approval:request",
    "messages:send",
    "messages:view_internal",
    "vendors:manage",
    "company:manage",
    "reports:view",
    "audit:view",
    "accounting:view",
    "accounting:manage",
    "leases:view",
    "leases:manage",
    "payments:record",
  ],
  OPERATIONS_MANAGER: [
    "work_orders:view",
    "work_orders:create",
    "work_orders:update",
    "work_orders:dispatch",
    "work_orders:close",
    "owner_approval:request",
    "messages:send",
    "messages:view_internal",
    "vendors:manage",
    "reports:view",
    "audit:view",
    "accounting:view",
    "accounting:manage",
    "leases:view",
    "leases:manage",
    "payments:record",
  ],
  MAINTENANCE_COORDINATOR: [
    "work_orders:view",
    "work_orders:create",
    "work_orders:update",
    "work_orders:dispatch",
    "work_orders:close",
    "owner_approval:request",
    "messages:send",
    "messages:view_internal",
    "reports:view",
    "audit:view",
  ],
  PROPERTY_MANAGER: [
    "work_orders:view",
    "work_orders:create",
    "work_orders:update",
    "owner_approval:request",
    "messages:send",
    "messages:view_internal",
    "reports:view",
    "audit:view",
    "accounting:view",
    "leases:view",
    "leases:manage",
    "payments:record",
  ],
  OWNER: [
    "work_orders:view",
    "owner_approval:decide",
    "messages:send",
    "accounting:view",
    "leases:view",
  ],
  VENDOR: ["work_orders:view", "messages:send"],
  TENANT: ["work_orders:view", "messages:send"],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function getPermissions(role: Role): Permission[] {
  return ROLE_PERMISSIONS[role] ?? [];
}

export interface AuthUser {
  id: string;
  companyId: string;
  email: string;
  name: string;
  role: Role;
}

export class AuthError extends Error {
  constructor(
    message: string,
    public statusCode: number = 401
  ) {
    super(message);
    this.name = "AuthError";
  }
}

export class ForbiddenError extends Error {
  constructor(message: string = "Forbidden") {
    super(message);
    this.name = "ForbiddenError";
  }
}

/**
 * Auth provider abstraction.
 * TODO: Wire to Clerk, Firebase Auth, or Supabase Auth in production.
 */
export async function getCurrentUser(): Promise<AuthUser | null> {
  // Dev stub: returns coordinator user from seed data when AUTH_DEV_USER_ID is set
  const devUserId = process.env.AUTH_DEV_USER_ID;
  if (process.env.NODE_ENV === "development" && devUserId) {
    const { prisma } = await import("@/lib/db");
    const user = await prisma.user.findUnique({ where: { id: devUserId } });
    if (user) {
      return {
        id: user.id,
        companyId: user.companyId,
        email: user.email,
        name: user.name,
        role: user.role,
      };
    }
  }

  // TODO: Implement real auth provider session lookup
  return null;
}

export async function requireAuth(): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AuthError("Authentication required", 401);
  }
  return user;
}

export async function requirePermission(permission: Permission): Promise<AuthUser> {
  const user = await requireAuth();
  if (!hasPermission(user.role, permission)) {
    throw new ForbiddenError(`Missing permission: ${permission}`);
  }
  return user;
}

export function assertCompanyAccess(user: AuthUser, companyId: string): void {
  if (user.companyId !== companyId) {
    throw new ForbiddenError("Cross-company access denied");
  }
}

export function canViewMessageVisibility(
  role: Role,
  visibility: "INTERNAL" | "TENANT_VISIBLE" | "OWNER_VISIBLE" | "VENDOR_VISIBLE"
): boolean {
  if (hasPermission(role, "messages:view_internal")) return true;
  if (role === Role.TENANT && visibility === "TENANT_VISIBLE") return true;
  if (role === Role.OWNER && visibility === "OWNER_VISIBLE") return true;
  if (role === Role.VENDOR && visibility === "VENDOR_VISIBLE") return true;
  return false;
}
