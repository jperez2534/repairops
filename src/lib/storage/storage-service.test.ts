import { describe, it, expect, beforeEach } from "vitest";
import {
  validateFileUpload,
  setStorageClientForTests,
  type StorageClient,
} from "@/lib/storage/storage-service";

class TestStorageClient implements StorageClient {
  async getSignedUploadUrl(key: string) {
    return `https://test.upload/${key}`;
  }
  async getSignedReadUrl(key: string) {
    return `https://test.read/${key}`;
  }
}

describe("Storage Service", () => {
  beforeEach(() => {
    setStorageClientForTests(new TestStorageClient());
  });

  it("validates allowed image types", () => {
    expect(() => validateFileUpload("image/jpeg", 1024)).not.toThrow();
  });

  it("rejects disallowed file types", () => {
    expect(() => validateFileUpload("application/exe", 1024)).toThrow("not allowed");
  });

  it("rejects oversized files", () => {
    expect(() => validateFileUpload("image/jpeg", 15 * 1024 * 1024)).toThrow("exceeds maximum");
  });
});
