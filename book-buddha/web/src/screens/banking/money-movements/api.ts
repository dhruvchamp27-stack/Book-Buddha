import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { apiGet, apiPost } from "../../../lib/api.js";
import type { PostingFlags } from "../../../lib/posting.js";
import { useChart } from "../../opening/api.js";

export type VoucherKind = "RECEIPT" | "PAYMENT";
export type MovementStatus = "POSTED" | "CANCELLED";

/** GET /vouchers (a bare array). Every money figure is the server's, in integer paise. */
export interface VoucherRecord {
  id: string;
  companyId: string;
  businessId: string;
  projectId: string | null;
  kind: VoucherKind;
  number: string;
  voucherDate: string;
  moneyAccount: string;
  paymentMode: string | null;
  paymentReference: string | null;
  partyName: string | null;
  narration: string | null;
  totalPaise: number;
  status: MovementStatus;
  journalEntryId: string;
  reversalEntryId: string | null;
  createdAt: string;
  cancelledAt: string | null;
  cancellationReason: string | null;
  lines: Array<{ lineNo: number; account: string; amountPaise: number; description: string | null }>;
}

/** GET /internal-transfers (a bare array). */
export interface TransferRecord {
  id: string;
  companyId: string;
  businessId: string;
  projectId: string | null;
  number: string;
  transferDate: string;
  fromAccount: string;
  toAccount: string;
  amountPaise: number;
  paymentMode: string | null;
  paymentReference: string | null;
  memo: string | null;
  status: MovementStatus;
  journalEntryId: string;
  reversalEntryId: string | null;
  createdAt: string;
  cancelledAt: string | null;
  cancellationReason: string | null;
}

/** POST /vouchers. Never send `number`: the server numbers the document. */
export interface VoucherBody {
  kind: VoucherKind;
  businessId: string;
  date: string;
  moneyAccount: string;
  lines: Array<{ account: string; amountPaise: number; description?: string }>;
  paymentMode?: string;
  paymentReference?: string;
  partyName?: string;
  narration?: string;
}

/** POST /internal-transfers. */
export interface TransferBody {
  businessId: string;
  date: string;
  fromAccount: string;
  toAccount: string;
  amountPaise: number;
  paymentMode?: string;
  paymentReference?: string;
  memo?: string;
}

/** A bank or cash account with the server's book balance (GET /bank-accounts). */
export interface MoneyAccount {
  code: string;
  name: string;
  type: string;
  active: boolean;
  balancePaise?: number | undefined;
}

export const vouchersKey = (companyId: string | null, businessId: string | null) => ["vouchers", companyId, businessId] as const;
export const transfersKey = (companyId: string | null, businessId: string | null) => ["transfers", companyId, businessId] as const;

export function useVouchers(companyId: string | null, businessId: string | null) {
  return useQuery({
    queryKey: vouchersKey(companyId, businessId),
    queryFn: () => apiGet<VoucherRecord[]>("/vouchers", { companyId: companyId ?? undefined, businessId: businessId ?? undefined }),
    enabled: companyId !== null,
  });
}

export function useTransfers(companyId: string | null, businessId: string | null) {
  return useQuery({
    queryKey: transfersKey(companyId, businessId),
    queryFn: () => apiGet<TransferRecord[]>("/internal-transfers", { companyId: companyId ?? undefined, businessId: businessId ?? undefined }),
    enabled: companyId !== null,
  });
}

/** There is no GET /vouchers/:id: the document is found in the company's list. Not found -> `null` data. */
export function useVoucher(companyId: string | null, id: string | undefined) {
  return useQuery({
    queryKey: ["voucher", companyId, id],
    queryFn: async () => {
      const all = await apiGet<VoucherRecord[]>("/vouchers", { companyId: companyId ?? undefined });
      return all.find((v) => v.id === id) ?? null;
    },
    enabled: companyId !== null && id !== undefined,
    retry: false,
  });
}

export function useTransfer(companyId: string | null, id: string | undefined) {
  return useQuery({
    queryKey: ["transfer", companyId, id],
    queryFn: async () => {
      const all = await apiGet<TransferRecord[]>("/internal-transfers", { companyId: companyId ?? undefined });
      return all.find((t) => t.id === id) ?? null;
    },
    enabled: companyId !== null && id !== undefined,
    retry: false,
  });
}

/** Same key and stored shape as the other bank-account lists: the wrapped answer, unwrapped here. */
export function useMoneyAccounts(companyId: string | null) {
  return useQuery({
    queryKey: ["bank-accounts", companyId],
    queryFn: () => apiGet<{ bankAccounts: MoneyAccount[] }>("/bank-accounts", { companyId: companyId ?? undefined }),
    select: (d): MoneyAccount[] => {
      const list = Array.isArray(d?.bankAccounts) ? d.bankAccounts : [];
      // Cash is always a place money can move to or from, even when the list does not carry it.
      return list.some((a) => a.code === "CASH") ? list : [...list, { code: "CASH", name: "Cash", type: "ASSET", active: true }];
    },
    enabled: companyId !== null,
  });
}

/** The chart (GET /accounts) for the line account picker. Read-only. */
export function useLineAccounts(companyId: string | null) {
  const chart = useChart(companyId);
  const BLOCKED_ROLES = ["CASH", "BANK", "RECEIVABLES", "PAYABLES", "CUSTOMER_CREDITS", "INVENTORY"];
  const rows = Array.isArray(chart.data) ? chart.data : [];
  const usable = rows
    .filter((a) => a.active && (a.role === null || !BLOCKED_ROLES.includes(a.role)) && a.code !== "SUPPLIER_CREDITS" && a.code !== "OPENING_BALANCE_EQUITY")
    .sort((a, b) => a.name.localeCompare(b.name));
  return { accounts: usable, isPending: chart.isPending };
}

/** code -> the name the person knows it by (bank accounts, then the chart); the code itself when unknown. */
export function useAccountNames(companyId: string | null): (code: string) => string {
  const banks = useMoneyAccounts(companyId).data ?? [];
  const chart = useChart(companyId);
  const names = new Map<string, string>();
  for (const a of Array.isArray(chart.data) ? chart.data : []) names.set(a.code, a.name);
  for (const b of banks) names.set(b.code, b.name);
  return (code: string) => names.get(code) ?? code;
}

export function useToday() {
  return useQuery({
    queryKey: ["settings", "today"],
    queryFn: () => apiGet<{ today: string; source: string }>("/settings/today"),
  });
}

/** POST /vouchers/preview body: only lines with a usable amount; `account` only when one is chosen. Nothing is saved. */
export interface VoucherPreviewBody {
  kind: VoucherKind;
  businessId: string;
  moneyAccount?: string;
  lines: Array<{ account?: string; amountPaise: number }>;
}

/** The server's total for what is typed so far (already debounced by the caller). Never worked out in the browser. */
export function useVoucherPreview(body: VoucherPreviewBody | null) {
  return useQuery({
    queryKey: ["voucher-preview", body],
    queryFn: () => apiPost<{ totalPaise: number; lineCount: number }>("/vouchers/preview", body),
    enabled: body !== null,
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
}

export function createVoucher(body: VoucherBody, flags: PostingFlags): Promise<VoucherRecord> {
  return apiPost("/vouchers", { ...body, ...flags });
}

export function createTransfer(body: TransferBody, flags: PostingFlags): Promise<TransferRecord> {
  return apiPost("/internal-transfers", { ...body, ...flags });
}

/** What changes when a voucher or transfer is posted or cancelled: the lists, the one document, and the account balances. */
export function useRefreshMovements(): () => Promise<void> {
  const client = useQueryClient();
  return useCallback(async () => {
    await Promise.all(
      ["vouchers", "voucher", "transfers", "transfer", "bank-accounts", "accounts"].map((k) => client.invalidateQueries({ queryKey: [k] })),
    );
  }, [client]);
}

/** POST /vouchers/:id/cancel or /internal-transfers/:id/cancel, body { reason }. */
export function useCancelMovement(kind: "voucher" | "transfer", id: string) {
  const refresh = useRefreshMovements();
  const base = kind === "voucher" ? "/vouchers" : "/internal-transfers";
  return useMutation({
    mutationFn: (reason: string) => apiPost<unknown>(`${base}/${encodeURIComponent(id)}/cancel`, { reason }),
    onSuccess: refresh,
  });
}
