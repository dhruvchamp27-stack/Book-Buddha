import type { RegisterRow } from "./api.js";

/**
 * The register reply carries no document number and no party name, only the entry's description,
 * which the server writes in fixed words ("Payment for invoice INV-001", "Receipt voucher RV-0001" ...).
 * These helpers read those words; nothing here touches money.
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

const NUMBER_PATTERNS: readonly RegExp[] = [
  /^Payment for invoice (\S+)/i,
  /^Cancellation of invoice (\S+)/i,
  /^Invoice (\S+)/i,
  /^Refund of credit note (\S+)/i,
  /^Credit note (\S+)/i,
  /^Supplier payment for (\S+)/i,
  /^Purchase bill (\S+)/i,
  /^Expense (\S+)/i,
  /^(?:Receipt|Payment) voucher (\S+)/i,
  /^Internal transfer ([^:\s]+):/i,
];

/** The document number written into the description, or "" when there is none to read. */
export function numberOf(description: string): string {
  const d = stripUndo(description);
  for (const p of NUMBER_PATTERNS) {
    const m = p.exec(d);
    if (m?.[1] !== undefined) return m[1];
  }
  return "";
}

/**
 * Where the source document opens, read-only, when a screen for it exists.
 * Vouchers, transfers, opening balances and stock entries have no screen yet. A supplier payment's source id is a bill
 * OR an expense and the reply does not say which, so it is not linked rather than guessed.
 */
export function documentPath(row: Pick<RegisterRow, "sourceType" | "sourceId">): string | null {
  const id = encodeURIComponent(row.sourceId);
  if (row.sourceId === "") return null;
  switch (row.sourceType) {
    case "INVOICE":
      return `/invoices/${id}`;
    case "PURCHASE_BILL":
      return `/bills/${id}`;
    case "EXPENSE":
      return `/expenses/${id}`;
    default:
      return null;
  }
}
