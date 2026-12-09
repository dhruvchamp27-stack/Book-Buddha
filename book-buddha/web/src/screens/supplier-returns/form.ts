import { formatRupees } from "../../lib/format.js";
import type { BillForReturn, BillLine, PurchaseReturn, ReturnLineBody, ReturnPreview } from "./api.js";

/** One bill line with how much of it can still go back. Quantities only: no money is worked out here. */
export interface ReturnableRow {
  key: string;
  line: BillLine;
  boughtQuantity: number;
  returnedQuantity: number;
  returnableQuantity: number;
  /** For display. The bill line's own rate, else the bill's rate (0 when the bill has no GST). */
  gstBasisPoints: number;
}

/**
 * Items are matched the way the server matches them: an item and its price are one lot; a line with no item
 * is matched on its description. Only returns that are posted count.
 */
const lotKey = (l: { itemId?: string | undefined; description: string; unitPricePaise: number }): string =>
  l.itemId !== undefined ? `item|${l.itemId}|${l.unitPricePaise}` : `text|${l.description.trim().toLowerCase()}`;

export function returnableRows(bill: BillForReturn, returns: readonly PurchaseReturn[]): ReturnableRow[] {
  const returned = new Map<string, number>();
  for (const r of returns) {
    if (r.status !== "FINALIZED") continue;
    for (const l of r.lines) returned.set(lotKey(l), (returned.get(lotKey(l)) ?? 0) + l.quantity);
  }
  // Two bill lines of one lot share what has gone back: the earlier line is used up first.
  const left = new Map(returned);
  return bill.lines.map((line, i) => {
    const key = lotKey(line);
    const pool = left.get(key) ?? 0;
    const already = Math.min(pool, line.quantity);
    left.set(key, pool - already);
    const rate = bill.taxType === "NONE" ? 0 : (line.taxRateBasisPoints ?? bill.taxRateBasisPoints);
    return {
      key: `line${i}`,
      line,
      boughtQuantity: line.quantity,
      returnedQuantity: already,
      returnableQuantity: line.quantity - already,
      gstBasisPoints: rate,
    };
  });
}

/** Return quantity as typed. "" and "0" mean "not returning this line". null = not a whole number. */
export function parseQty(text: string): number | null {
  const t = text.trim();
  if (t === "") return 0;
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return Number.isSafeInteger(n) ? n : null;
}

/** The plain message under a quantity box, or undefined when it is fine. */
export function qtyProblem(row: ReturnableRow, text: string): string | undefined {
  const n = parseQty(text);
  if (n === null) return "Enter a whole number.";
  if (n > row.returnableQuantity) return `Only ${row.returnableQuantity} can still be returned`;
  return undefined;
}

export function anyQtyProblem(rows: readonly ReturnableRow[], qty: Readonly<Record<string, string>>): boolean {
  return rows.some((r) => qtyProblem(r, qty[r.key] ?? "") !== undefined);
}

/** The lines being returned (quantity above zero). Each goes back at the bill's own price. */
export function chosenLines(rows: readonly ReturnableRow[], qty: Readonly<Record<string, string>>): ReturnLineBody[] {
  const out: ReturnLineBody[] = [];
  for (const r of rows) {
    const n = parseQty(qty[r.key] ?? "");
    if (n === null || n <= 0) continue;
    out.push({
      ...(r.line.itemId === undefined ? {} : { itemId: r.line.itemId }),
      description: r.line.description,
      quantity: n,
      unitPricePaise: r.line.unitPricePaise,
      // Only a rate the bill line carries itself; otherwise the server takes the bill's rate.
      ...(r.line.taxRateBasisPoints === undefined || r.line.taxRateBasisPoints === null ? {} : { taxRateBasisPoints: r.line.taxRateBasisPoints }),
    });
  }
  return out;
}

/** "18%", "2.5%", "0%". */
export const gstWords = (basisPoints: number): string => `${Number((basisPoints / 100).toFixed(2))}%`;

/**
 * What a return does, in the server's own figures: the part that lowers what is owed on the bill and the part that
 * becomes credit with the supplier. Nothing is added or taken off here.
 */
export function effectWords(f: ReturnPreview, supplier: string): string {
  const owed = f.fromPayablesPaise > 0 ? `This reduces what you owe ${supplier} by ₹${formatRupees(f.fromPayablesPaise)}.` : "";
  const credit = f.toSupplierCreditsPaise > 0 ? `This gives you ₹${formatRupees(f.toSupplierCreditsPaise)} credit with ${supplier}.` : "";
  return [owed, credit].filter((t) => t !== "").join(" ") || `This return has no effect on what you owe ${supplier}.`;
}
