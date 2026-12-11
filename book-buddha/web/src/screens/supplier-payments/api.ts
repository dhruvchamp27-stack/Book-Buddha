import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { apiGet, apiPost } from "../../lib/api.js";
import type { PostingFlags } from "../../lib/posting.js";

/**
 * The body of POST /supplier-payments (field for field with `supplierPaymentInput` in the server).
 * Exactly one of billId / expenseId. No settlement discount and no remainder: slice 3 removed them.
 */
export type SupplierPaymentBody = {
  amountPaise: number;
  /** ISO date. */
  paidOn: string;
  moneyAccount: string;
  paymentMode?: string;
  paymentReference?: string;
} & ({ billId: string; expenseId?: never } | { expenseId: string; billId?: never });

export function postSupplierPayment(body: SupplierPaymentBody, flags: PostingFlags): Promise<unknown> {
  return apiPost<unknown>("/supplier-payments", { ...body, ...flags });
}

/** The fields of a bill or an expense this screen reads. Every figure is the server's. */
export interface PayableDocument {
  id: string;
  number: string;
  supplierId: string | null;
  status: "DRAFT" | "FINALIZED" | "CANCELLED";
  /** PAYABLES = owed to the supplier; CASH = paid at once, nothing to pay later. */
  paymentAccount: "CASH" | "PAYABLES";
  totalPaise: number;
  paidPaise: number;
}

export const billKey = (id: string) => ["supplier-payments", "bill", id] as const;
export const expenseKey = (id: string) => ["supplier-payments", "expense", id] as const;

export function usePayableDocument(target: { billId: string } | { expenseId: string }) {
  const isBill = "billId" in target;
  const id = isBill ? target.billId : target.expenseId;
  return useQuery({
    queryKey: isBill ? billKey(id) : expenseKey(id),
    queryFn: () => apiGet<PayableDocument>(`${isBill ? "/purchase-bills" : "/expenses"}/${encodeURIComponent(id)}`),
    retry: false,
  });
}

export function useSupplierNames(companyId: string | null): Map<string, string> {
  const { data } = useQuery({
    queryKey: ["suppliers", companyId],
    queryFn: () => apiGet<Array<{ id: string; name: string }>>("/suppliers", { companyId: companyId ?? undefined }),
    enabled: companyId !== null,
  });
  return useMemo(() => new Map((data ?? []).map((s) => [s.id, s.name])), [data]);
}

/**
 * The payments list and the statement carry only a document id: a bill or an expense. The ids of all bills
 * tell them apart (anything that is not a bill is an expense). Undefined while it loads.
 */
export function useBillIds(): Set<string> | undefined {
  const { data } = useQuery({
    queryKey: ["supplier-payments", "bill-ids"],
    queryFn: () => apiGet<Array<{ id: string }>>("/purchase-bills"),
    retry: false,
  });
  return useMemo(() => (data === undefined ? undefined : new Set(data.map((b) => b.id))), [data]);
}

/** Where a bill or expense lives; plain text (undefined) until the bill ids are known. */
export function documentPath(billIds: Set<string> | undefined, documentId: string): string | undefined {
  if (billIds === undefined) return undefined;
  return billIds.has(documentId) ? `/bills/${documentId}` : `/expenses/${documentId}`;
}

const AFFECTED = /project|bill|expense|payable|supplier|payment|statement|ageing|aging|dashboard|report/i;

/** Everything a supplier payment (or its cancellation) changes, so every open screen shows the new figures. */
export async function refreshAfterSupplierPayment(client: QueryClient): Promise<void> {
  await client.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && AFFECTED.test(q.queryKey[0]) });
}

/** One row of GET /payments?kind=supplier. Every figure is the server's. */
export interface SupplierPaymentRow {
  id: string;
  kind: "customer" | "supplier";
  /** DOCUMENT = paid against a bill or expense; OPENING_BALANCE = against an opening balance (never cancellable here). */
  source: "DOCUMENT" | "OPENING_BALANCE";
  documentId: string;
  documentNumber: string;
  partyId: string | null;
  partyName: string | null;
  amountPaise: number;
  moneyAccount: string;
  paidAt: string;
  cancelled: boolean;
  cancelledAt: string | null;
  cancellationReason: string | null;
  paymentMode: string | null;
  paymentReference: string | null;
}

export function useSupplierPaymentList(companyId: string | null) {
  return useQuery({
    queryKey: ["payments", companyId, "supplier"],
    queryFn: () => apiGet<SupplierPaymentRow[]>("/payments", { companyId: companyId ?? undefined, kind: "supplier" }),
    enabled: companyId !== null,
  });
}

export interface SupplierPaymentFilter {
  supplierId?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
}

/** Filters and newest-first order. Sorting only: nothing is added up here. */
export function filterSupplierPayments(rows: readonly SupplierPaymentRow[], filter: SupplierPaymentFilter): SupplierPaymentRow[] {
  const q = filter.search?.trim().toLowerCase() ?? "";
  return rows
    .filter((r) => {
      if (filter.supplierId && r.partyId !== filter.supplierId) return false;
      const day = r.paidAt.slice(0, 10);
      if (filter.fromDate && day < filter.fromDate) return false;
      if (filter.toDate && day > filter.toDate) return false;
      if (q) {
        const hay = [r.documentNumber, r.partyName, r.paymentReference, r.source === "OPENING_BALANCE" ? "opening balance" : ""]
          .filter((x): x is string => typeof x === "string")
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => (a.paidAt < b.paidAt ? 1 : a.paidAt > b.paidAt ? -1 : 0));
}

/** POST /supplier-payments/:id/cancel. The body carries `reason` only when one was typed (the route is strict). */
export function useCancelSupplierPayment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (args: { paymentId: string; reason?: string }) =>
      apiPost<{ reversalEntry: unknown }>(
        `/supplier-payments/${encodeURIComponent(args.paymentId)}/cancel`,
        args.reason === undefined ? {} : { reason: args.reason },
      ),
    onSuccess: () => refreshAfterSupplierPayment(client),
  });
}

/** One row of GET /reports/supplier-statement. Signed: positive = we owe more, negative = payment, return or credit. */
export interface SupplierStatementRow {
  date: string;
  type: string;
  documentId: string;
  reference: string;
  amountPaise: number;
  balancePaise: number;
}

export interface SupplierStatement {
  supplierId: string;
  supplierName: string;
  rows: SupplierStatementRow[];
  /** Payables less supplier credits; may be negative. */
  closingBalancePaise: number;
}

export function useSupplierStatement(supplierId: string | undefined) {
  return useQuery({
    queryKey: ["supplier-statement", supplierId],
    queryFn: () => apiGet<SupplierStatement>("/reports/supplier-statement", { supplierId }),
    enabled: supplierId !== undefined,
    retry: false,
  });
}
