import { useQuery, type QueryClient } from "@tanstack/react-query";
import { apiGet, apiPost } from "../../lib/api.js";
import type { PostingFlags } from "../../lib/posting.js";
import type { PurchaseBill } from "../bills/api.js";

export type SupplierCreditKind = "PURCHASE_RETURN" | "OPENING_CREDIT";

/** One row of GET /suppliers/:id/credits. Every figure is the server's. */
export interface SupplierCreditRow {
  kind: SupplierCreditKind;
  id: string;
  /** The return's number; an opening credit has none. */
  number: string | null;
  date: string;
  totalPaise: number;
  leftPaise: number;
  sourceBillId: string | null;
  sourceBillNumber: string | null;
}

/** An opening supplier credit, the only kind that can be used on a bill or refunded here. */
export interface OpeningCreditSource {
  id: string;
  label: string;
  /** The server's figure for what is still left. */
  leftPaise: number;
  supplierId: string;
}

/** GET /opening-supplier-credits/:id/receipts: a refund received from the supplier (cancelled ones keep their row). */
export interface ReceiptRow {
  id: string;
  amountPaise: number;
  date: string;
  moneyAccount: string;
  paymentMode: string | null;
  paymentReference: string | null;
  cancelledOn: string | null;
  cancellationReason: string | null;
}

/** GET /opening-supplier-credit-applications?businessId: a use of a credit on a bill (an undone use keeps its row). */
export interface UseRow {
  id: string;
  openingSupplierCreditId: string;
  billId: string;
  amountPaise: number;
  appliedOn: string;
  reversedOn: string | null;
}

/** GET /purchase-bills/balances?businessId: the server's own balance per bill. */
export interface BillBalanceRow {
  id: string;
  paidPaise: number;
  returnedPaise: number;
  creditUsedPaise: number;
  balanceDuePaise: number;
}

/** A posted bill of the supplier that still owes money, with the server's balance. */
export interface OpenBill {
  id: string;
  number: string;
  balanceDuePaise: number;
}

const enc = encodeURIComponent;

export function useSupplierCredits(supplierId: string | undefined, businessId: string | null, all: boolean, enabled = true) {
  return useQuery({
    queryKey: ["supplier-credits", "list", supplierId, businessId, all],
    queryFn: () => apiGet<SupplierCreditRow[]>(`/suppliers/${enc(supplierId ?? "")}/credits`, {
      businessId: businessId ?? undefined,
      ...(all ? { all: "true" } : {}),
    }),
    enabled: enabled && supplierId !== undefined && supplierId !== "",
    retry: false,
  });
}

/** The supplier's bills (any state), for naming the bill a use was made on. */
export function useSupplierBills(supplierId: string | undefined, businessId: string | null, enabled = true) {
  return useQuery({
    queryKey: ["purchase-bills", "supplier-credits", supplierId, businessId],
    queryFn: () => apiGet<PurchaseBill[]>("/purchase-bills", { supplierId, businessId: businessId ?? undefined }),
    enabled: enabled && supplierId !== undefined && supplierId !== "",
    retry: false,
    staleTime: 0,
  });
}

/** The supplier's posted bills that still owe something (server balance above zero). */
export function useOpenBills(supplierId: string | undefined, businessId: string | null) {
  return useQuery({
    queryKey: ["purchase-bills", "open-for-credit", supplierId, businessId],
    queryFn: async (): Promise<OpenBill[]> => {
      const [bills, balances] = await Promise.all([
        apiGet<PurchaseBill[]>("/purchase-bills", { supplierId, businessId: businessId ?? undefined, status: "FINALIZED" }),
        apiGet<BillBalanceRow[]>("/purchase-bills/balances", { businessId: businessId ?? undefined }),
      ]);
      const owed = new Map((Array.isArray(balances) ? balances : []).map((b) => [b.id, b.balanceDuePaise] as const));
      return (Array.isArray(bills) ? bills : [])
        .filter((b) => b.supplierId === supplierId && b.status === "FINALIZED")
        .map((b) => ({ id: b.id, number: b.number, balanceDuePaise: owed.get(b.id) ?? 0 }))
        .filter((b) => b.balanceDuePaise > 0);
    },
    enabled: supplierId !== undefined && supplierId !== "",
    retry: false,
    staleTime: 0,
  });
}

export function useCreditReceipts(creditId: string) {
  return useQuery({
    queryKey: ["supplier-credits", "receipts", creditId],
    queryFn: () => apiGet<ReceiptRow[]>(`/opening-supplier-credits/${enc(creditId)}/receipts`),
    retry: false,
  });
}

/** Uses of credit across the given businesses (the route lists one business at a time). */
export function useCreditUses(businessIds: readonly string[]) {
  return useQuery({
    queryKey: ["supplier-credits", "uses", businessIds],
    queryFn: async (): Promise<UseRow[]> => (await Promise.all(businessIds.map((businessId) => apiGet<UseRow[]>("/opening-supplier-credit-applications", { businessId })))).flat(),
    enabled: businessIds.length > 0,
    retry: false,
  });
}

export interface ReceiptBody {
  amountPaise: number;
  receivedOn: string;
  moneyAccount: string;
  paymentMode?: string;
  paymentReference?: string;
}

export function postReceipt(creditId: string, body: ReceiptBody, flags: PostingFlags): Promise<unknown> {
  return apiPost(`/opening-supplier-credits/${enc(creditId)}/receipts`, { ...body, ...flags });
}

export function postUse(creditId: string, body: { billId: string; amountPaise: number; appliedOn: string }, flags: PostingFlags): Promise<unknown> {
  return apiPost(`/opening-supplier-credits/${enc(creditId)}/applications`, { ...body, ...flags });
}

export function postUndoUse(applicationId: string, reversedOn: string, flags: PostingFlags): Promise<unknown> {
  return apiPost(`/opening-supplier-credit-applications/${enc(applicationId)}/undo`, { reversedOn, ...flags });
}

export function postCancelReceipt(receiptId: string, reason: string | undefined): Promise<unknown> {
  return apiPost(`/opening-supplier-credit-receipts/${enc(receiptId)}/cancel`, reason === undefined ? {} : { reason });
}

/** After any use, undo, refund or cancel: everything that shows supplier credit, a bill or a statement is stale. */
export async function refreshAfterSupplierCredit(client: QueryClient, ids: { billId?: string | undefined } = {}): Promise<void> {
  const keys: unknown[][] = [
    ["supplier-credits"], ["purchase-bills"], ["supplier-payments"], ["payables"], ["supplier-statement"], ["opening-supplier-credits"],
  ];
  if (ids.billId !== undefined) keys.push(["purchase-bill", ids.billId]);
  await Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey })));
}
