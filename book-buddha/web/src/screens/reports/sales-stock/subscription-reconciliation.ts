import { formatDate, formatRupees } from "../../../lib/format.js";
import type { Cell, Column, TableModel } from "./TableReport.js";
import { count, money, qty, text } from "./models.js";

type Rec = Record<string, unknown>;
const isRec = (x: unknown): x is Rec => typeof x === "object" && x !== null && !Array.isArray(x);
const str = (x: unknown): string | null => (typeof x === "string" ? x : null);
const idOf = (x: unknown): string | null => (typeof x === "string" && x !== "" ? x : typeof x === "number" ? String(x) : null);

const L = (label: string): Column => ({ label });
const R = (label: string): Column => ({ label, align: "right" });

/**
 * The server sends one signed figure: negative = the customer still owes us (to collect), positive = we owe them
 * (to pay back), 0 = settled. Only the wording is chosen here; the amount is the server's own.
 */
export function collectOrPayBack(paise: unknown, settled = true): Cell {
  if (typeof paise !== "number" || !Number.isSafeInteger(paise)) return { kind: "text", value: null, right: true };
  // 0 money due is "Settled" only when every issue is delivered too; otherwise nothing is due YET.
  if (paise === 0) return { kind: "text", value: settled ? "Settled" : "Nothing due", right: true };
  return { kind: "text", value: paise < 0 ? `₹${formatRupees(-paise)} to collect` : `₹${formatRupees(paise)} to pay back`, right: true };
}

const COLUMNS: Column[] = [
  L("Customer"), L("Invoice"), L("Magazine"), L("Period"), R("Copies/issue"), R("Issues"), R("Ordered"), R("Due"), R("Delivered"), R("Short"),
  R("Still to come"), R("Prepaid"), R("Delivered value"), R("Price effect"), R("Settled"), R("Balance"), R("Left to deliver"), R("To collect / pay back"),
];

/** GET /reports/subscription-reconciliation: a plain array, one row per subscription line. Nothing is added up here. */
export function subscriptionReconciliationModel(data: unknown): TableModel {
  const body = (Array.isArray(data) ? data.filter(isRec) : []).map((r): Cell[] => {
    // The server's "Not linked to a subscription" row: its label and Balance only, no links, every other column blank.
    if (r.unlinked === true) {
      const blank = (): Cell => ({ kind: "text", value: null });
      return [text(str(r.customerName)), blank(), text(str(r.itemName)), blank(), blank(), blank(), blank(), blank(), blank(), blank(), blank(),
        blank(), blank(), blank(), blank(), money(r.balancePaise), blank(), blank()];
    }
    const customerId = idOf(r.customerId);
    const invoiceId = idOf(r.invoiceId);
    const lineId = idOf(r.invoiceLineId);
    // The challan list is filtered to this one subscription line.
    const challans = lineId !== null ? `/challans?invoiceLineId=${encodeURIComponent(lineId)}` : undefined;
    const period = str(r.periodFrom) !== null && str(r.periodTo) !== null ? `${formatDate(str(r.periodFrom))} – ${formatDate(str(r.periodTo))}` : null;
    return [
      text(str(r.customerName), customerId !== null ? `/customers/${customerId}/statement` : undefined),
      text(str(r.invoiceNumber), invoiceId !== null ? `/invoices/${invoiceId}` : undefined),
      text(str(r.itemName)),
      text(period),
      qty(r.copiesPerIssue),
      count(r.issues),
      qty(r.ordered),
      qty(r.due),
      { ...qty(r.delivered), ...(challans !== undefined ? { to: challans } : {}) },
      qty(r.short),
      qty(r.stillToCome),
      money(r.prepaidPaise),
      money(r.deliveredValuePaise),
      { ...money(r.priceEffectPaise), ...(challans !== undefined ? { to: challans } : {}) },
      money(r.settledPaise),
      money(r.balancePaise),
      money(r.leftToDeliverPaise),
      collectOrPayBack(r.toCollectOrPayBackPaise, r.stillToCome === 0 && typeof r.delivered === "number" && typeof r.ordered === "number" && r.delivered >= r.ordered),
    ];
  });
  return { sections: [{ id: "subscription-reconciliation", columns: COLUMNS, rows: body }], wide: true };
}
