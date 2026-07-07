import type {
  PrismaClient,
  Prisma,
  JournalEntry,
  JournalEntryType,
  GLAccountType,
} from "@prisma/client";
import { normalBalanceIsDebit } from "./chart-of-accounts";

type LedgerClient = PrismaClient | Prisma.TransactionClient;

export class LedgerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LedgerError";
  }
}

export interface JournalLineInput {
  glAccountId: string;
  /** Positive debit amount (mutually exclusive with credit). */
  debit?: number;
  /** Positive credit amount (mutually exclusive with debit). */
  credit?: number;
  memo?: string;
}

export interface PostJournalEntryInput {
  companyId: string;
  entryDate: Date;
  type?: JournalEntryType;
  memo?: string;
  reference?: string;
  propertyId?: string | null;
  unitId?: string | null;
  leaseId?: string | null;
  bankAccountId?: string | null;
  createdByUserId?: string | null;
  isReversal?: boolean;
  reversalOfEntryId?: string | null;
  lines: JournalLineInput[];
}

/** Convert a currency amount to integer cents to avoid float drift. */
function toCents(amount: number | undefined | null): number {
  return Math.round((amount ?? 0) * 100);
}

export interface BalanceCheck {
  balanced: boolean;
  totalDebitCents: number;
  totalCreditCents: number;
  differenceCents: number;
}

/**
 * Validates a set of journal lines forms a balanced double-entry transaction.
 * Throws LedgerError on structural problems; returns the balance check result.
 */
export function validateJournalLines(lines: JournalLineInput[]): BalanceCheck {
  if (!lines || lines.length < 2) {
    throw new LedgerError("A journal entry requires at least two lines.");
  }

  let totalDebitCents = 0;
  let totalCreditCents = 0;

  for (const [i, line] of lines.entries()) {
    const debit = toCents(line.debit);
    const credit = toCents(line.credit);

    if (debit < 0 || credit < 0) {
      throw new LedgerError(`Line ${i + 1}: amounts must be non-negative.`);
    }
    if (debit === 0 && credit === 0) {
      throw new LedgerError(`Line ${i + 1}: must have a debit or a credit.`);
    }
    if (debit > 0 && credit > 0) {
      throw new LedgerError(
        `Line ${i + 1}: cannot be both a debit and a credit.`
      );
    }
    if (!line.glAccountId) {
      throw new LedgerError(`Line ${i + 1}: glAccountId is required.`);
    }

    totalDebitCents += debit;
    totalCreditCents += credit;
  }

  const differenceCents = totalDebitCents - totalCreditCents;
  return {
    balanced: differenceCents === 0,
    totalDebitCents,
    totalCreditCents,
    differenceCents,
  };
}

/**
 * Posts a balanced journal entry. All GL accounts referenced are verified to
 * belong to the company. The entry and its lines are created atomically.
 */
export async function postJournalEntry(
  db: LedgerClient,
  input: PostJournalEntryInput
): Promise<JournalEntry> {
  const check = validateJournalLines(input.lines);
  if (!check.balanced) {
    throw new LedgerError(
      `Unbalanced entry: debits ${(check.totalDebitCents / 100).toFixed(
        2
      )} != credits ${(check.totalCreditCents / 100).toFixed(2)}.`
    );
  }

  const accountIds = [...new Set(input.lines.map((l) => l.glAccountId))];
  const accounts = await db.gLAccount.findMany({
    where: { id: { in: accountIds }, companyId: input.companyId },
    select: { id: true },
  });
  if (accounts.length !== accountIds.length) {
    throw new LedgerError(
      "One or more GL accounts do not exist or belong to another company."
    );
  }

  return db.journalEntry.create({
    data: {
      companyId: input.companyId,
      entryDate: input.entryDate,
      type: input.type ?? "MANUAL_JOURNAL",
      memo: input.memo,
      reference: input.reference,
      propertyId: input.propertyId ?? undefined,
      unitId: input.unitId ?? undefined,
      leaseId: input.leaseId ?? undefined,
      bankAccountId: input.bankAccountId ?? undefined,
      createdByUserId: input.createdByUserId ?? undefined,
      isReversal: input.isReversal ?? false,
      reversalOfEntryId: input.reversalOfEntryId ?? undefined,
      lines: {
        create: input.lines.map((l) => ({
          glAccountId: l.glAccountId,
          debit: l.debit ?? 0,
          credit: l.credit ?? 0,
          memo: l.memo,
        })),
      },
    },
    include: { lines: true },
  });
}

/**
 * Reverses a posted entry by creating a mirror entry with debits and credits
 * swapped. The ledger is append-only: originals are never mutated.
 */
export async function reverseJournalEntry(
  db: LedgerClient,
  companyId: string,
  entryId: string,
  reversalDate: Date,
  memo?: string
): Promise<JournalEntry> {
  const original = await db.journalEntry.findFirst({
    where: { id: entryId, companyId },
    include: { lines: true },
  });
  if (!original) {
    throw new LedgerError("Entry to reverse not found.");
  }
  if (original.reversedByEntryId) {
    throw new LedgerError("Entry has already been reversed.");
  }

  const reversal = await postJournalEntry(db, {
    companyId,
    entryDate: reversalDate,
    type: original.type,
    memo: memo ?? `Reversal of ${original.id}`,
    reference: original.reference ?? undefined,
    propertyId: original.propertyId,
    unitId: original.unitId,
    leaseId: original.leaseId,
    bankAccountId: original.bankAccountId,
    isReversal: true,
    reversalOfEntryId: original.id,
    lines: original.lines.map((l) => ({
      glAccountId: l.glAccountId,
      debit: Number(l.credit),
      credit: Number(l.debit),
    })),
  });

  await db.journalEntry.update({
    where: { id: original.id },
    data: { reversedByEntryId: reversal.id },
  });

  return reversal;
}

export interface AccountBalance {
  glAccountId: string;
  debitTotal: number;
  creditTotal: number;
  /** Signed natural balance following the account's normal balance side. */
  balance: number;
}

/**
 * Computes an account's balance from its journal lines, optionally as-of a date.
 */
export async function getAccountBalance(
  db: LedgerClient,
  companyId: string,
  glAccountId: string,
  opts?: { asOf?: Date; type?: GLAccountType }
): Promise<AccountBalance> {
  const agg = await db.journalLine.aggregate({
    _sum: { debit: true, credit: true },
    where: {
      glAccountId,
      journalEntry: {
        companyId,
        ...(opts?.asOf ? { entryDate: { lte: opts.asOf } } : {}),
      },
    },
  });

  const debitTotal = Number(agg._sum.debit ?? 0);
  const creditTotal = Number(agg._sum.credit ?? 0);

  let type = opts?.type;
  if (!type) {
    const account = await db.gLAccount.findUnique({
      where: { id: glAccountId },
      select: { type: true },
    });
    type = account?.type;
  }

  const balance =
    type && normalBalanceIsDebit(type)
      ? debitTotal - creditTotal
      : creditTotal - debitTotal;

  return { glAccountId, debitTotal, creditTotal, balance };
}

export interface TrialBalanceRow {
  glAccountId: string;
  code: string;
  name: string;
  type: GLAccountType;
  debitTotal: number;
  creditTotal: number;
  balance: number;
}

export interface TrialBalance {
  rows: TrialBalanceRow[];
  totalDebit: number;
  totalCredit: number;
  balanced: boolean;
}

/**
 * Produces a trial balance across all accounts for the company.
 */
export async function getTrialBalance(
  db: LedgerClient,
  companyId: string,
  asOf?: Date
): Promise<TrialBalance> {
  const accounts = await db.gLAccount.findMany({
    where: { companyId },
    orderBy: { code: "asc" },
    select: { id: true, code: true, name: true, type: true },
  });

  const grouped = await db.journalLine.groupBy({
    by: ["glAccountId"],
    _sum: { debit: true, credit: true },
    where: {
      journalEntry: {
        companyId,
        ...(asOf ? { entryDate: { lte: asOf } } : {}),
      },
    },
  });
  const sums = new Map(grouped.map((g) => [g.glAccountId, g._sum]));

  let totalDebit = 0;
  let totalCredit = 0;
  const rows: TrialBalanceRow[] = accounts.map((a) => {
    const s = sums.get(a.id);
    const debitTotal = Number(s?.debit ?? 0);
    const creditTotal = Number(s?.credit ?? 0);
    totalDebit += debitTotal;
    totalCredit += creditTotal;
    const balance = normalBalanceIsDebit(a.type)
      ? debitTotal - creditTotal
      : creditTotal - debitTotal;
    return {
      glAccountId: a.id,
      code: a.code,
      name: a.name,
      type: a.type,
      debitTotal,
      creditTotal,
      balance,
    };
  });

  return {
    rows,
    totalDebit,
    totalCredit,
    balanced: Math.round((totalDebit - totalCredit) * 100) === 0,
  };
}
