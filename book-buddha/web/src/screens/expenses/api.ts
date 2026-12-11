import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { apiGet, apiPost } from "../../lib/api.js";
import { projectKeys } from "../projects/api.js";
import type { PostingFlags } from "../../lib/posting.js";
import type { InvoiceTotals } from "../invoices/editor/editor-api.js";

export type PurchaseStatus = "DRAFT" | "FINALIZED" | "CANCELLED";
export type PaymentAccount = "CASH" | "PAYABLES";
export type ExpenseTaxType = "NONE" | "CGST_SGST" | "IGST";

/** GET /expenses and GET /expenses/:id. Every money figure is the server's (integer paise). */
export interface ExpenseRecord {
  id: string;
  businessId: string;
  supplierId: string | null;
  categoryId: string | null;
  number: string;
  expenseDate: string;
  description: string;
  amountPaise: number;
  taxType: ExpenseTaxType;
  taxRateBasisPoints: number;
  paymentAccount: PaymentAccount;
  status: PurchaseStatus;
  taxPaise: number;
  roundOffPaise: number;
  totalPaise: number;
  paidPaise: number;
  projectId?: string;
  moneyAccount: string;
  paymentMode: string | null;
  paymentReference: string | null;
  beforeOpening: boolean;
  cancellationReason: string | null;
}

/** The body of POST /expenses (and of POST /expenses/preview, where `number` may be left out). */
export interface ExpenseBody {
  id?: string;
  businessId: string;
  supplierId?: string;
  categoryId?: string;
  projectId?: string;
  number?: string;
  expenseDate: string;
  description: string;
  amountPaise: number;
  paymentAccount: PaymentAccount;
  moneyAccount?: string;
  paymentMode?: string;
  paymentReference?: string;
  taxType: ExpenseTaxType;
  taxRateBasisPoints: number;
}

/** The words of one row: what the person sees, worked out from the server's fields. */
export type ExpenseState = "DRAFT" | "UNPAID" | "PARTLY_PAID" | "PAID" | "CANCELLED";
export type ExpenseTab = "all" | "draft" | "unpaid" | "paid" | "cancelled";

/**
 * What has been paid. A paid-now (CASH) expense was paid when it was posted, so the whole total counts as paid;
 * an on-credit one has only the supplier payments the server adds up in `paidPaise`. Draft and cancelled: nothing paid.
 */
export function paidOf(e: ExpenseRow): number {
  if (e.status !== "FINALIZED") return 0;
  return e.paymentAccount === "CASH" ? e.totalPaise : e.paidPaise;
}

/** An expense with the server's balance joined on: GET /expenses/balances (lists) or GET /expenses/:id/totals (one). */
export type ExpenseRow = ExpenseRecord & { balanceDuePaise: number };

interface ExpenseBalance { paidPaise: number; balanceDuePaise: number }

export function stateOf(e: Pick<ExpenseRow, "status" | "paymentAccount" | "paidPaise" | "balanceDuePaise">): ExpenseState {
  if (e.status === "DRAFT") return "DRAFT";
  if (e.status === "CANCELLED") return "CANCELLED";
  if (e.balanceDuePaise <= 0) return "PAID";
  return e.paidPaise > 0 ? "PARTLY_PAID" : "UNPAID";
}

export function matchesTab(e: ExpenseRow, tab: ExpenseTab): boolean {
  const s = stateOf(e);
  switch (tab) {
    case "all": return true;
    case "draft": return s === "DRAFT";
    case "unpaid": return s === "UNPAID" || s === "PARTLY_PAID";
    case "paid": return s === "PAID";
    case "cancelled": return s === "CANCELLED";
  }
}

export interface Named { id: string; name: string; active?: boolean }

export const expensesKey = (businessId: string | null) => ["expenses", businessId] as const;
export const expenseKey = (id: string | undefined) => ["expense", id] as const;

/** The expenses (GET /expenses) with the server's balance for each (GET /expenses/balances), joined by id. */
async function listExpenseRows(businessId: string | null): Promise<ExpenseRow[]> {
  const params = { businessId: businessId ?? undefined };
  const [rows, balances] = await Promise.all([apiGet<ExpenseRecord[]>("/expenses", params), apiGet<Array<ExpenseBalance & { id: string }>>("/expenses/balances", params)]);
  const byId = new Map(balances.map((b) => [b.id, b]));
  return rows.map((e) => {
    const b = byId.get(e.id);
    if (b === undefined) throw new Error(`No balance came back for expense ${e.number}.`);
    return { ...e, paidPaise: b.paidPaise, balanceDuePaise: b.balanceDuePaise };
  });
}

export function useExpenses(businessId: string | null) {
  return useQuery({ queryKey: expensesKey(businessId), queryFn: () => listExpenseRows(businessId) });
}

export function useExpense(id: string | undefined) {
  return useQuery({
    queryKey: expenseKey(id),
    queryFn: async (): Promise<ExpenseRow> => {
      const key = encodeURIComponent(id ?? "");
      const [e, totals] = await Promise.all([apiGet<ExpenseRecord>(`/expenses/${key}`), apiGet<ExpenseBalance>(`/expenses/${key}/totals`)]);
      return { ...e, paidPaise: totals.paidPaise, balanceDuePaise: totals.balanceDuePaise };
    },
    enabled: id !== undefined,
    retry: false,
  });
}

export function useSuppliers(companyId: string | null) {
  return useQuery({
    queryKey: ["suppliers", companyId],
    queryFn: () => apiGet<Named[]>("/suppliers", { companyId: companyId ?? undefined }),
    enabled: companyId !== null,
  });
}

export function useSupplierNames(companyId: string | null): Map<string, string> {
  const { data } = useSuppliers(companyId);
  return useMemo(() => new Map((Array.isArray(data) ? data : []).map((s) => [s.id, s.name])), [data]);
}

export function useExpenseCategories(companyId: string | null) {
  return useQuery({
    queryKey: ["expense-categories", companyId],
    queryFn: () => apiGet<Named[]>("/expense-categories", { companyId: companyId ?? undefined }),
    enabled: companyId !== null,
  });
}

export function useCategoryNames(companyId: string | null): Map<string, string> {
  const { data } = useExpenseCategories(companyId);
  return useMemo(() => new Map((Array.isArray(data) ? data : []).map((c) => [c.id, c.name])), [data]);
}

/** The server's totals for an expense being typed (POST /expenses/preview). Last figures stay while a new call runs. */
export function useExpensePreview(body: ExpenseBody | null) {
  return useQuery({
    queryKey: ["expense-preview", body],
    queryFn: () => apiPost<InvoiceTotals>("/expenses/preview", body),
    enabled: body !== null,
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
}

export function createExpense(body: ExpenseBody): Promise<ExpenseRecord> {
  return apiPost("/expenses", body);
}

export function finalizeExpense(id: string, flags: PostingFlags): Promise<unknown> {
  return apiPost(`/expenses/${encodeURIComponent(id)}/finalize`, flags);
}

export function useCancelExpense(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) => apiPost<{ reversalEntry: unknown }>(`/expenses/${encodeURIComponent(id)}/cancel`, reason === "" ? {} : { reason }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["expenses"] }),
        client.invalidateQueries({ queryKey: expenseKey(id) }),
        client.invalidateQueries({ queryKey: ["audit-events", id] }),
        client.invalidateQueries({ queryKey: ["payables"] }),
        client.invalidateQueries({ queryKey: projectKeys.all }),
      ]);
    },
  });
}

/** GET /supplier-payments?expenseId= */
export interface SupplierPaymentRow {
  id: string;
  amountPaise: number;
  settlementDiscountPaise?: number;
  paidAt: string;
  cancelledAt: string | null;
  moneyAccount?: string | null;
  paymentMode?: string | null;
  paymentReference?: string | null;
}

export function useExpensePayments(expenseId: string) {
  return useQuery({
    queryKey: ["supplier-payments", { expenseId }],
    queryFn: () => apiGet<SupplierPaymentRow[]>("/supplier-payments", { expenseId }),
  });
}
