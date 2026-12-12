/**
 * The account types the server knows (copied from ACCOUNT_TYPES in src/database/chart-accounts-schema.ts; a test
 * checks the two lists still match). The Profit and Loss only holds income and expense accounts, so that is all its
 * "Account type" filter offers: the server refuses any other type there.
 */
export const ACCOUNT_TYPES = ["ASSET", "LIABILITY", "EQUITY", "INCOME", "EXPENSE"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const PNL_ACCOUNT_TYPES: ReadonlyArray<{ value: AccountType; label: string }> = [
  { value: "INCOME", label: "Income" },
  { value: "EXPENSE", label: "Expense" },
];
