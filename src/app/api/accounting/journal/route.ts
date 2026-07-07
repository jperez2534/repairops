import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/rbac";
import { postJournalEntry } from "@/lib/accounting/ledger";
import { toApiError } from "@/lib/api/errors";
import { JournalEntryType } from "@prisma/client";

const querySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  pageSize: z.coerce.number().min(1).max(100).default(25),
  type: z.nativeEnum(JournalEntryType).optional(),
  leaseId: z.string().optional(),
  propertyId: z.string().optional(),
});

const lineSchema = z.object({
  glAccountId: z.string().min(1),
  debit: z.number().nonnegative().optional(),
  credit: z.number().nonnegative().optional(),
  memo: z.string().max(300).optional(),
});

const createSchema = z.object({
  entryDate: z.string(),
  memo: z.string().max(500).optional(),
  reference: z.string().max(120).optional(),
  propertyId: z.string().optional(),
  leaseId: z.string().optional(),
  bankAccountId: z.string().optional(),
  lines: z.array(lineSchema).min(2),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requirePermission("accounting:view");
    const params = Object.fromEntries(request.nextUrl.searchParams);
    const query = querySchema.parse(params);

    const where = {
      companyId: user.companyId,
      ...(query.type && { type: query.type }),
      ...(query.leaseId && { leaseId: query.leaseId }),
      ...(query.propertyId && { propertyId: query.propertyId }),
    };

    const [entries, total] = await Promise.all([
      prisma.journalEntry.findMany({
        where,
        include: {
          lines: { include: { glAccount: { select: { code: true, name: true } } } },
        },
        orderBy: [{ entryDate: "desc" }, { createdAt: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.journalEntry.count({ where }),
    ]);

    return NextResponse.json({
      data: entries,
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    });
  } catch (error) {
    return toApiError(error, "Failed to fetch journal entries");
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("accounting:manage");
    const body = createSchema.parse(await request.json());

    const entry = await postJournalEntry(prisma, {
      companyId: user.companyId,
      entryDate: new Date(body.entryDate),
      type: JournalEntryType.MANUAL_JOURNAL,
      memo: body.memo,
      reference: body.reference,
      propertyId: body.propertyId,
      leaseId: body.leaseId,
      bankAccountId: body.bankAccountId,
      createdByUserId: user.id,
      lines: body.lines,
    });

    return NextResponse.json({ data: entry }, { status: 201 });
  } catch (error) {
    return toApiError(error, "Failed to post journal entry");
  }
}
