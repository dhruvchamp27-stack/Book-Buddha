import type { RegisterDocument, RegisterRow } from "./api.js";

/**
 * The plain-words kind of entry. The Type chip still reads the entry's description, which the server writes in
 * fixed words ("Payment for invoice ...", "Receipt voucher ..."). Nothing here touches money.
 */
const stripUndo = (d: string): string => d.replace(/^Undo:\s*/, "");

/** The plain-words kind of entry, for the Type chip. */
export function typeLabel(row: Pick<RegisterRow, "sourceType" | "description" | "inPaise" | "isReversal">): string {
  const d = stripUndo(row.description);
  let base: string;
  switch (row.sourceType) {
    case "INVOICE":
      if (/^Payment for invoice/i.test(d)) base = "Invoice payment";
      else if (/^Refund of credit note/i.test(d)) base = "Credit note refund";
      else base = "Invoice";
      break;
    case "PURCHASE_BILL":
      base = /^Supplier refund/i.test(d) ? "Supplier refund" : "Bill";
      break;
    case "SUPPLIER_PAYMENT":
      base = "Bill payment";
      break;
    case "EXPENSE":
      base = "Expense";
      break;
    case "INTERNAL_TRANSFER":
      base = "Transfer";
      break;
    case "MONEY_VOUCHER":
      base = /^Receipt voucher/i.test(d) ? "Receipt voucher" : /^Payment voucher/i.test(d) ? "Payment voucher" : row.inPaise > 0 ? "Receipt voucher" : "Payment voucher";
      break;
    case "OPENING_BALANCE":
      base = "Opening balance";
      break;
    case "STOCK_MOVEMENT":
      base = "Stock entry";
      break;
    default:
      base = "Other entry";
  }
  return row.isReversal ? `${base} reversal` : base;
}

/** Where the source document opens, read-only. The server names the document; nothing is read from the description. */
export function documentPath(doc: RegisterDocument | null): string | null {
  if (doc === null || doc.id === "") return null;
  const id = encodeURIComponent(doc.id);
  switch (doc.kind) {
    case "INVOICE":
      return `/invoices/${id}`;
    case "PURCHASE_BILL":
      return `/bills/${id}`;
    case "EXPENSE":
      return `/expenses/${id}`;
    case "VOUCHER":
      return `/banking/vouchers/${id}`;
    case "INTERNAL_TRANSFER":
      return `/banking/transfers/${id}`;
    default:
      return null;
  }
}
