import type { SettlementBody } from "../invoices/editor/settlements.js";
import type { NoteBody, NoteLineBody, ReturnableLine } from "./api.js";

/** Return quantity as typed. "" and "0" mean "not returning this line". null = not a whole number. */
export function parseQty(text: string): number | null {
  const t = text.trim();
  if (t === "") return 0;
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return Number.isSafeInteger(n) ? n : null;
}

/** The plain message under a quantity box, or undefined when it is fine. */
export function qtyProblem(line: ReturnableLine, text: string): string | undefined {
  const n = parseQty(text);
  if (n === null) return "Enter a whole number.";
  if (n > line.returnableQuantity) return `Only ${line.returnableQuantity} can still be returned`;
  return undefined;
}

export const lineKey = (line: ReturnableLine, index: number): string => String(line.invoiceLineId ?? `row${index}`);

/** The lines being returned (quantity above zero), in table order, with the keys they came from. */
export function chosenLines(returnable: readonly ReturnableLine[], qty: Readonly<Record<string, string>>): Array<{ key: string; line: NoteLineBody }> {
  const out: Array<{ key: string; line: NoteLineBody }> = [];
  returnable.forEach((r, i) => {
    const key = lineKey(r, i);
    const n = parseQty(qty[key] ?? "");
    if (n === null || n <= 0) return;
    out.push({
      key,
      line: {
        ...(r.itemId === null ? {} : { itemId: r.itemId }),
        description: r.description,
        quantity: n,
        unitPricePaise: r.unitPricePaise,
        ...(r.taxRateBasisPoints === null ? {} : { taxRateBasisPoints: r.taxRateBasisPoints }),
        ...(r.invoiceLineId === null ? {} : { invoiceLineId: r.invoiceLineId }),
      },
    });
  });
  return out;
}

/** True when any typed quantity is invalid or above what can still be returned. */
export function anyQtyProblem(returnable: readonly ReturnableLine[], qty: Readonly<Record<string, string>>): boolean {
  return returnable.some((r, i) => qtyProblem(r, qty[lineKey(r, i)] ?? "") !== undefined);
}

/**
 * The body for the server. A preview only asks for totals: the server still wants a reason, so it gets a stand-in,
 * and neither reason nor date is sent, so typing them never triggers a new preview.
 */
export function noteBody(input: {
  invoiceId: string;
  reason: string;
  noteDate: string;
  returnable: readonly ReturnableLine[];
  qty: Readonly<Record<string, string>>;
  forPreview?: boolean;
  /** Rows ready to send (see usableSettlements). */
  settlements?: readonly SettlementBody[];
}): { body: NoteBody; keys: string[] } {
  const chosen = chosenLines(input.returnable, input.qty);
  const preview = input.forPreview === true;
  return {
    keys: chosen.map((c) => c.key),
    body: {
      invoiceId: input.invoiceId,
      reason: preview ? "Return" : input.reason.trim(),
      ...(preview || input.noteDate === "" ? {} : { noteDate: input.noteDate }),
      lines: chosen.map((c) => c.line),
      ...(input.settlements === undefined || input.settlements.length === 0 ? {} : { subscriptionSettlements: [...input.settlements] }),
    },
  };
}
