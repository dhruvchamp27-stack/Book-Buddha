import { keepPreviousData, useQuery, type QueryClient } from "@tanstack/react-query";
import { apiGet, apiPost } from "../../lib/api.js";
import { projectKeys } from "../projects/api.js";
import type { SettlementBody } from "../invoices/editor/settlements.js";
import type { SettlementView } from "../invoices/view/settlement-label.js";
import type { PostingFlags } from "../../lib/posting.js";

/** GET /invoices/:id/returnable. [] for an invoice that is not issued. */
export interface ReturnableLine {
  invoiceLineId: number | null;
  itemId: string | null;
  description: string;
  soldQuantity: number;
  returnedQuantity: number;
  returnableQuantity: number;
  unitPricePaise: number;
  taxRateBasisPoints: number | null;
}

/** One line of the body sent to POST /credit-notes, /credit-notes/preview and /credit-notes/return-and-refund. */
export interface NoteLineBody {
  itemId?: string;
  description: string;
  quantity: number;
  unitPricePaise: number;
  taxRateBasisPoints?: number | null;
  invoiceLineId?: number;
}

export interface NoteBody {
  invoiceId: string;
  reason: string;
  noteDate?: string;
  lines: NoteLineBody[];
  /** Previous subscription balances (only when there are some). */
  subscriptionSettlements?: SettlementBody[];
}

export interface TaxGroup {
  rateBasisPoints: number;
  taxablePaise: number;
  taxPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
}

/** The server's totals for a note (preview or stored). Nothing in the browser adds these up. */
export interface NoteTotals {
  subtotalPaise: number;
  taxType?: "NONE" | "CGST_SGST" | "IGST";
  lines?: Array<{ amountPaise: number }>;
  groups?: TaxGroup[];
  taxPaise: number;
  roundOffPaise: number;
  totalPaise: number;
}

/** One row of GET /credit-notes. */
export interface CreditNoteRow {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  number: string;
  reason: string;
  status: "DRAFT" | "FINALIZED" | "CANCELLED";
  createdAt: string;
  totalPaise: number;
}

/** GET /credit-notes/:id */
export interface CreditNoteDetail {
  id: string;
  invoiceId: string;
  number: string;
  reason: string;
  status: "DRAFT" | "FINALIZED" | "CANCELLED";
  noteDate?: string;
  roundOffPaise: number;
  lines: NoteLineBody[];
  /** Previous subscription balances this note takes off (positive amounts); absent when none. */
  subscriptionSettlements?: SettlementView[];
  totals: NoteTotals | null;
}

/** GET /credit-notes/:id/balance */
export interface CreditBalance {
  refundablePaise: number;
  dischargedPaise: number;
  outstandingPaise: number;
}

/** GET /credit-notes/:id/refunds */
export interface RefundRecord {
  id: string;
  amountPaise: number;
  date: string;
  moneyAccount: string;
  paymentMode: string | null;
  paymentReference: string | null;
  cancelledOn: string | null;
  cancellationReason: string | null;
}

/** GET /credit-notes/:id/applications */
export interface ApplicationRecord {
  id: string;
  invoiceId: string;
  amountPaise: number;
  appliedOn: string;
  reversedOn: string | null;
}

export interface FinalizedInvoiceRow {
  id: string;
  number: string;
  customerId: string;
  businessId: string;
  paymentAccount?: string;
}

const enc = encodeURIComponent;

export function useReturnable(invoiceId: string | undefined) {
  return useQuery({
    queryKey: ["invoice-returnable", invoiceId],
    queryFn: () => apiGet<ReturnableLine[]>(`/invoices/${enc(invoiceId ?? "")}/returnable`),
    select: (d) => (Array.isArray(d) ? d : []),
    enabled: invoiceId !== undefined && invoiceId !== "",
    retry: false,
    gcTime: 0,
  });
}

/** The server's totals for a note body (already debounced by the caller). The last figures stay while a new call runs. */
export function useNotePreview(body: NoteBody | null) {
  return useQuery({
    queryKey: ["credit-note-preview", body],
    queryFn: () => apiPost<NoteTotals>("/credit-notes/preview", body),
    enabled: body !== null,
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
}

export function useCreditNote(id: string | undefined) {
  return useQuery({
    queryKey: ["credit-note", id],
    queryFn: () => apiGet<CreditNoteDetail>(`/credit-notes/${enc(id ?? "")}`),
    enabled: id !== undefined,
    retry: false,
  });
}

export function useCreditBalance(id: string, enabled = true) {
  return useQuery({
    queryKey: ["credit-note-balance", id],
    queryFn: () => apiGet<CreditBalance>(`/credit-notes/${enc(id)}/balance`),
    enabled,
    retry: false,
  });
}

export function useCreditNoteList() {
  return useQuery({
    queryKey: ["credit-notes", { invoiceId: null, status: null }],
    queryFn: () => apiGet<CreditNoteRow[]>("/credit-notes"),
  });
}

export function useRefunds(id: string) {
  return useQuery({ queryKey: ["credit-note-refunds", id], queryFn: () => apiGet<RefundRecord[]>(`/credit-notes/${enc(id)}/refunds`) });
}

export function useApplications(id: string) {
  return useQuery({ queryKey: ["credit-note-applications", id], queryFn: () => apiGet<ApplicationRecord[]>(`/credit-notes/${enc(id)}/applications`) });
}

export function useFinalizedInvoices(businessId: string | null) {
  return useQuery({
    queryKey: ["invoices", "finalized", businessId],
    queryFn: () => apiGet<FinalizedInvoiceRow[]>("/invoices", { status: "FINALIZED", businessId: businessId ?? undefined }),
  });
}

export function createNote(body: NoteBody): Promise<{ id: string; number: string }> {
  return apiPost("/credit-notes", body);
}

export function finalizeNote(id: string, flags: PostingFlags): Promise<unknown> {
  return apiPost(`/credit-notes/${enc(id)}/finalize`, flags);
}

/** After any posting call: everything that shows an invoice, a note, a payment or a statement is stale. */
export async function refreshAfterPosting(client: QueryClient, invoiceId: string, noteId?: string): Promise<void> {
  await Promise.all([
    client.invalidateQueries({ queryKey: ["invoices"] }),
    client.invalidateQueries({ queryKey: ["invoice", invoiceId] }),
    client.invalidateQueries({ queryKey: ["invoice-returnable", invoiceId] }),
    client.invalidateQueries({ queryKey: ["credit-notes"] }),
    client.invalidateQueries({ queryKey: ["receivables"] }),
    client.invalidateQueries({ queryKey: ["payments"] }),
    client.invalidateQueries({ queryKey: ["customer-statement"] }),
    client.invalidateQueries({ queryKey: projectKeys.all }),
    ...(noteId === undefined
      ? []
      : [
          client.invalidateQueries({ queryKey: ["credit-note", noteId] }),
          client.invalidateQueries({ queryKey: ["credit-note-balance", noteId] }),
          client.invalidateQueries({ queryKey: ["credit-note-refunds", noteId] }),
          client.invalidateQueries({ queryKey: ["credit-note-applications", noteId] }),
        ]),
  ]);
}
