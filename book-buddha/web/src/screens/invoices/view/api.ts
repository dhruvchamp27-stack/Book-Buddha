import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost } from "../../../lib/api.js";
import { projectKeys } from "../../projects/api.js";
import type { ListStatus } from "../api.js";
import type { SettlementView } from "./settlement-label.js";

export interface TaxGroup {
  rateBasisPoints: number;
  taxablePaise: number;
  taxPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
}

/** Every figure here is the server's. The browser only shows them. */
export interface ViewTotals {
  subtotalPaise: number;
  discountPaise: number;
  extraChargePaise: number;
  taxablePaise: number;
  taxType: "NONE" | "CGST_SGST" | "IGST";
  lines: Array<{ amountPaise: number }>;
  groups: TaxGroup[];
  taxPaise: number;
  preRoundTotalPaise: number;
  roundOffPaise: number;
  totalPaise: number;
  /** Net of the previous subscription balances inside the total (absent when there are none). */
  subscriptionSettlementsPaise?: number;
}

export interface ViewLine {
  id: string;
  itemId?: string | null;
  description: string;
  quantity: number;
  unitPricePaise: number;
  taxRateBasisPoints?: number | null;
}

/** GET /invoices/:id */
export interface InvoiceDetail {
  id: string;
  number: string;
  businessId: string;
  customerId: string;
  invoiceDate: string;
  dueDate?: string | null;
  discountPaise: number;
  extraChargePaise: number;
  notes?: string | null;
  paymentTerms?: string | null;
  taxType: "NONE" | "CGST_SGST" | "IGST";
  taxRateBasisPoints: number;
  roundOffPaise: number;
  projectId?: string | null;
  buyerName?: string | null;
  buyerContact?: string | null;
  paymentAccount: "CASH" | "RECEIVABLES";
  moneyAccount?: string | null;
  paymentMode?: string | null;
  paymentReference?: string | null;
  status: "DRAFT" | "FINALIZED" | "CANCELLED" | "QUOTATION";
  /** Set on a subscription invoice: the period it covers. */
  subscriptionFrom?: string | null;
  subscriptionTo?: string | null;
  lines: ViewLine[];
  /** Previous subscription balances this invoice collects (+) or gives back (-); absent when none. */
  subscriptionSettlements?: SettlementView[];
  totals: ViewTotals | null;
  paidPaise: number;
  creditedPaise: number;
  balanceDuePaise: number;
  listStatus: ListStatus;
}

/** GET /invoices/:id/subscription: one entry per subscription line. delivered / pending count finalised challans only. */
export interface DeliveryLine {
  invoiceLineId: number;
  itemId: string;
  itemName: string;
  ordered: number;
  delivered: number;
  pending: number;
  challans: Array<{ id: string; number: string; challanDate: string; copies: number; status: "DRAFT" | "FINALIZED" | "CANCELLED" }>;
}

export function useSubscriptionDeliveries(id: string, enabled: boolean) {
  return useQuery({
    queryKey: ["invoice-subscription", id],
    queryFn: () => apiGet<DeliveryLine[]>(`/invoices/${encodeURIComponent(id)}/subscription`),
    enabled,
    retry: false,
  });
}

/** GET /invoices/:id/payments */
export interface PaymentRow {
  id: string;
  invoiceId: string;
  amountPaise: number;
  settlementDiscountPaise?: number;
  paidAt: string;
  cancelledAt: string | null;
  cancellationReason?: string | null;
  moneyAccount?: string | null;
  paymentMode?: string | null;
  paymentReference?: string | null;
}

/** GET /credit-notes?invoiceId= */
export interface CreditNoteRow {
  id: string;
  number: string;
  status: "DRAFT" | "FINALIZED" | "CANCELLED";
  createdAt: string;
  totalPaise: number;
}

/** GET /audit-events?entityId= */
export interface AuditRow {
  action: string;
  entityId: string;
  occurredAt: string;
}

export const invoiceKey = (id: string | undefined) => ["invoice", id] as const;

export function useInvoiceDetail(id: string | undefined) {
  return useQuery({
    queryKey: invoiceKey(id),
    queryFn: () => apiGet<InvoiceDetail>(`/invoices/${encodeURIComponent(id ?? "")}`),
    enabled: id !== undefined,
    retry: false,
  });
}

export function usePayments(id: string) {
  return useQuery({ queryKey: ["invoice-payments", id], queryFn: () => apiGet<PaymentRow[]>(`/invoices/${encodeURIComponent(id)}/payments`) });
}

export function useCreditNotes(invoiceId: string) {
  return useQuery({
    queryKey: ["credit-notes", { invoiceId }],
    queryFn: () => apiGet<CreditNoteRow[]>("/credit-notes", { invoiceId }),
  });
}

export function useAuditEvents(entityId: string) {
  return useQuery({ queryKey: ["audit-events", entityId], queryFn: () => apiGet<AuditRow[]>("/audit-events", { entityId }), retry: false });
}

interface NamedAccount {
  code: string;
  name?: string;
  label?: string;
}

/** Words for a money account or payment mode code; a failed lookup just leaves the code. */
export function useMoneyWords(companyId: string | null): { account: (code: string | null | undefined) => string; mode: (code: string | null | undefined) => string } {
  const accounts = useQuery({
    queryKey: ["bank-accounts", companyId],
    queryFn: () => apiGet<{ bankAccounts: NamedAccount[] }>("/bank-accounts", { companyId: companyId ?? undefined }),
    enabled: companyId !== null,
    retry: false,
  });
  const modes = useQuery({
    queryKey: ["payment-modes", companyId],
    queryFn: () => apiGet<{ paymentModes: NamedAccount[] }>("/payment-modes", { companyId: companyId ?? undefined }),
    enabled: companyId !== null,
    retry: false,
  });
  return {
    account: (code) => {
      if (!code) return "—";
      const found = accounts.data?.bankAccounts?.find((a) => a.code === code);
      if (found?.name) return found.name;
      return code === "CASH" ? "Cash" : code;
    },
    mode: (code) => {
      if (!code) return "Not stated";
      return modes.data?.paymentModes?.find((m) => m.code === code)?.label ?? code;
    },
  };
}

/** Cancel with reversal. The server's refusal text (400) is thrown as an ApiError for the dialog to show. */
export function useCancelInvoice(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => apiPost<{ reversalEntry: unknown }>(`/invoices/${encodeURIComponent(id)}/cancel`, undefined),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["invoices"] }),
        client.invalidateQueries({ queryKey: invoiceKey(id) }),
        client.invalidateQueries({ queryKey: ["invoice-payments", id] }),
        client.invalidateQueries({ queryKey: ["audit-events", id] }),
        client.invalidateQueries({ queryKey: ["receivables"] }),
        client.invalidateQueries({ queryKey: ["customer-statement"] }),
        client.invalidateQueries({ queryKey: projectKeys.all }),
      ]);
    },
  });
}
