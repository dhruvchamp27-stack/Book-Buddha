import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { apiGet, apiPost } from "../../lib/api.js";
import { projectKeys } from "../projects/api.js";
import type { PostingFlags } from "../../lib/posting.js";
import { dayDiff } from "../invoices/api.js";
import { useSuppliers } from "../suppliers/api.js";

export type BillStatus = "DRAFT" | "FINALIZED" | "CANCELLED";

export interface BillLine {
  itemId?: string;
  description: string;
  quantity: number;
  unitPricePaise: number;
  taxRateBasisPoints?: number;
}

/** One bill, as GET /purchase-bills and GET /purchase-bills/:id send it. Every amount is the server's integer paise. */
export interface PurchaseBill {
  id: string;
  businessId: string;
  supplierId: string;
  /** The supplier's own bill number, typed from the paper (S17-4c). */
  number: string;
  supplierInvoiceNumber: string | null;
  billDate: string;
  dueDate: string | null;
  notes: string | null;
  taxType: "NONE" | "CGST_SGST" | "IGST";
  taxRateBasisPoints: number;
  paymentAccount: "CASH" | "PAYABLES";
  status: BillStatus;
  projectId?: string;
  lines: BillLine[];
  subtotalPaise: number;
  discountPaise: number;
  extraChargePaise: number;
  taxablePaise: number;
  taxPaise: number;
  roundOffPaise: number;
  totalPaise: number;
  /** Payments + settlement discount + opening-credit uses, all server figures. */
  paidPaise: number;
  moneyAccount: string | null;
  paymentMode: string | null;
  paymentReference: string | null;
  beforeOpening: boolean;
  cancellationReason: string | null;
}

/** GET /supplier-payments?billId= */
export interface BillPaymentRow {
  id: string;
  billId: string | null;
  amountPaise: number;
  settlementDiscountPaise?: number;
  paidAt: string;
  cancelledAt: string | null;
  cancellationReason: string | null;
  moneyAccount?: string | null;
  paymentMode?: string | null;
  paymentReference?: string | null;
}

/** GET /purchase-returns?billId= */
export interface BillReturnRow {
  id: string;
  billId: string;
  number: string;
  returnDate: string;
  status: BillStatus;
  valuePaise: number;
  postedValuePaise: number;
}

/** The state a bill shows in the list: what it is, never colour alone. */
export type BillState = "DRAFT" | "UNPAID" | "PARTLY_PAID" | "PAID" | "CANCELLED";
export type BillTabKey = "all" | "draft" | "unpaid" | "overdue" | "paid" | "cancelled";

export const TAB_LABELS: ReadonlyArray<readonly [BillTabKey, string]> = [
  ["all", "All"],
  ["draft", "Draft"],
  ["unpaid", "Unpaid"],
  ["overdue", "Overdue"],
  ["paid", "Paid"],
  ["cancelled", "Cancelled"],
];

/** The server's figures for one bill: GET /purchase-bills/balances (one row per bill) and GET /purchase-bills/:id/totals. */
export interface BillBalance {
  paidPaise: number;
  returnedPaise: number;
  creditUsedPaise: number;
  /** What is still owed, worked out by the server (0 for a draft, cancelled or paid-now bill). */
  balanceDuePaise: number;
}

/** A bill with the server's balance joined on. Nothing here is computed in the browser. */
export type BillRow = PurchaseBill & { balanceDuePaise: number; returnedPaise: number; creditUsedPaise: number };

/** The state a bill shows, read off the server's balance: nothing owed is PAID; part-settled is PARTLY_PAID. */
export function billState(bill: Pick<BillRow, "status" | "paidPaise" | "balanceDuePaise">): BillState {
  if (bill.status === "DRAFT") return "DRAFT";
  if (bill.status === "CANCELLED") return "CANCELLED";
  if (bill.balanceDuePaise <= 0) return "PAID";
  return bill.paidPaise > 0 ? "PARTLY_PAID" : "UNPAID";
}

/**
 * What the Paid figure shows. A bill paid at the time of posting has no supplier payment, so the server's
 * `paidPaise` is 0: show the bill's own total instead (a selection of a server figure, as for paid-now expenses).
 * Draft and cancelled: nothing paid.
 */
export function billPaid(bill: Pick<BillRow, "status" | "paymentAccount" | "totalPaise" | "paidPaise">): number {
  if (bill.status !== "FINALIZED") return 0;
  return bill.paymentAccount === "CASH" ? bill.totalPaise : bill.paidPaise;
}

const isOwing = (s: BillState): boolean => s === "UNPAID" || s === "PARTLY_PAID";

/** Days past due on the app's date (never the system clock); null when not overdue or unknown. */
export function overdueDays(bill: BillRow, today: string | undefined): number | null {
  if (!today || !bill.dueDate || !isOwing(billState(bill))) return null;
  const late = dayDiff(bill.dueDate, today);
  return late > 0 ? late : null;
}

export function matchesTab(bill: BillRow, tab: BillTabKey, today: string | undefined): boolean {
  const s = billState(bill);
  switch (tab) {
    case "all":
      return true;
    case "draft":
      return s === "DRAFT";
    case "unpaid":
      return isOwing(s);
    case "overdue":
      return overdueDays(bill, today) !== null;
    case "paid":
      return s === "PAID";
    case "cancelled":
      return s === "CANCELLED";
  }
}

export function tabCounts(bills: readonly BillRow[], today: string | undefined): Record<BillTabKey, number> {
  const counts: Record<BillTabKey, number> = { all: 0, draft: 0, unpaid: 0, overdue: 0, paid: 0, cancelled: 0 };
  for (const bill of bills) for (const [key] of TAB_LABELS) if (matchesTab(bill, key, today)) counts[key] += 1;
  return counts;
}

/** Search (bill no., supplier's invoice no., supplier name) and the supplier filter. The tab is applied separately. */
export function filterBills(
  bills: readonly BillRow[],
  filter: { search?: string; supplierId?: string },
  supplierNames: ReadonlyMap<string, string>,
): BillRow[] {
  const q = filter.search?.trim().toLowerCase() ?? "";
  return bills.filter((bill) => {
    if (filter.supplierId && bill.supplierId !== filter.supplierId) return false;
    if (q === "") return true;
    return [bill.number, bill.supplierInvoiceNumber, supplierNames.get(bill.supplierId)]
      .filter((x): x is string => typeof x === "string")
      .join(" ")
      .toLowerCase()
      .includes(q);
  });
}

export const listBills = (params: { businessId?: string | undefined; supplierId?: string | undefined; status?: BillStatus | undefined } = {}): Promise<PurchaseBill[]> =>
  apiGet<PurchaseBill[]>("/purchase-bills", params);

export const getBill = (id: string): Promise<PurchaseBill> => apiGet<PurchaseBill>(`/purchase-bills/${encodeURIComponent(id)}`);

/** Post a draft. `flags` are the confirmations from lib/posting.ts (usePostingConfirm supplies them on a retry). */
export const finalizeBill = (id: string, flags: PostingFlags = {}): Promise<{ journalEntry: unknown }> =>
  apiPost<{ journalEntry: unknown }>(`/purchase-bills/${encodeURIComponent(id)}/finalize`, flags);

/** Cancel with reversal; the reason is optional. The server's refusal text arrives as an ApiError. */
export const cancelBill = (id: string, reason?: string): Promise<{ reversalEntry: unknown }> => {
  const trimmed = reason?.trim() ?? "";
  return apiPost<{ reversalEntry: unknown }>(`/purchase-bills/${encodeURIComponent(id)}/cancel`, trimmed === "" ? {} : { reason: trimmed });
};

/** The bills (GET /purchase-bills) with the server's balance for each (GET /purchase-bills/balances), joined by id. */
export async function listBillRows(businessId: string | undefined): Promise<BillRow[]> {
  const [bills, balances] = await Promise.all([listBills({ businessId }), apiGet<Array<BillBalance & { id: string }>>("/purchase-bills/balances", { businessId })]);
  const byId = new Map(balances.map((b) => [b.id, b]));
  return bills.map((bill) => {
    const b = byId.get(bill.id);
    if (b === undefined) throw new Error(`No balance came back for bill ${bill.number}.`);
    return { ...bill, paidPaise: b.paidPaise, returnedPaise: b.returnedPaise, creditUsedPaise: b.creditUsedPaise, balanceDuePaise: b.balanceDuePaise };
  });
}

/** One bill with the server's balance for it (GET /purchase-bills/:id/totals). */
export async function getBillRow(id: string): Promise<BillRow> {
  const [bill, totals] = await Promise.all([getBill(id), apiGet<BillBalance>(`/purchase-bills/${encodeURIComponent(id)}/totals`)]);
  return { ...bill, paidPaise: totals.paidPaise, returnedPaise: totals.returnedPaise, creditUsedPaise: totals.creditUsedPaise, balanceDuePaise: totals.balanceDuePaise };
}

export const billsKey = (businessId: string | null | undefined) => ["purchase-bills", businessId ?? null] as const;
export const billKey = (id: string | undefined) => ["purchase-bill", id] as const;

export function useBills(businessId: string | undefined) {
  return useQuery({ queryKey: billsKey(businessId), queryFn: () => listBillRows(businessId) });
}

export function useBill(id: string | undefined) {
  return useQuery({ queryKey: billKey(id), queryFn: () => getBillRow(id ?? ""), enabled: id !== undefined, retry: false });
}

export function useBillPayments(billId: string) {
  return useQuery({ queryKey: ["supplier-payments", { billId }], queryFn: () => apiGet<BillPaymentRow[]>("/supplier-payments", { billId }) });
}

export function useBillReturns(billId: string) {
  return useQuery({ queryKey: ["purchase-returns", { billId }], queryFn: () => apiGet<BillReturnRow[]>("/purchase-returns", { billId }) });
}

/** Supplier names by id (the whole company list, active and inactive). */
export function useSupplierNames(companyId: string | null): Map<string, string> {
  const { data } = useSuppliers(companyId);
  return useMemo(() => new Map((data ?? []).map((s) => [s.id, s.name])), [data]);
}

/** Everything a posted, cancelled or paid bill touches, refreshed after it changes. */
export async function refreshAfterBillChange(client: ReturnType<typeof useQueryClient>, id: string): Promise<void> {
  await Promise.all([
    client.invalidateQueries({ queryKey: ["purchase-bills"] }),
    client.invalidateQueries({ queryKey: billKey(id) }),
    client.invalidateQueries({ queryKey: ["supplier-payments"] }),
    client.invalidateQueries({ queryKey: ["audit-events", id] }),
    client.invalidateQueries({ queryKey: ["payables"] }),
    client.invalidateQueries({ queryKey: ["supplier-statement"] }),
    client.invalidateQueries({ queryKey: projectKeys.all }),
  ]);
}

export function useCancelBill(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) => cancelBill(id, reason),
    onSuccess: () => refreshAfterBillChange(client, id),
  });
}
