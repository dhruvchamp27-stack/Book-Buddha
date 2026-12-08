import { useQuery, type QueryClient } from "@tanstack/react-query";
import { apiGet, apiPost } from "../../lib/api.js";
import type { PostingFlags } from "../../lib/posting.js";
import type { InvoiceRow } from "../invoices/api.js";

export type CreditKind = "CREDIT_NOTE" | "OPENING_CREDIT";

/** Where a credit comes from. `leftPaise` is the server's figure for what is still left. */
export interface CreditSource {
  kind: CreditKind;
  id: string;
  /** "CN-001/25-26" or "Opening credit". */
  label: string;
  leftPaise: number;
  /** Needed to find the customer's open invoices. */
  customerId?: string | undefined;
}

/** One row of GET /customers/:id/credits. Every figure is the server's. */
export interface CustomerCreditRow {
  kind: CreditKind;
  id: string;
  number: string | null;
  date: string;
  totalPaise: number;
  leftPaise: number;
  sourceInvoiceId: string | null;
}

const enc = encodeURIComponent;

export function useCustomerCredits(customerId: string | undefined, businessId: string | null, all: boolean) {
  return useQuery({
    queryKey: ["customer-credits", customerId, businessId, all],
    queryFn: () => apiGet<CustomerCreditRow[]>(`/customers/${enc(customerId ?? "")}/credits`, {
      businessId: businessId ?? undefined,
      ...(all ? { all: "true" } : {}),
    }),
    enabled: customerId !== undefined && customerId !== "",
    retry: false,
  });
}

/** The customer's invoices that still owe something (server balance above zero). */
export function useOpenInvoices(customerId: string | undefined) {
  return useQuery({
    queryKey: ["invoices", "open-for-credit", customerId],
    queryFn: () => apiGet<InvoiceRow[]>("/invoices", { customerId, status: "FINALIZED" }),
    select: (rows) => (Array.isArray(rows) ? rows : []).filter((r) => r.customerId === customerId && (r.balanceDuePaise ?? 0) > 0),
    enabled: customerId !== undefined && customerId !== "",
    retry: false,
    staleTime: 0,
  });
}

export interface RefundBody {
  amountPaise: number;
  refundedOn: string;
  moneyAccount: string;
  paymentMode?: string;
  paymentReference?: string;
}

const base = (s: Pick<CreditSource, "kind" | "id">): string =>
  s.kind === "CREDIT_NOTE" ? `/credit-notes/${enc(s.id)}` : `/opening-customer-credits/${enc(s.id)}`;

export function postRefund(source: Pick<CreditSource, "kind" | "id">, body: RefundBody, flags: PostingFlags): Promise<unknown> {
  return apiPost(`${base(source)}/refunds`, { ...body, ...flags });
}

export function postUse(
  source: Pick<CreditSource, "kind" | "id">,
  body: { invoiceId: string; amountPaise: number; appliedOn: string },
  flags: PostingFlags,
): Promise<unknown> {
  return apiPost(`${base(source)}/applications`, { ...body, ...flags });
}

export function postCancelRefund(kind: CreditKind, refundId: string, reason: string | undefined): Promise<unknown> {
  const path = kind === "CREDIT_NOTE" ? `/credit-note-refunds/${enc(refundId)}/cancel` : `/opening-customer-credit-refunds/${enc(refundId)}/cancel`;
  return apiPost(path, reason === undefined ? {} : { reason });
}

export function postUndoUse(kind: CreditKind, applicationId: string, reversedOn: string, flags: PostingFlags): Promise<unknown> {
  const path = kind === "CREDIT_NOTE" ? `/credit-note-applications/${enc(applicationId)}/undo` : `/opening-credit-applications/${enc(applicationId)}/undo`;
  return apiPost(path, { reversedOn, ...flags });
}

/** After any refund, cancel-refund, use or undo: everything that shows credit, an invoice or a statement is stale. */
export async function refreshAfterCredit(client: QueryClient, ids: { noteId?: string | undefined; customerId?: string | undefined; invoiceId?: string | undefined }): Promise<void> {
  const keys: unknown[][] = [
    ["invoices"], ["payments"], ["customer-statement"], ["credit-notes"], ["receivables"], ["opening-customer-credits"],
    ["customer-credits", ...(ids.customerId === undefined ? [] : [ids.customerId])],
  ];
  if (ids.invoiceId !== undefined) keys.push(["invoice", ids.invoiceId]);
  if (ids.noteId !== undefined) {
    keys.push(["credit-note", ids.noteId], ["credit-note-balance", ids.noteId], ["credit-note-refunds", ids.noteId], ["credit-note-applications", ids.noteId]);
  }
  await Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey })));
}
