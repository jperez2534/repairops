import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth, assertCompanyAccess } from "@/lib/auth/rbac";
import {
  createSignedUploadUrl,
  createAttachmentRecord,
  getSignedReadUrl,
} from "@/lib/storage/storage-service";
import { createAuditLog } from "@/lib/audit/audit-service";

const uploadUrlSchema = z.object({
  companyId: z.string(),
  fileName: z.string(),
  mimeType: z.string(),
  fileSizeBytes: z.number().positive(),
  workOrderId: z.string().optional(),
});

const confirmSchema = z.object({
  companyId: z.string(),
  fileName: z.string(),
  mimeType: z.string(),
  fileSizeBytes: z.number().positive(),
  storageKey: z.string(),
  workOrderId: z.string().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();

    if (body.storageKey) {
      const data = confirmSchema.parse(body);
      assertCompanyAccess(user, data.companyId);

      const attachment = await createAttachmentRecord({
        companyId: data.companyId,
        fileName: data.fileName,
        mimeType: data.mimeType,
        fileSizeBytes: data.fileSizeBytes,
        storageKey: data.storageKey,
        workOrderId: data.workOrderId,
        uploadedByActorType: "USER",
        uploadedByActorId: user.id,
      });

      await createAuditLog({
        companyId: data.companyId,
        actorType: "USER",
        actorUserId: user.id,
        action: "ATTACHMENT_UPLOADED",
        entityType: "Attachment",
        entityId: attachment.id,
        workOrderId: data.workOrderId,
      });

      return NextResponse.json({ attachment });
    }

    const data = uploadUrlSchema.parse(body);
    assertCompanyAccess(user, data.companyId);

    const result = await createSignedUploadUrl({
      companyId: data.companyId,
      fileName: data.fileName,
      mimeType: data.mimeType,
      fileSizeBytes: data.fileSizeBytes,
      workOrderId: data.workOrderId,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Validation failed" }, { status: 400 });
    }
    if (error instanceof Error && error.message.includes("File")) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const storageKey = request.nextUrl.searchParams.get("storageKey");
    const companyId = request.nextUrl.searchParams.get("companyId");

    if (!storageKey || !companyId) {
      return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
    }

    assertCompanyAccess(user, companyId);

    const readUrl = await getSignedReadUrl(storageKey);
    return NextResponse.json({ readUrl });
  } catch (error) {
    return NextResponse.json({ error: "Failed to get read URL" }, { status: 500 });
  }
}
