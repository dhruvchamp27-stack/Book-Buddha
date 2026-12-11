import { useQuery, type QueryClient } from "@tanstack/react-query";
import { apiGet, apiPost } from "../../../lib/api.js";
import { projectKeys } from "../../projects/api.js";
import type { PostingFlags } from "../../../lib/posting.js";
import type { InvoiceRow } from "../../invoices/api.js";
import { invoiceKey, type InvoiceDetail } from "../../invoices/view/api.js";

/** The body of POST /invoices/:id/payments. No settlement discount and no remainder: v1 takes the full amount only. */
export interface ReceiptBody {
  amountPaise: number;
  /** ISO date. */
  paidOn: string;
  moneyAccount: string;
  paymentMode?: string;
  paymentReference?: string;
}

export function postReceipt(invoiceId: string, body: ReceiptBody, flags: PostingFlags): Promise<unknown> {
  return apiPost<unknown>(`/invoices/${encodeURIComponent(invoiceId)}/payments`, { ...body, ...flags });
}

/** Everything a receipt changes, so every open screen shows the new figures. */
export async function refreshAfterReceipt(client: QueryClient, invoiceId: string): Promise<void> {
  await Promise.all(
    [
      invoiceKey(invoiceId),
      ["invoice-payments", invoiceId],
      ["invoices"],
      ["payments"],
      ["receivables"],
      ["customer-statement"],
      projectKeys.all,
    ].map((queryKey) => client.invalidateQueries({ queryKey })),
  );
}

/** The invoice as the server now has it (its status word comes from here). Undefined if it cannot be read. */
export async function readInvoiceNow(client: QueryClient, invoiceId: string): Promise<InvoiceDetail | undefined> {
  try {
    return await client.fetchQuery({
      queryKey: invoiceKey(invoiceId),
      queryFn: () => apiGet<InvoiceDetail>(`/invoices/${encodeURIComponent(invoiceId)}`),
      staleTime: 0,
    });
  } catch {
    return undefined;
  }
}

/** A customer's issued invoices that still have a balance. The balance on each row is the server's. */
export function useOpenInvoices(customerId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["invoices", "open-for", customerId ?? null],
    queryFn: () => apiGet<InvoiceRow[]>("/invoices", { customerId, status: "FINALIZED" }),
    select: (rows) => rows.filter((r) => (r.balanceDuePaise ?? 0) > 0),
    enabled: enabled && customerId !== undefined,
  });
}
