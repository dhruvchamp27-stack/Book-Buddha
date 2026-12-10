import { useQuery } from "@tanstack/react-query";
import { apiGet, apiPatch, apiPost } from "../../../lib/api.js";

/** The four kinds the server accepts (`BANK_ACCOUNT_KINDS`). The seeded BANK account has kind null. */
export type BankKind = "CURRENT" | "SAVINGS" | "OVERDRAFT" | "CASH_CREDIT";

/** One row of GET /bank-accounts. `balancePaise` is the books balance, worked out by the server (integer paise). */
export interface BankAccountCard {
  code: string;
  name: string;
  type: string;
  kind: string | null;
  bankName: string | null;
  branch?: string | null;
  accountNumberLast4?: string | null;
  ifsc?: string | null;
  partOfCashManagement?: boolean;
  sanctionedLimitPaise?: number | null;
  active: boolean;
  isSystem: boolean;
  balancePaise: number;
}

/** POST /bank-accounts body. No `code`: the server makes one from the name. */
export interface CreateBankAccountBody {
  name: string;
  kind: BankKind;
  bankName?: string;
  branch?: string;
  accountNumberLast4?: string;
  ifsc?: string;
  partOfCashManagement?: boolean;
  sanctionedLimitPaise?: number;
}

/** PATCH /bank-accounts/:code body: only what changed; `null` clears an optional field. Kind and code never change. */
export interface UpdateBankAccountBody {
  name?: string;
  bankName?: string | null;
  branch?: string | null;
  accountNumberLast4?: string | null;
  ifsc?: string | null;
  partOfCashManagement?: boolean;
  sanctionedLimitPaise?: number | null;
}

export function createBankAccount(companyId: string, body: CreateBankAccountBody): Promise<unknown> {
  return apiPost("/bank-accounts", { companyId, ...body });
}

export function updateBankAccount(companyId: string, code: string, body: UpdateBankAccountBody): Promise<unknown> {
  return apiPatch(`/bank-accounts/${encodeURIComponent(code)}`, { companyId, ...body });
}

export function setBankAccountActive(companyId: string, code: string, active: boolean): Promise<unknown> {
  return apiPost(`/bank-accounts/${encodeURIComponent(code)}/${active ? "reactivate" : "deactivate"}`, { companyId });
}

/** The header of one reconciliation (GET /reconciliations is a bare array of these, newest first). */
export interface ReconciliationHeader {
  id: string;
  accountCode: string;
  statementEndDate: string;
  statementEndingBalancePaise: number;
  status: "IN_PROGRESS" | "FINISHED" | "UNDONE";
}

/** Same key and stored shape as `useBankAccounts` in the invoice editor: the wrapped answer, unwrapped on read. */
export function useBankAccountCards(companyId: string | null) {
  return useQuery({
    queryKey: ["bank-accounts", companyId],
    queryFn: () => apiGet<{ bankAccounts: BankAccountCard[] }>("/bank-accounts", { companyId: companyId ?? undefined }),
    select: (d): BankAccountCard[] => (Array.isArray(d?.bankAccounts) ? d.bankAccounts : []),
    enabled: companyId !== null,
  });
}

/** The newest FINISHED reconciliation of an account, or null when there is none. */
export function useLastReconciled(companyId: string | null, accountCode: string) {
  return useQuery({
    queryKey: ["reconciliations", companyId, accountCode],
    queryFn: () => apiGet<ReconciliationHeader[]>("/reconciliations", { companyId: companyId ?? undefined, accountCode }),
    select: (d): ReconciliationHeader | null =>
      (Array.isArray(d) ? d : []).find((r) => r.status === "FINISHED") ?? null,
    enabled: companyId !== null,
  });
}

/** How many bank lines wait for a decision (a count of rows, not money). Default status is FOR_REVIEW. */
export function useToReviewCount(companyId: string | null, accountCode: string) {
  return useQuery({
    queryKey: ["bank-feed-lines", companyId, accountCode, "FOR_REVIEW"],
    queryFn: () => apiGet<{ lines: unknown[] }>("/bank-feed/lines", { companyId: companyId ?? undefined, accountCode }),
    select: (d): number => (Array.isArray(d?.lines) ? d.lines.length : 0),
    enabled: companyId !== null,
  });
}
