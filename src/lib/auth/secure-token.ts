import { randomBytes } from "crypto";
import { SecureTokenType } from "@prisma/client";
import { prisma } from "@/lib/db";

const TOKEN_BYTES = 32;
const DEFAULT_EXPIRY_HOURS: Record<SecureTokenType, number> = {
  TENANT_INTAKE: 24 * 7,
  VENDOR_JOB: 72,
  OWNER_APPROVAL: 168,
};

export async function createSecureToken(params: {
  companyId: string;
  type: SecureTokenType;
  entityId: string;
  expiryHours?: number;
}): Promise<string> {
  const token = randomBytes(TOKEN_BYTES).toString("hex");
  const hours = params.expiryHours ?? DEFAULT_EXPIRY_HOURS[params.type];
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);

  await prisma.secureToken.create({
    data: {
      companyId: params.companyId,
      token,
      type: params.type,
      entityId: params.entityId,
      expiresAt,
    },
  });

  return token;
}

export async function validateSecureToken(
  token: string,
  expectedType: SecureTokenType
): Promise<{ companyId: string; entityId: string } | null> {
  const record = await prisma.secureToken.findUnique({ where: { token } });

  if (!record) return null;
  if (record.type !== expectedType) return null;
  if (record.revokedAt) return null;
  if (record.expiresAt < new Date()) return null;

  return { companyId: record.companyId, entityId: record.entityId };
}

export async function revokeSecureToken(token: string): Promise<void> {
  await prisma.secureToken.updateMany({
    where: { token },
    data: { revokedAt: new Date() },
  });
}

export function buildPublicUrl(path: string): string {
  const base = process.env.APP_BASE_URL ?? "http://localhost:3000";
  return `${base.replace(/\/$/, "")}${path}`;
}
