import { prisma } from "@/lib/db";
import type { Prisma, JournalEntry, LeasePayment } from "@prisma/client";
import { LeaseChargeCategory, PaymentMethod } from "@prisma/client";
import {
  getSystemAccountId,
  incomeAccountKeyForCategory,
} from "@/lib/accounting/chart-of-accounts";
import { postJournalEntry, LedgerError } from "@/lib/accounting/ledger";

// ─── Pure helpers (unit-tested) ──────────────────────────────────────────────

/**
 * Prorates a monthly rent amount for a partial month based on days occupied.
 * Uses the actual number of days in the given month.
 */
export function prorateRent(
  monthlyRent: number,
  moveInDay: number,
  year: number,
  month: number // 1-12
): number {
  const daysInMonth = new Date(year, month, 0).getDate();
  const clampedDay = Math.min(Math.max(moveInDay, 1), daysInMonth);
  const daysOccupied = daysInMonth - clampedDay + 1;
  const daily = monthlyRent / daysInMonth;
  return Math.round(daily * daysOccupied * 100) / 100;
}

/**
 * Determines whether a payment is late given the due day and a grace period.
 */
export function isPaymentLate(
  dueDay: number,
  graceDays: number,
  paymentDate: Date
): boolean {
  const paymentDay = paymentDate.getDate();
  return paymentDay > dueDay + graceDays;
}

/**
 * Computes the late fee owed. Flat fee here; percentage models can extend this.
 */
export function calculateLateFee(
  flatLateFee: number,
  dueDay: number,
  graceDays: number,
  paymentDate: Date
): number {
  return isPaymentLate(dueDay, graceDays, paymentDate) ? flatLateFee : 0;
}

// ─── Ledger-posting operations ───────────────────────────────────────────────

type Client = Prisma.TransactionClient | typeof prisma;

async function loadLease(db: Client, companyId: string, leaseId: string) {
  const lease = await db.lease.findFirst({
    where: { id: leaseId, companyId },
    select: { id: true, propertyId: true, unitId: true },
  });
  if (!lease) throw new LedgerError("Lease not found for company.");
  return lease;
}

export interface PostChargeInput {
  companyId: string;
  leaseId: string;
  category: LeaseChargeCategory;
  amount: number;
  entryDate?: Date;
  memo?: string;
  /** Override the credited income/liability account; defaults by category. */
  incomeAccountId?: string;
  createdByUserId?: string;
}

/**
 * Posts a lease charge to the general ledger: debit Accounts Receivable,
 * credit the mapped income (or deposit-liability) account. Increases the
 * amount the tenant owes.
 */
export async function postLeaseCharge(
  input: PostChargeInput,
  client?: Client
): Promise<JournalEntry> {
  if (input.amount <= 0) throw new LedgerError("Charge amount must be positive.");
  const db = client ?? prisma;
  const lease = await loadLease(db, input.companyId, input.leaseId);

  const arAccountId = await getSystemAccountId(
    db,
    input.companyId,
    "accounts_receivable"
  );
  const creditAccountId =
    input.incomeAccountId ??
    (await getSystemAccountId(
      db,
      input.companyId,
      incomeAccountKeyForCategory(input.category)
    ));

  return postJournalEntry(db, {
    companyId: input.companyId,
    entryDate: input.entryDate ?? new Date(),
    type: "LEASE_CHARGE",
    memo: input.memo ?? `${input.category} charge`,
    propertyId: lease.propertyId,
    unitId: lease.unitId,
    leaseId: lease.id,
    createdByUserId: input.createdByUserId,
    lines: [
      { glAccountId: arAccountId, debit: input.amount, memo: input.memo },
      { glAccountId: creditAccountId, credit: input.amount, memo: input.memo },
    ],
  });
}

export interface RecordPaymentInput {
  companyId: string;
  leaseId: string;
  amount: number;
  method?: PaymentMethod;
  receivedDate?: Date;
  reference?: string;
  memo?: string;
  tenantId?: string;
  /** Deposit destination; when omitted funds land in Undeposited Funds. */
  bankAccountId?: string;
  createdByUserId?: string;
}

/**
 * Records a tenant payment: debit the receiving cash/bank account, credit
 * Accounts Receivable. Creates the LeasePayment record and its GL entry
 * atomically.
 */
export async function recordLeasePayment(
  input: RecordPaymentInput
): Promise<{ payment: LeasePayment; entry: JournalEntry }> {
  if (input.amount <= 0)
    throw new LedgerError("Payment amount must be positive.");

  return prisma.$transaction(async (tx) => {
    const lease = await loadLease(tx, input.companyId, input.leaseId);
    const receivedDate = input.receivedDate ?? new Date();

    const arAccountId = await getSystemAccountId(
      tx,
      input.companyId,
      "accounts_receivable"
    );

    let debitAccountId: string;
    if (input.bankAccountId) {
      const bank = await tx.bankAccount.findFirst({
        where: { id: input.bankAccountId, companyId: input.companyId },
        select: { glAccountId: true },
      });
      if (!bank) throw new LedgerError("Bank account not found for company.");
      debitAccountId = bank.glAccountId;
    } else {
      debitAccountId = await getSystemAccountId(
        tx,
        input.companyId,
        "undeposited_funds"
      );
    }

    const entry = await postJournalEntry(tx, {
      companyId: input.companyId,
      entryDate: receivedDate,
      type: "LEASE_PAYMENT",
      memo: input.memo ?? "Tenant payment",
      reference: input.reference,
      propertyId: lease.propertyId,
      unitId: lease.unitId,
      leaseId: lease.id,
      bankAccountId: input.bankAccountId ?? undefined,
      createdByUserId: input.createdByUserId,
      lines: [
        { glAccountId: debitAccountId, debit: input.amount },
        { glAccountId: arAccountId, credit: input.amount },
      ],
    });

    const payment = await tx.leasePayment.create({
      data: {
        companyId: input.companyId,
        leaseId: lease.id,
        tenantId: input.tenantId,
        amount: input.amount,
        method: input.method ?? PaymentMethod.ACH,
        receivedDate,
        reference: input.reference,
        memo: input.memo,
        bankAccountId: input.bankAccountId,
        journalEntryId: entry.id,
        createdByUserId: input.createdByUserId,
      },
    });

    return { payment, entry };
  });
}

/**
 * Returns the outstanding balance a lease's tenants owe, derived from the
 * Accounts Receivable lines tagged to the lease. Positive = tenant owes.
 */
export async function getLeaseBalance(
  companyId: string,
  leaseId: string,
  client?: Client
): Promise<number> {
  const db = client ?? prisma;
  const arAccountId = await getSystemAccountId(
    db,
    companyId,
    "accounts_receivable"
  );
  const agg = await db.journalLine.aggregate({
    _sum: { debit: true, credit: true },
    where: {
      glAccountId: arAccountId,
      journalEntry: { companyId, leaseId },
    },
  });
  const debit = Number(agg._sum.debit ?? 0);
  const credit = Number(agg._sum.credit ?? 0);
  return Math.round((debit - credit) * 100) / 100;
}

export interface LeaseLedgerRow {
  entryId: string;
  date: Date;
  type: string;
  memo: string | null;
  charge: number;
  payment: number;
  runningBalance: number;
}

/**
 * Builds a tenant-facing lease ledger with a running balance, ordered oldest
 * to newest.
 */
export async function getLeaseLedger(
  companyId: string,
  leaseId: string,
  client?: Client
): Promise<LeaseLedgerRow[]> {
  const db = client ?? prisma;
  const arAccountId = await getSystemAccountId(
    db,
    companyId,
    "accounts_receivable"
  );

  const entries = await db.journalEntry.findMany({
    where: { companyId, leaseId, lines: { some: { glAccountId: arAccountId } } },
    include: { lines: { where: { glAccountId: arAccountId } } },
    orderBy: [{ entryDate: "asc" }, { createdAt: "asc" }],
  });

  let running = 0;
  return entries.map((e) => {
    const arDebit = e.lines.reduce((s, l) => s + Number(l.debit), 0);
    const arCredit = e.lines.reduce((s, l) => s + Number(l.credit), 0);
    running = Math.round((running + arDebit - arCredit) * 100) / 100;
    return {
      entryId: e.id,
      date: e.entryDate,
      type: e.type,
      memo: e.memo,
      charge: arDebit,
      payment: arCredit,
      runningBalance: running,
    };
  });
}
