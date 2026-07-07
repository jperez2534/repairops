import { AttachmentType } from "@prisma/client";
import { prisma } from "@/lib/db";

const MAX_FILE_SIZES: Record<string, number> = {
  "image/": 10 * 1024 * 1024,
  "video/": 100 * 1024 * 1024,
  "application/pdf": 20 * 1024 * 1024,
};

const ALLOWED_MIME_PREFIXES = ["image/", "video/", "application/pdf"];

export interface SignedUrlResult {
  uploadUrl: string;
  storageKey: string;
  expiresAt: Date;
}

export interface StorageClient {
  getSignedUploadUrl(key: string, contentType: string, expiresMs: number): Promise<string>;
  getSignedReadUrl(key: string, expiresMs: number): Promise<string>;
}

class MockStorageClient implements StorageClient {
  async getSignedUploadUrl(key: string, _contentType: string, _expiresMs: number) {
    return `https://storage.mock/upload/${key}?signed=true`;
  }

  async getSignedReadUrl(key: string, _expiresMs: number) {
    return `https://storage.mock/read/${key}?signed=true`;
  }
}

let storageClient: StorageClient | null = null;

function getStorageClient(): StorageClient {
  if (storageClient) return storageClient;

  // TODO: Initialize @google-cloud/storage with workload identity in production
  if (process.env.GCP_PROJECT_ID && process.env.GCS_BUCKET_NAME) {
    // Production: use GCS client
    // const { Storage } = require('@google-cloud/storage');
    // storageClient = new GcsStorageClient(new Storage(), process.env.GCS_BUCKET_NAME);
    storageClient = new MockStorageClient();
  } else {
    storageClient = new MockStorageClient();
  }

  return storageClient;
}

export function validateFileUpload(mimeType: string, fileSizeBytes: number): void {
  const allowed = ALLOWED_MIME_PREFIXES.some((prefix) => mimeType.startsWith(prefix));
  if (!allowed) {
    throw new Error(`File type not allowed: ${mimeType}`);
  }

  let maxSize = 10 * 1024 * 1024;
  for (const [prefix, size] of Object.entries(MAX_FILE_SIZES)) {
    if (mimeType.startsWith(prefix) || mimeType === prefix) {
      maxSize = size;
      break;
    }
  }

  if (fileSizeBytes > maxSize) {
    throw new Error(`File exceeds maximum size of ${maxSize / 1024 / 1024}MB`);
  }
}

export function mimeToAttachmentType(mimeType: string): AttachmentType {
  if (mimeType.startsWith("image/")) return AttachmentType.PHOTO;
  if (mimeType.startsWith("video/")) return AttachmentType.VIDEO;
  if (mimeType === "application/pdf") return AttachmentType.PDF;
  return AttachmentType.OTHER;
}

export async function createSignedUploadUrl(params: {
  companyId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  workOrderId?: string;
}): Promise<SignedUrlResult> {
  validateFileUpload(params.mimeType, params.fileSizeBytes);

  const storageKey = `${params.companyId}/${Date.now()}-${params.fileName}`;
  const bucket = process.env.GCS_BUCKET_NAME ?? "repairops-dev";
  const expiresMs = 15 * 60 * 1000;
  const expiresAt = new Date(Date.now() + expiresMs);

  const client = getStorageClient();
  const uploadUrl = await client.getSignedUploadUrl(storageKey, params.mimeType, expiresMs);

  return { uploadUrl, storageKey, expiresAt };
}

export async function createAttachmentRecord(params: {
  companyId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storageKey: string;
  workOrderId?: string;
  messageId?: string;
  invoiceId?: string;
  propertyId?: string;
  uploadedByActorType?: "USER" | "TENANT" | "VENDOR" | "SYSTEM";
  uploadedByActorId?: string;
}) {
  return prisma.attachment.create({
    data: {
      companyId: params.companyId,
      type: mimeToAttachmentType(params.mimeType),
      fileName: params.fileName,
      mimeType: params.mimeType,
      fileSizeBytes: params.fileSizeBytes,
      storageKey: params.storageKey,
      storageBucket: process.env.GCS_BUCKET_NAME,
      workOrderId: params.workOrderId,
      messageId: params.messageId,
      invoiceId: params.invoiceId,
      propertyId: params.propertyId,
      uploadedByActorType: params.uploadedByActorType,
      uploadedByActorId: params.uploadedByActorId,
    },
  });
}

export async function getSignedReadUrl(storageKey: string): Promise<string> {
  const client = getStorageClient();
  return client.getSignedReadUrl(storageKey, 60 * 60 * 1000);
}

export function setStorageClientForTests(client: StorageClient | null) {
  storageClient = client;
}
