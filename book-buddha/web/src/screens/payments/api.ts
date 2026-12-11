import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost } from "../../lib/api.js";
import { projectKeys } from "../projects/api.js";

/** One row of GET /payments?kind=customer. Every figure is the server's. */
export interface PaymentListRow {
  id: string;
  kind: "customer" | "supplier";
  /** DOCUMENT = paid against an invoice; OPENING_BALANCE = against an opening balance (never cancellable). */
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

export function usePaymentList(companyId: string | null) {
  return useQuery({
    queryKey: ["payments", companyId, "customer"],
    queryFn: () => apiGet<PaymentListRow[]>("/payments", { companyId: companyId ?? undefined, kind: "customer" }),
    enabled: companyId !== null,
  });
}

export interface PaymentFilter {
  customerId?: string;
  /** ISO dates, compared with the day the money was received. */
  fromDate?: string;
  toDate?: string;
  search?: string;
}

/** Filters and newest-first order. Sorting only: nothing is added up here. */
export function filterPayments(
  rows: readonly PaymentListRow[],
  filter: PaymentFilter,
): PaymentListRow[] {
  const q = filter.search?.trim().toLowerCase() ?? "";
  return rows
    .filter((r) => {
      if (filter.customerId && r.partyId !== filter.customerId) return false;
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

/** POST /payments/:id/cancel. The body carries `reason` only when one was typed (the route is strict). */
export function useCancelPayment(documentId: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (args: { paymentId: string; reason?: string }) =>
      apiPost<{ reversalEntry: unknown }>(
        `/payments/${encodeURIComponent(args.paymentId)}/cancel`,
        args.reason === undefined ? {} : { reason: args.reason },
      ),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["payments"] }),
        client.invalidateQueries({ queryKey: ["invoices"] }),
        client.invalidateQueries({ queryKey: ["invoice", documentId] }),
        client.invalidateQueries({ queryKey: ["invoice-payments", documentId] }),
        client.invalidateQueries({ queryKey: ["receivables"] }),
        client.invalidateQueries({ queryKey: ["customer-statement"] }),
        client.invalidateQueries({ queryKey: projectKeys.all }),
      ]);
    },
  });
}

/** One row of GET /reports/customer-statement. Signed: a charge is positive, a settlement negative. */
export interface StatementRow {
  date: string;
  type: string;
  documentId: string;
  reference: string;
  amountPaise: number;
  balancePaise: number;
  isReversal: boolean;
}

export interface CustomerStatement {
  customerId: string;
  customerName: string;
  rows: StatementRow[];
  closingBalancePaise: number;
  unappliedCreditPaise: number;
}

export function useCustomerStatement(customerId: string | undefined) {
  return useQuery({
    queryKey: ["customer-statement", customerId],
    queryFn: () => apiGet<CustomerStatement>("/reports/customer-statement", { customerId }),
    enabled: customerId !== undefined,
    retry: false,
  });
}
