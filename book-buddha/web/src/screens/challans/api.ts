import { useQuery, type QueryClient } from "@tanstack/react-query";
import { ApiError, apiGet, apiPost, apiPut } from "../../lib/api.js";
import type { PostingFlags } from "../../lib/posting.js";

export type ChallanStatus = "DRAFT" | "FINALIZED" | "CANCELLED";

/** One line of a challan. The server prices the challan; the rate and amount are never shown on these screens. */
export interface ChallanLine {
  id: string;
  invoiceLineId: number;
  itemId: string;
  itemName: string;
  copies: number;
}

/** GET /challans (rows) and GET /challans/:id. */
export interface Challan {
  id: string;
  businessId: string;
  customerId: string;
  invoiceId: string;
  invoiceNumber: string | null;
  customerName: string | null;
  number: string;
  challanDate: string;
  status: ChallanStatus;
  notes: string | null;
  cancelReason: string | null;
  lines: ChallanLine[];
}

export interface ChallanFilter {
  businessId?: string | undefined;
  customerId?: string | undefined;
  invoiceId?: string | undefined;
  invoiceLineId?: string | undefined;
  status?: ChallanStatus | undefined;
}

/** GET /invoices/:id/subscription: one entry per subscription line. delivered / pending count finalised challans only. */
export interface DeliveryLine {
  invoiceLineId: number;
  itemId: string;
  itemName: string;
  ordered: number;
  delivered: number;
  pending: number;
}

/** GET /subscription-lines?customerId=: a customer's open subscription lines (used here only to list their invoices). */
export interface OpenSubscriptionLine {
  invoiceLineId: number;
  invoiceId: string;
  invoiceNumber: string;
}

export interface ChallanBody {
  challanDate: string;
  /** On update, null clears the notes. */
  notes?: string | null;
  lines: Array<{ invoiceLineId: number; copies: number }>;
}

const enc = encodeURIComponent;

export const challanKeys = {
  all: ["challans"] as const,
  one: (id: string | undefined) => ["challan", id] as const,
};

export function useChallans(filter: ChallanFilter) {
  return useQuery({
    queryKey: [...challanKeys.all, filter],
    queryFn: () => apiGet<Challan[]>("/challans", { ...filter }),
  });
}

export function useChallan(id: string | undefined) {
  return useQuery({
    queryKey: challanKeys.one(id),
    queryFn: () => apiGet<Challan>(`/challans/${enc(id ?? "")}`),
    enabled: id !== undefined,
    retry: false,
  });
}

export function useDelivery(invoiceId: string | undefined) {
  return useQuery({
    queryKey: ["invoice-subscription", invoiceId],
    queryFn: () => apiGet<DeliveryLine[]>(`/invoices/${enc(invoiceId ?? "")}/subscription`),
    enabled: invoiceId !== undefined && invoiceId !== "",
    retry: false,
    gcTime: 0,
  });
}

export function useOpenSubscriptionLines(customerId: string) {
  return useQuery({
    queryKey: ["subscription-lines", customerId],
    queryFn: () => apiGet<OpenSubscriptionLine[]>("/subscription-lines", { customerId }),
    enabled: customerId !== "",
    retry: false,
  });
}

export function createChallan(body: ChallanBody & { businessId: string; customerId: string; invoiceId: string }): Promise<Challan> {
  return apiPost("/challans", body);
}

export function updateChallan(id: string, body: ChallanBody): Promise<Challan> {
  return apiPut(`/challans/${enc(id)}`, body);
}

export function finalizeChallan(id: string, flags: PostingFlags): Promise<Challan> {
  return apiPost(`/challans/${enc(id)}/finalize`, flags);
}

export function cancelChallan(id: string, reason: string): Promise<Challan> {
  return apiPost(`/challans/${enc(id)}/cancel`, { reason });
}

/** After any challan write: the lists, this challan, and the delivered / pending figures are stale. */
export async function refreshChallans(client: QueryClient, invoiceId: string, id?: string): Promise<void> {
  await Promise.all([
    client.invalidateQueries({ queryKey: challanKeys.all }),
    client.invalidateQueries({ queryKey: ["invoice-subscription", invoiceId] }),
    client.invalidateQueries({ queryKey: ["subscription-lines"] }),
    client.invalidateQueries({ queryKey: ["invoices"] }),
    client.invalidateQueries({ queryKey: ["reports"] }),
    ...(id === undefined ? [] : [client.invalidateQueries({ queryKey: challanKeys.one(id) })]),
  ]);
}

/** The server's short message for a refusal (over-delivery, locked year...); a generic line for anything else. */
export const plainError = (e: unknown): string =>
  e instanceof ApiError && e.status < 500 ? e.message : "Something went wrong. Try again.";

/** The few fields of GET /invoices/:id a challan needs: who it is for, and the copies per issue of each subscription line, by line id. */
export interface ChallanInvoice {
  id: string;
  number: string;
  businessId: string;
  customerId: string;
  status: string;
  lines: Array<{ id: string | number; copiesPerIssue?: number }>;
}

export function useChallanInvoice(invoiceId: string | undefined) {
  return useQuery({
    queryKey: ["challan-invoice", invoiceId],
    queryFn: () => apiGet<ChallanInvoice>(`/invoices/${enc(invoiceId ?? "")}`),
    enabled: invoiceId !== undefined && invoiceId !== "",
    retry: false,
  });
}
