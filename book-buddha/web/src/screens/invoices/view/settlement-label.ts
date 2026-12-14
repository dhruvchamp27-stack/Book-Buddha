/** One "previous subscription balance" row as a document read returns it. The amount is the server's, signed (negative = given back). */
export interface SettlementView {
  invoiceLineId: number;
  amountPaise: number;
  /** Number of the invoice the settled line is on. */
  invoiceNumber?: string;
  /** The magazine's name. */
  itemName?: string;
}

/** "Previous subscription balance — INV-004/25-26 · Sunrise Monthly" (the parts the server could not name are left out). */
export function settlementLabel(s: SettlementView): string {
  const what = [s.invoiceNumber, s.itemName].filter((x): x is string => typeof x === "string" && x !== "").join(" · ");
  return what === "" ? "Previous subscription balance" : `Previous subscription balance — ${what}`;
}
