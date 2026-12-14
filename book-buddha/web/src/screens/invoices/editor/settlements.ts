import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../../../lib/api.js";
import { formatRupees, parseRupees } from "../../../lib/format.js";

/**
 * "Previous subscription balance" rows, shared by the invoice and credit-note editors.
 * Every figure shown for a line is the server's; here an amount is only typed in, parsed to paise and sent.
 */

export type SettlementMode = "invoice" | "credit-note";

/** One row as typed: the picked subscription line and the amount (rupees, text). */
export interface SettlementRow {
  /** Stable key for React and element ids; never sent. */
  key: string;
  /** The subscription invoice line's id as text; "" until one is picked. */
  invoiceLineId: string;
  amount: string;
}

/** One entry of the request body: `subscriptionSettlements`. */
export interface SettlementBody {
  invoiceLineId: number;
  amountPaise: number;
}

/** One open line of GET /subscription-lines?customerId=. Negative toCollectOrPayBackPaise = collect; positive = pay back. */
export interface SubscriptionLineOption {
  invoiceLineId: number;
  invoiceId: string;
  invoiceNumber: string;
  itemId: string;
  itemName: string;
  periodFrom: string;
  periodTo: string;
  toCollectOrPayBackPaise: number;
  balancePaise: number;
}

let counter = 0;
export function newSettlementRow(): SettlementRow {
  counter += 1;
  return { key: `s${counter}`, invoiceLineId: "", amount: "" };
}

export function settlementRowsFrom(saved: ReadonlyArray<SettlementBody> | undefined): SettlementRow[] {
  return (saved ?? []).map((s) => ({ key: newSettlementRow().key, invoiceLineId: String(s.invoiceLineId), amount: formatRupees(s.amountPaise) }));
}

/** Text typed by a person ("-60", "1,234.50") -> signed paise, or null when it is not an amount. Parsing only, no sums. */
export function parseSignedRupees(text: string): number | null {
  const t = text.trim().replace(/^[−–]/, "-");
  const negative = t.startsWith("-");
  const paise = parseRupees(negative || t.startsWith("+") ? t.slice(1).trim() : t);
  if (paise === null) return null;
  return negative && paise !== 0 ? -paise : paise;
}

/** The wording of a line's current balance, as the server worked it out. */
export function balanceWording(paise: number): string {
  if (paise < 0) return `₹${formatRupees(-paise)} to collect`;
  if (paise > 0) return `₹${formatRupees(paise)} to pay back`;
  return "nothing due";
}

export function optionLabel(o: SubscriptionLineOption, customerName: string): string {
  return `${customerName} · ${o.invoiceNumber} · ${o.itemName} · ${balanceWording(o.toCollectOrPayBackPaise)}`;
}

/**
 * The amount to prefill when a line is picked.
 * Invoice: the line's figure flipped to the collect sign (-12000 to collect -> "120.00"; +6000 to pay back -> "-60.00").
 * Credit note: positive only, so the pay-back figure when there is one, else blank.
 */
export function prefillAmount(o: SubscriptionLineOption, mode: SettlementMode): string {
  const v = o.toCollectOrPayBackPaise;
  if (mode === "credit-note") return v > 0 ? formatRupees(v) : "";
  return v === 0 ? "" : formatRupees(-v);
}

export const rowId = (key: string, part: "line" | "amount"): string => `set-${key}-${part}`;

/** The rows that are ready to send (a line picked and a usable amount), in order. */
export function usableSettlements(rows: readonly SettlementRow[], mode: SettlementMode): SettlementBody[] {
  const out: SettlementBody[] = [];
  for (const r of rows) {
    const paise = parseSignedRupees(r.amount);
    if (r.invoiceLineId === "" || paise === null || paise === 0 || (mode === "credit-note" && paise < 0)) continue;
    out.push({ invoiceLineId: Number(r.invoiceLineId), amountPaise: paise });
  }
  return out;
}

/** Field errors for the rows, keyed by element id (see rowId). */
export function settlementErrors(rows: readonly SettlementRow[], mode: SettlementMode): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const r of rows) {
    if (r.invoiceLineId === "") errors[rowId(r.key, "line")] = "Choose a subscription line.";
    const paise = parseSignedRupees(r.amount);
    if (paise === null) errors[rowId(r.key, "amount")] = mode === "credit-note" ? "Enter rupees, like 150 or 150.50." : "Enter rupees, like 150 or -50.";
    else if (paise === 0 || (mode === "credit-note" && paise < 0)) errors[rowId(r.key, "amount")] = "Enter an amount above zero.";
  }
  return errors;
}

export function useSubscriptionLines(customerId: string, businessId: string) {
  return useQuery({
    queryKey: ["subscription-lines", customerId, businessId],
    queryFn: () => apiGet<SubscriptionLineOption[]>("/subscription-lines", { customerId, businessId: businessId === "" ? undefined : businessId }),
    select: (d) => (Array.isArray(d) ? d : []),
    enabled: customerId !== "",
    retry: false,
  });
}
