import { parseRupees } from "../../../lib/format.js";
import { blankLine, newLineKey, percentToBp, type LineBody, type LineState, type TaxType } from "../../invoices/editor/form-state.js";

/** Everything typed on the bill editor, as text. Money becomes paise only by text arithmetic here; totals come from the server. */
export interface BillForm {
  businessId: string;
  supplierId: string;
  /** Our own number for this bill: required. */
  number: string;
  /** The number printed on the supplier's invoice: optional. */
  supplierInvoiceNumber: string;
  billDate: string;
  dueDate: string;
  projectId: string;
  taxType: TaxType;
  /** Document GST rate as a percent, typed. */
  docRate: string;
  lines: LineState[];
  notes: string;
  discount: string;
  extra: string;
  /** Signed rupees as typed ("-0.40" is allowed). */
  roundOff: string;
  payNow: boolean;
  moneyAccount: string;
  paymentMode: string;
  paymentReference: string;
}

export interface BillBody {
  id?: string;
  businessId: string;
  supplierId: string;
  number?: string;
  supplierInvoiceNumber?: string;
  projectId?: string;
  billDate?: string;
  dueDate?: string;
  notes?: string;
  paymentAccount: "CASH" | "PAYABLES";
  moneyAccount?: string;
  paymentMode?: string;
  paymentReference?: string;
  discountPaise: number;
  extraChargePaise: number;
  roundOffPaise: number;
  taxType: TaxType;
  taxRateBasisPoints: number;
  lines: LineBody[];
}

export type Errors = Record<string, string>;

export function newBillForm(init: { businessId: string; today: string; supplierId?: string; projectId?: string }): BillForm {
  return {
    businessId: init.businessId,
    supplierId: init.supplierId ?? "",
    number: "",
    supplierInvoiceNumber: "",
    billDate: init.today,
    dueDate: "",
    projectId: init.projectId ?? "",
    taxType: "NONE",
    docRate: "",
    lines: [blankLine()],
    notes: "",
    discount: "",
    extra: "",
    roundOff: "",
    payNow: false,
    moneyAccount: "CASH",
    paymentMode: "",
    paymentReference: "",
  };
}

export { blankLine, newLineKey };

/** Signed rupees text -> paise ("-0.40" -> -40, "+1" -> 100); blank = 0; null when not a rupee amount. Digits only, no float. */
export function parseSignedRupees(text: string): number | null {
  const t = text.trim();
  if (t === "") return 0;
  const sign = t.startsWith("-") ? -1 : 1;
  const unsigned = t.startsWith("-") || t.startsWith("+") ? t.slice(1).trim() : t;
  const paise = parseRupees(unsigned);
  return paise === null ? null : sign * paise;
}

const WHOLE = /^\d+$/;

function lineBody(l: LineState): LineBody | null {
  const description = l.description.trim();
  const qty = l.quantity.trim();
  const price = parseRupees(l.rate);
  if (description === "" || !WHOLE.test(qty) || Number(qty) < 1 || price === null) return null;
  const out: LineBody = { description, quantity: Number(qty), unitPricePaise: price };
  if (l.itemId !== "") out.itemId = l.itemId;
  if (l.gst.trim() !== "") {
    const bp = percentToBp(l.gst);
    if (bp === null) return null;
    out.taxRateBasisPoints = bp;
  }
  return out;
}

function headerBody(f: BillForm, discount: number, extra: number, roundOff: number, rate: number, lines: LineBody[]): BillBody {
  const body: BillBody = {
    businessId: f.businessId,
    supplierId: f.supplierId,
    paymentAccount: f.payNow ? "CASH" : "PAYABLES",
    discountPaise: discount,
    extraChargePaise: extra,
    roundOffPaise: roundOff,
    taxType: f.taxType,
    taxRateBasisPoints: f.taxType === "NONE" ? 0 : rate,
    lines,
  };
  if (f.number.trim() !== "") body.number = f.number.trim();
  if (f.supplierInvoiceNumber.trim() !== "") body.supplierInvoiceNumber = f.supplierInvoiceNumber.trim();
  if (f.projectId !== "") body.projectId = f.projectId;
  if (f.billDate !== "") body.billDate = f.billDate;
  if (f.dueDate !== "") body.dueDate = f.dueDate;
  if (f.notes.trim() !== "") body.notes = f.notes;
  if (f.payNow) {
    if (f.moneyAccount !== "") body.moneyAccount = f.moneyAccount;
    if (f.paymentMode !== "") body.paymentMode = f.paymentMode;
    if (f.paymentReference.trim() !== "") body.paymentReference = f.paymentReference.trim();
  }
  return body;
}

/** The checks before Save and post, keyed by the id of the box each belongs to (top to bottom of the screen). */
export function validate(f: BillForm): { body: BillBody } | { errors: Errors } {
  const errors: Errors = {};
  if (f.businessId === "") errors["bill-business"] = "Choose the business this bill belongs to.";
  if (f.supplierId === "") errors["bill-supplier"] = "Choose a supplier.";
  if (f.number.trim() === "") errors["bill-number"] = "Enter the bill number.";
  if (f.billDate === "") errors["bill-date"] = "Enter a date like 22/10/25.";
  if (f.dueDate !== "" && f.billDate !== "" && f.dueDate < f.billDate) errors["bill-due"] = "The due date cannot be before the bill date.";
  let rate = 0;
  if (f.taxType !== "NONE") {
    const bp = f.docRate.trim() === "" ? 0 : percentToBp(f.docRate);
    if (bp === null) errors["bill-tax-rate"] = "Enter a GST rate between 0 and 100, like 18.";
    else rate = bp;
  }
  const lines: LineBody[] = [];
  for (const l of f.lines) {
    const id = `line-${l.key}`;
    if (l.description.trim() === "") errors[`${id}-description`] = "Enter a description.";
    if (!WHOLE.test(l.quantity.trim()) || Number(l.quantity) < 1) errors[`${id}-quantity`] = "Enter a whole quantity, 1 or more.";
    if (parseRupees(l.rate) === null) errors[`${id}-rate`] = "Enter the price in rupees, like 250 or 250.50.";
    if (l.gst.trim() !== "") {
      const bp = percentToBp(l.gst);
      if (bp === null) errors[`${id}-gst`] = "Enter a GST rate between 0 and 100.";
      else if (bp > 0 && f.taxType === "NONE") errors[`${id}-gst`] = "Choose a GST type above, or clear this GST %.";
    }
    const lb = lineBody(l);
    if (lb !== null) lines.push(lb);
  }
  const discount = f.discount.trim() === "" ? 0 : parseRupees(f.discount);
  if (discount === null) errors["bill-discount"] = "Enter rupees, like 150 or 150.50.";
  const extra = f.extra.trim() === "" ? 0 : parseRupees(f.extra);
  if (extra === null) errors["bill-extra"] = "Enter rupees, like 150 or 150.50.";
  const roundOff = parseSignedRupees(f.roundOff);
  if (roundOff === null) errors["bill-round-off"] = "Enter rupees, like 0.40 or -0.40.";
  if (f.payNow && f.paymentReference.trim().length > 100) errors["inv-pay-reference"] = "Keep the reference to 100 characters or fewer.";
  if (Object.keys(errors).length > 0 || discount === null || extra === null || roundOff === null) return { errors };
  return { body: headerBody(f, discount, extra, roundOff, rate, lines) };
}

/**
 * What to send to the totals preview: whatever is usable so far, or null if there is nothing to total yet.
 * `keys` names the form line behind each sent line, in order, so the server's per-line amounts can be matched back.
 */
export function previewBody(f: BillForm): { body: BillBody; keys: string[] } | null {
  if (f.businessId === "" || f.supplierId === "") return null;
  const lines: LineBody[] = [];
  const keys: string[] = [];
  for (const l of f.lines) {
    const lb = lineBody(l);
    if (lb !== null) {
      lines.push(lb);
      keys.push(l.key);
    }
  }
  if (lines.length === 0) return null;
  const discount = f.discount.trim() === "" ? 0 : parseRupees(f.discount);
  const extra = f.extra.trim() === "" ? 0 : parseRupees(f.extra);
  const roundOff = parseSignedRupees(f.roundOff);
  const rate = f.taxType === "NONE" || f.docRate.trim() === "" ? 0 : percentToBp(f.docRate);
  if (discount === null || extra === null || roundOff === null || rate === null) return null;
  return { body: headerBody(f, discount, extra, roundOff, rate, lines), keys };
}

/** Why the totals cannot be asked for: a GST rate that is not a percentage from 0 to 100 (undefined when that is not the reason). */
export function unreadableRate(f: BillForm): string | undefined {
  const bad = "Enter a GST rate between 0 and 100, like 18.";
  if (f.taxType !== "NONE" && f.docRate.trim() !== "" && percentToBp(f.docRate) === null) return bad;
  if (f.lines.some((l) => l.gst.trim() !== "" && percentToBp(l.gst) === null)) return bad;
  return undefined;
}
