import { GLAccountType, GLAccountSubtype } from "@prisma/client";
import type { PrismaClient, Prisma, GLAccount } from "@prisma/client";

/**
 * Stable identifiers for system accounts the platform posts to automatically.
 * These never change even if the display code/name is edited by a user.
 */
export type SystemAccountKey =
  | "operating_cash"
  | "trust_cash"
  | "accounts_receivable"
  | "undeposited_funds"
  | "prepaid_rent"
  | "security_deposits_held"
  | "accounts_payable"
  | "rental_income"
  | "late_fee_income"
  | "other_income"
  | "repairs_maintenance"
  | "management_fees"
  | "utilities_expense"
  | "owner_contribution"
  | "owner_distribution"
  | "retained_earnings";

export interface ChartAccountDef {
  code: string;
  name: string;
  type: GLAccountType;
  subtype: GLAccountSubtype;
  systemKey: SystemAccountKey;
  description?: string;
}

/**
 * Normal balance side per account type. Assets & expenses increase with debits;
 * liabilities, equity, and income increase with credits.
 */
export function normalBalanceIsDebit(type: GLAccountType): boolean {
  return type === GLAccountType.ASSET || type === GLAccountType.EXPENSE;
}

/**
 * Default chart of accounts modeled on a standard property-management book,
 * mirroring the structure Buildium provisions for a new company.
 */
export const DEFAULT_CHART_OF_ACCOUNTS: ChartAccountDef[] = [
  // Assets (1000-1999)
  {
    code: "1000",
    name: "Operating Bank Account",
    type: GLAccountType.ASSET,
    subtype: GLAccountSubtype.BANK,
    systemKey: "operating_cash",
    description: "Primary operating cash account",
  },
  {
    code: "1010",
    name: "Trust / Security Deposit Bank Account",
    type: GLAccountType.ASSET,
    subtype: GLAccountSubtype.BANK,
    systemKey: "trust_cash",
    description: "Segregated trust account for tenant deposits",
  },
  {
    code: "1050",
    name: "Undeposited Funds",
    type: GLAccountType.ASSET,
    subtype: GLAccountSubtype.CURRENT_ASSET,
    systemKey: "undeposited_funds",
    description: "Received payments not yet deposited to the bank",
  },
  {
    code: "1100",
    name: "Accounts Receivable",
    type: GLAccountType.ASSET,
    subtype: GLAccountSubtype.ACCOUNTS_RECEIVABLE,
    systemKey: "accounts_receivable",
    description: "Amounts owed by tenants",
  },
  {
    code: "1200",
    name: "Prepaid Rent (Asset offset)",
    type: GLAccountType.ASSET,
    subtype: GLAccountSubtype.CURRENT_ASSET,
    systemKey: "prepaid_rent",
    description: "Rent paid ahead of the charge date",
  },

  // Liabilities (2000-2999)
  {
    code: "2000",
    name: "Accounts Payable",
    type: GLAccountType.LIABILITY,
    subtype: GLAccountSubtype.ACCOUNTS_PAYABLE,
    systemKey: "accounts_payable",
    description: "Amounts owed to vendors",
  },
  {
    code: "2100",
    name: "Security Deposits Held",
    type: GLAccountType.LIABILITY,
    subtype: GLAccountSubtype.SECURITY_DEPOSIT_LIABILITY,
    systemKey: "security_deposits_held",
    description: "Refundable tenant deposits held in trust",
  },

  // Equity (3000-3999)
  {
    code: "3000",
    name: "Owner Contributions",
    type: GLAccountType.EQUITY,
    subtype: GLAccountSubtype.EQUITY,
    systemKey: "owner_contribution",
    description: "Capital contributed by owners",
  },
  {
    code: "3100",
    name: "Owner Distributions",
    type: GLAccountType.EQUITY,
    subtype: GLAccountSubtype.EQUITY,
    systemKey: "owner_distribution",
    description: "Funds distributed to owners",
  },
  {
    code: "3900",
    name: "Retained Earnings",
    type: GLAccountType.EQUITY,
    subtype: GLAccountSubtype.EQUITY,
    systemKey: "retained_earnings",
    description: "Accumulated net income",
  },

  // Income (4000-4999)
  {
    code: "4000",
    name: "Rental Income",
    type: GLAccountType.INCOME,
    subtype: GLAccountSubtype.OPERATING_INCOME,
    systemKey: "rental_income",
    description: "Recurring rent revenue",
  },
  {
    code: "4100",
    name: "Late Fee Income",
    type: GLAccountType.INCOME,
    subtype: GLAccountSubtype.OPERATING_INCOME,
    systemKey: "late_fee_income",
    description: "Late payment penalties",
  },
  {
    code: "4900",
    name: "Other Income",
    type: GLAccountType.INCOME,
    subtype: GLAccountSubtype.OPERATING_INCOME,
    systemKey: "other_income",
    description: "Miscellaneous income (parking, pet, application fees)",
  },

  // Expenses (5000-5999)
  {
    code: "5000",
    name: "Repairs & Maintenance",
    type: GLAccountType.EXPENSE,
    subtype: GLAccountSubtype.OPERATING_EXPENSE,
    systemKey: "repairs_maintenance",
    description: "Maintenance and repair costs",
  },
  {
    code: "5100",
    name: "Management Fees",
    type: GLAccountType.EXPENSE,
    subtype: GLAccountSubtype.OPERATING_EXPENSE,
    systemKey: "management_fees",
    description: "Property management fees",
  },
  {
    code: "5200",
    name: "Utilities",
    type: GLAccountType.EXPENSE,
    subtype: GLAccountSubtype.OPERATING_EXPENSE,
    systemKey: "utilities_expense",
    description: "Owner-paid utilities",
  },
];

/**
 * Maps a lease charge category to the income/liability account it should credit.
 */
export function incomeAccountKeyForCategory(
  category: string
): SystemAccountKey {
  switch (category) {
    case "RENT":
      return "rental_income";
    case "LATE_FEE":
      return "late_fee_income";
    case "DEPOSIT":
      return "security_deposits_held";
    default:
      return "other_income";
  }
}

type ChartClient = PrismaClient | Prisma.TransactionClient;

/**
 * Idempotently provisions the default chart of accounts for a company.
 * Existing accounts (matched by systemKey) are left untouched.
 */
export async function ensureDefaultChartOfAccounts(
  db: ChartClient,
  companyId: string
): Promise<GLAccount[]> {
  const results: GLAccount[] = [];
  for (const def of DEFAULT_CHART_OF_ACCOUNTS) {
    const account = await db.gLAccount.upsert({
      where: { companyId_systemKey: { companyId, systemKey: def.systemKey } },
      update: {},
      create: {
        companyId,
        code: def.code,
        name: def.name,
        type: def.type,
        subtype: def.subtype,
        systemKey: def.systemKey,
        description: def.description,
        isDefault: true,
      },
    });
    results.push(account);
  }
  return results;
}

/**
 * Resolves a system account id by key, throwing if the company has not been
 * provisioned yet.
 */
export async function getSystemAccountId(
  db: ChartClient,
  companyId: string,
  key: SystemAccountKey
): Promise<string> {
  const account = await db.gLAccount.findUnique({
    where: { companyId_systemKey: { companyId, systemKey: key } },
    select: { id: true },
  });
  if (!account) {
    throw new Error(
      `System account "${key}" not provisioned for company ${companyId}. Run ensureDefaultChartOfAccounts first.`
    );
  }
  return account.id;
}
