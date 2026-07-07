import { describe, it, expect } from "vitest";
import { validateJournalLines, LedgerError } from "@/lib/accounting/ledger";
import {
  normalBalanceIsDebit,
  incomeAccountKeyForCategory,
} from "@/lib/accounting/chart-of-accounts";
import { GLAccountType } from "@prisma/client";

describe("validateJournalLines", () => {
  it("accepts a balanced two-line entry", () => {
    const result = validateJournalLines([
      { glAccountId: "ar", debit: 1200 },
      { glAccountId: "income", credit: 1200 },
    ]);
    expect(result.balanced).toBe(true);
    expect(result.totalDebitCents).toBe(120000);
    expect(result.totalCreditCents).toBe(120000);
    expect(result.differenceCents).toBe(0);
  });

  it("detects an unbalanced entry", () => {
    const result = validateJournalLines([
      { glAccountId: "ar", debit: 1200 },
      { glAccountId: "income", credit: 1000 },
    ]);
    expect(result.balanced).toBe(false);
    expect(result.differenceCents).toBe(20000);
  });

  it("handles fractional cents without float drift", () => {
    const result = validateJournalLines([
      { glAccountId: "a", debit: 0.1 },
      { glAccountId: "b", debit: 0.2 },
      { glAccountId: "c", credit: 0.3 },
    ]);
    expect(result.balanced).toBe(true);
  });

  it("rejects entries with fewer than two lines", () => {
    expect(() => validateJournalLines([{ glAccountId: "a", debit: 5 }])).toThrow(
      LedgerError
    );
  });

  it("rejects a line that is both debit and credit", () => {
    expect(() =>
      validateJournalLines([
        { glAccountId: "a", debit: 5, credit: 5 },
        { glAccountId: "b", credit: 5 },
      ])
    ).toThrow(LedgerError);
  });

  it("rejects a line with neither debit nor credit", () => {
    expect(() =>
      validateJournalLines([
        { glAccountId: "a" },
        { glAccountId: "b", credit: 5 },
      ])
    ).toThrow(LedgerError);
  });

  it("rejects negative amounts", () => {
    expect(() =>
      validateJournalLines([
        { glAccountId: "a", debit: -5 },
        { glAccountId: "b", credit: -5 },
      ])
    ).toThrow(LedgerError);
  });

  it("rejects a line without a GL account", () => {
    expect(() =>
      validateJournalLines([
        { glAccountId: "", debit: 5 },
        { glAccountId: "b", credit: 5 },
      ])
    ).toThrow(LedgerError);
  });
});

describe("normalBalanceIsDebit", () => {
  it("assets and expenses are debit-normal", () => {
    expect(normalBalanceIsDebit(GLAccountType.ASSET)).toBe(true);
    expect(normalBalanceIsDebit(GLAccountType.EXPENSE)).toBe(true);
  });

  it("liabilities, equity, and income are credit-normal", () => {
    expect(normalBalanceIsDebit(GLAccountType.LIABILITY)).toBe(false);
    expect(normalBalanceIsDebit(GLAccountType.EQUITY)).toBe(false);
    expect(normalBalanceIsDebit(GLAccountType.INCOME)).toBe(false);
  });
});

describe("incomeAccountKeyForCategory", () => {
  it("maps categories to the correct income/liability account", () => {
    expect(incomeAccountKeyForCategory("RENT")).toBe("rental_income");
    expect(incomeAccountKeyForCategory("LATE_FEE")).toBe("late_fee_income");
    expect(incomeAccountKeyForCategory("DEPOSIT")).toBe("security_deposits_held");
    expect(incomeAccountKeyForCategory("PARKING")).toBe("other_income");
  });
});
