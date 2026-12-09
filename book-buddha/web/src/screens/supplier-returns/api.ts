import { useQuery, type QueryClient } from "@tanstack/react-query";
import { ApiError, apiGet, apiPost } from "../../lib/api.js";
import type { PostingFlags } from "../../lib/posting.js";

/** One line of a purchase bill, as GET /purchase-bills/:id sends it. */
export interface BillLine {
  itemId?: string;
  description: string;
  quantity: number;
  unitPricePaise: number;
  /** Absent or null = the bill's own rate applies. */
  taxRateBasisPoints?: number | null;
}

/** The parts of GET /purchase-bills/:id this screen uses. */
export interface BillForReturn {
  id: string;
  businessId: string;
  supplierId: string;
  number: string;
  billDate: string;
  taxType: "NONE" | "CGST_SGST" | "IGST";
  taxRateBasisPoints: number;
  paymentAccount: string;
  status: "DRAFT" | "FINALIZED" | "CANCELLED";
  lines: BillLine[];
}

export type ReturnStatus = "DRAFT" | "FINALIZED" | "CANCELLED";

/** GET /purchase-returns and /purchase-returns/:id. `valuePaise` is the server's figure for the goods, before GST. */
export interface PurchaseReturn {
  id: string;
  billId: string;
  number: string;
  reason: string;
  returnDate: string;
  status: ReturnStatus;
  lines: BillLine[];
  valuePaise: number;
  postedValuePaise: number;
}

/** GET /purchase-returns/:id/balance. Only a posted return has any. */
export interface ReturnBalance {
  creditPaise: number;
  refundedPaise: number;
  outstandingPaise: number;
}

/** GET /purchase-returns/:id/refunds */
export interface SupplierRefundRecord {
  id: string;
  amountPaise: number;
  date: string;
  moneyAccount: string;
  paymentMode: string | null;
  paymentReference: string | null;
  cancelledOn: string | null;
  cancellationReason: string | null;
}

/** One line of the body for POST /purchase-returns. No invoiceLineId: this route does not take one. */
export interface ReturnLineBody {
  itemId?: string;
  description: string;
  quantity: number;
  unitPricePaise: number;
  taxRateBasisPoints?: number | null;
}

export interface ReturnBody {
  billId: string;
  reason: string;
  returnDate: string;
  lines: ReturnLineBody[];
}

/** POST /purchase-returns/preview: the server's figures for a return nobody has saved. `fromPayables` reduces what is owed on the bill; `toSupplierCredits` becomes credit with the supplier. */
export interface ReturnPreview {
  totalPaise: number;
  fromPayablesPaise: number;
  toSupplierCreditsPaise: number;
}

export interface SupplierRefundBody {
  amountPaise: number;
  refundedOn: string;
  moneyAccount: string;
  paymentMode?: string;
  paymentReference?: string;
}

export interface AuditRow {
  action: string;
  entityId: string;
  occurredAt: string;
}

const enc = encodeURIComponent;

/** The server's own words for a refusal; anything else is a plain apology. */
export const plainError = (e: unknown): string =>
  e instanceof ApiError && e.status < 500 ? e.message : "Something went wrong. Your typing is kept. Try again.";

export function useBill(id: string | undefined) {
  return useQuery({
    queryKey: ["purchase-bill", id],
    queryFn: () => apiGet<BillForReturn>(`/purchase-bills/${enc(id ?? "")}`),
    enabled: id !== undefined && id !== "",
    retry: false,
  });
}

/** Every return on a bill (drafts and cancelled ones too; the caller counts only the posted ones). */
export function useBillReturns(billId: string | undefined) {
  return useQuery({
    queryKey: ["purchase-returns", { billId }],
    queryFn: () => apiGet<PurchaseReturn[]>("/purchase-returns", { billId }),
    select: (d) => (Array.isArray(d) ? d : []),
    enabled: billId !== undefined && billId !== "",
    retry: false,
    gcTime: 0,
  });
}

export function usePurchaseReturn(id: string | undefined) {
  return useQuery({
    queryKey: ["purchase-return", id],
    queryFn: () => apiGet<PurchaseReturn>(`/purchase-returns/${enc(id ?? "")}`),
    enabled: id !== undefined && id !== "",
    retry: false,
  });
}

export function useReturnBalance(id: string, enabled = true) {
  return useQuery({
    queryKey: ["purchase-return-balance", id],
    queryFn: () => apiGet<ReturnBalance>(`/purchase-returns/${enc(id)}/balance`),
    enabled,
    retry: false,
  });
}

export function useSupplierRefunds(id: string) {
  return useQuery({
    queryKey: ["purchase-return-refunds", id],
    queryFn: () => apiGet<SupplierRefundRecord[]>(`/purchase-returns/${enc(id)}/refunds`),
    retry: false,
  });
}

export function useReturnHistory(id: string) {
  return useQuery({
    queryKey: ["audit-events", id],
    queryFn: () => apiGet<AuditRow[]>("/audit-events", { entityId: id }),
    retry: false,
  });
}

/** The server's figures for the return as typed so far (already debounced by the caller; null = nothing to ask yet). */
export function useReturnPreview(body: Omit<ReturnBody, "reason"> | null) {
  return useQuery({
    queryKey: ["purchase-return-preview", body],
    queryFn: () => apiPost<ReturnPreview>("/purchase-returns/preview", body),
    enabled: body !== null,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
}

/** The body never carries a number: the server numbers the return. */
export function createReturn(body: ReturnBody): Promise<{ id: string; number: string }> {
  return apiPost("/purchase-returns", body);
}

export function finalizeReturn(id: string, flags: PostingFlags): Promise<unknown> {
  return apiPost(`/purchase-returns/${enc(id)}/finalize`, flags);
}

export function cancelReturn(id: string): Promise<unknown> {
  return apiPost(`/purchase-returns/${enc(id)}/cancel`, undefined);
}

export function postSupplierRefund(returnId: string, body: SupplierRefundBody, flags: PostingFlags): Promise<unknown> {
  return apiPost(`/purchase-returns/${enc(returnId)}/refunds`, { ...body, ...flags });
}

export function cancelSupplierRefund(refundId: string, reason: string | undefined): Promise<unknown> {
  return apiPost(`/supplier-refunds/${enc(refundId)}/cancel`, reason === undefined ? {} : { reason });
}

export interface ReturnAndRefundResult {
  purchaseReturnId: string;
  refundId: string;
  balance?: ReturnBalance;
}

export function returnAndRefund(
  body: ReturnBody & { moneyAccount: string; paymentMode?: string; paymentReference?: string },
  flags: PostingFlags,
): Promise<ReturnAndRefundResult> {
  return apiPost("/purchase-returns/return-and-refund", { ...body, ...flags });
}

/**
 * After any posting call a return touches the bill, what is owed to the supplier, stock, the books and the money
 * accounts. Other screens use their own query keys, so everything on screen is marked stale; only what is open refetches.
 */
export async function refreshAfterReturn(client: QueryClient): Promise<void> {
  await client.invalidateQueries();
}
