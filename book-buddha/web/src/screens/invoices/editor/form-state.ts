import { formatRupees, parseRupees } from "../../../lib/format.js";
import { settlementErrors, settlementRowsFrom, usableSettlements, type SettlementBody, type SettlementRow } from "./settlements.js";

export type TaxType = "NONE" | "CGST_SGST" | "IGST";
export type TermsKey = "RECEIPT" | "NET15" | "NET30" | "NET45" | "CUSTOM";

export const TERMS: ReadonlyArray<{ key: TermsKey; label: string; days: number | null }> = [
  { key: "RECEIPT", label: "Due on receipt", days: 0 },
  { key: "NET15", label: "Net 15", days: 15 },
  { key: "NET30", label: "Net 30", days: 30 },
  { key: "NET45", label: "Net 45", days: 45 },
  { key: "CUSTOM", label: "Custom", days: null },
];

export const TAX_TYPE_LABELS: ReadonlyArray<readonly [TaxType, string]> = [
  ["NONE", "No GST"],
  ["CGST_SGST", "CGST + SGST (same state)"],
  ["IGST", "IGST (other state)"],
];

export interface LineState {
  /** Stable key for React and for element ids; never sent. */
  key: string;
  itemId: string;
  description: string;
  quantity: string;
  /** Rupees as typed. */
  rate: string;
  /** Percent as typed; blank = the document rate. */
  gst: string;
  /** Subscription lines only: copies per issue as typed. */
  copies: string;
  /** Subscription lines only: issues as typed; blank = let the server count them from the item's frequency. */
  issues: string;
  /** Subscription lines only: the server said this item has no frequency, so Issues must be typed. */
  issuesRequired: boolean;
}

export interface FormState {
  businessId: string;
  customerId: string;
  invoiceDate: string;
  terms: TermsKey | "";
  dueDate: string;
  projectId: string;
  buyerName: string;
  buyerContact: string;
  taxType: TaxType;
  /** Document GST rate as a percent, typed. */
  docRate: string;
  lines: LineState[];
  /** "Previous subscription balance" rows (an invoice only; never on a quotation). */
  settlements: SettlementRow[];
  /** Subscription period switch, and the period it covers (ISO dates). */
  subscription: boolean;
  subFrom: string;
  subTo: string;
  notes: string;
  discount: string;
  extra: string;
  payNow: boolean;
  moneyAccount: string;
  paymentMode: string;
  paymentReference: string;
}

/** The invoice as GET /invoices/:id answers (the fields this screen uses). */
export interface InvoiceDetail {
  id: string;
  number: string;
  businessId: string;
  customerId: string;
  invoiceDate: string;
  dueDate?: string | null;
  discountPaise: number;
  extraChargePaise: number;
  notes?: string | null;
  paymentTerms?: string | null;
  taxType: TaxType;
  taxRateBasisPoints: number;
  projectId?: string | null;
  buyerName?: string | null;
  buyerContact?: string | null;
  paymentAccount: string;
  moneyAccount?: string | null;
  paymentMode?: string | null;
  paymentReference?: string | null;
  status: "DRAFT" | "FINALIZED" | "CANCELLED" | "QUOTATION";
  subscriptionFrom?: string | null;
  subscriptionTo?: string | null;
  /** Quotations only: the invoices made from it (the server's link both ways). */
  convertedInvoiceIds?: string[];
  convertedInvoiceId?: string;
  /** Previous subscription balances the draft carries (absent when none). */
  subscriptionSettlements?: SettlementBody[];
  lines: Array<{
    id?: string;
    itemId?: string | null;
    description: string;
    quantity: number;
    unitPricePaise: number;
    taxRateBasisPoints?: number | null;
    copiesPerIssue?: number | null;
    issues?: number | null;
  }>;
}

let counter = 0;
export function newLineKey(): string {
  counter += 1;
  return `l${counter}`;
}

export function blankLine(): LineState {
  return { key: newLineKey(), itemId: "", description: "", quantity: "1", rate: "", gst: "", copies: "1", issues: "", issuesRequired: false };
}

/** Whole days added to an ISO date (calendar arithmetic, no money). "" when the date is not valid. */
export function addDaysIso(iso: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (m === null) return "";
  const t = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  return t.toISOString().slice(0, 10);
}

/** The due date a Terms choice gives for an invoice date; null for Custom or an unusable date. */
export function dueFor(terms: TermsKey | "", invoiceDate: string): string | null {
  const t = TERMS.find((x) => x.key === terms);
  if (t === undefined || t.days === null) return null;
  const due = addDaysIso(invoiceDate, t.days);
  return due === "" ? null : due;
}

export function newForm(init: { businessId: string; customerId?: string; today: string }): FormState {
  return {
    businessId: init.businessId,
    customerId: init.customerId ?? "",
    invoiceDate: init.today,
    terms: "RECEIPT",
    dueDate: dueFor("RECEIPT", init.today) ?? "",
    projectId: "",
    buyerName: "",
    buyerContact: "",
    taxType: "NONE",
    docRate: "",
    lines: [blankLine()],
    settlements: [],
    subscription: false,
    subFrom: "",
    subTo: "",
    notes: "",
    discount: "",
    extra: "",
    payNow: false,
    moneyAccount: "CASH",
    paymentMode: "",
    paymentReference: "",
  };
}

/** Basis points -> the percent a person types ("1800" -> "18", "1850" -> "18.5"). */
export function bpToPercent(bp: number | null | undefined): string {
  if (bp === null || bp === undefined || !Number.isSafeInteger(bp)) return "";
  const whole = Math.trunc(bp / 100);
  const rest = bp % 100;
  if (rest === 0) return String(whole);
  return `${whole}.${String(rest).padStart(2, "0").replace(/0$/, "")}`;
}

const paiseText = (p: number): string => (p === 0 ? "" : formatRupees(p));

export function formFromInvoice(inv: InvoiceDetail): FormState {
  const known = TERMS.find((t) => t.label === inv.paymentTerms);
  const terms: TermsKey | "" = known !== undefined ? known.key : inv.dueDate ? "CUSTOM" : "";
  return {
    businessId: inv.businessId,
    customerId: inv.customerId,
    invoiceDate: inv.invoiceDate.slice(0, 10),
    terms,
    dueDate: inv.dueDate ? inv.dueDate.slice(0, 10) : "",
    projectId: inv.projectId ?? "",
    buyerName: inv.buyerName ?? "",
    buyerContact: inv.buyerContact ?? "",
    taxType: inv.taxType,
    docRate: bpToPercent(inv.taxRateBasisPoints === 0 ? null : inv.taxRateBasisPoints),
    lines: inv.lines.map((l) => ({
      key: newLineKey(),
      itemId: l.itemId ?? "",
      description: l.description,
      quantity: String(l.quantity),
      rate: formatRupees(l.unitPricePaise),
      gst: bpToPercent(l.taxRateBasisPoints),
      copies: l.copiesPerIssue ? String(l.copiesPerIssue) : "1",
      issues: l.issues ? String(l.issues) : "",
      issuesRequired: false,
    })),
    settlements: settlementRowsFrom(inv.subscriptionSettlements),
    subscription: Boolean(inv.subscriptionFrom),
    subFrom: inv.subscriptionFrom ? inv.subscriptionFrom.slice(0, 10) : "",
    subTo: inv.subscriptionTo ? inv.subscriptionTo.slice(0, 10) : "",
    notes: inv.notes ?? "",
    discount: paiseText(inv.discountPaise),
    extra: paiseText(inv.extraChargePaise),
    payNow: inv.paymentAccount === "CASH",
    moneyAccount: inv.moneyAccount ?? "CASH",
    paymentMode: inv.paymentMode ?? "",
    paymentReference: inv.paymentReference ?? "",
  };
}

export interface LineBody {
  itemId?: string;
  description: string;
  /** Left out on a subscription line: the server works it out (copies x issues). */
  quantity?: number;
  /** Left out on a subscription line only when no rate is typed: the server uses the item's dated price. */
  unitPricePaise?: number;
  taxRateBasisPoints?: number;
  copiesPerIssue?: number;
  issues?: number;
}

export interface InvoiceBody {
  id?: string;
  status: "DRAFT" | "QUOTATION";
  businessId: string;
  customerId: string;
  paymentAccount: "CASH" | "RECEIVABLES";
  moneyAccount?: string;
  paymentMode?: string;
  paymentReference?: string;
  projectId?: string;
  buyerName?: string;
  buyerContact?: string;
  invoiceDate?: string;
  dueDate?: string;
  discountPaise: number;
  extraChargePaise: number;
  notes?: string;
  paymentTerms?: string;
  taxType: TaxType;
  taxRateBasisPoints: number;
  lines: LineBody[];
  subscriptionFrom?: string;
  subscriptionTo?: string;
  subscriptionSettlements?: SettlementBody[];
}

/** Typed percent -> basis points (0 to 10000), or null if not a valid percent. Text arithmetic only. */
export function percentToBp(text: string): number | null {
  const bp = parseRupees(text);
  return bp === null || bp > 10000 ? null : bp;
}

const WHOLE = /^\d+$/;

/** One line -> its request part, or null when something in it is not usable yet. */
function lineBody(l: LineState, subscription: boolean): LineBody | null {
  if (subscription) return subscriptionLineBody(l);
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

/** A subscription line: the magazine, copies per issue, issues and rate. Quantity and amount are the server's. */
function subscriptionLineBody(l: LineState): LineBody | null {
  const copies = l.copies.trim();
  const issues = l.issues.trim();
  const price = l.rate.trim() === "" ? undefined : parseRupees(l.rate);
  if (l.itemId === "" || !WHOLE.test(copies) || Number(copies) < 1 || price === null) return null;
  if (issues !== "" && (!WHOLE.test(issues) || Number(issues) < 1)) return null;
  if (issues === "" && l.issuesRequired) return null;
  const out: LineBody = { itemId: l.itemId, description: l.description.trim() || "Subscription", copiesPerIssue: Number(copies) };
  if (issues !== "") out.issues = Number(issues);
  if (price !== undefined) out.unitPricePaise = price;
  return out;
}

export interface BuildOptions {
  clientId?: string;
  status: "DRAFT" | "QUOTATION";
  withPayment: boolean;
}

function headerBody(f: FormState, o: BuildOptions, discount: number, extra: number, rate: number, lines: LineBody[]): InvoiceBody {
  const body: InvoiceBody = {
    status: o.status,
    businessId: f.businessId,
    customerId: f.customerId,
    paymentAccount: o.withPayment && f.payNow ? "CASH" : "RECEIVABLES",
    discountPaise: discount,
    extraChargePaise: extra,
    taxType: f.taxType,
    taxRateBasisPoints: f.taxType === "NONE" ? 0 : rate,
    lines,
  };
  if (o.clientId !== undefined) body.id = o.clientId;
  if (o.withPayment && f.payNow) {
    if (f.moneyAccount !== "") body.moneyAccount = f.moneyAccount;
    if (f.paymentMode !== "") body.paymentMode = f.paymentMode;
    if (f.paymentReference.trim() !== "") body.paymentReference = f.paymentReference.trim();
  }
  if (f.projectId !== "") {
    body.projectId = f.projectId;
    if (f.buyerName.trim() !== "") body.buyerName = f.buyerName.trim();
    if (f.buyerContact.trim() !== "") body.buyerContact = f.buyerContact.trim();
  }
  const settlements = o.status === "QUOTATION" ? [] : usableSettlements(f.settlements, "invoice");
  if (settlements.length > 0) body.subscriptionSettlements = settlements;
  if (f.invoiceDate !== "") body.invoiceDate = f.invoiceDate;
  if (f.dueDate !== "") body.dueDate = f.dueDate;
  if (f.notes.trim() !== "") body.notes = f.notes;
  if (f.subscription) {
    // A subscription invoice carries no discount, extra charge or tax.
    body.discountPaise = 0;
    body.extraChargePaise = 0;
    body.taxType = "NONE";
    body.taxRateBasisPoints = 0;
    body.subscriptionFrom = f.subFrom;
    body.subscriptionTo = f.subTo;
  }
  const label = TERMS.find((t) => t.key === f.terms)?.label;
  if (label !== undefined) body.paymentTerms = label;
  return body;
}

/** A line the person has not touched. With a previous-balance row on the document it is simply left out. */
function untouched(l: LineState): boolean {
  return l.itemId === "" && l.description.trim() === "" && l.rate.trim() === "" && l.issues.trim() === "" && l.gst.trim() === "" && l.quantity.trim() === "1" && l.copies.trim() === "1";
}

/** Errors keyed by the id of the field they belong to, in top-to-bottom order of the screen. */
export type Errors = Record<string, string>;

export function validate(f: FormState, o: BuildOptions): { body: InvoiceBody } | { errors: Errors } {
  const errors: Errors = {};
  if (f.businessId === "") errors["inv-business"] = "Choose the business this invoice belongs to.";
  if (f.customerId === "") errors["inv-customer"] = "Choose a customer.";
  if (f.dueDate !== "" && f.invoiceDate !== "" && f.dueDate < f.invoiceDate) {
    errors["inv-due"] = "The due date cannot be before the invoice date.";
  }
  const sub = f.subscription;
  if (sub) {
    if (f.subFrom === "") errors["inv-sub-from"] = "Enter the date the subscription starts.";
    if (f.subTo === "") errors["inv-sub-to"] = "Enter the date the subscription ends.";
    else if (f.subFrom !== "" && f.subTo < f.subFrom) errors["inv-sub-to"] = "The end date cannot be before the start date.";
  }
  let rate = 0;
  if (!sub && f.taxType !== "NONE") {
    const bp = f.docRate.trim() === "" ? 0 : percentToBp(f.docRate);
    if (bp === null) errors["inv-tax-rate"] = "Enter a GST rate between 0 and 100, like 18.";
    else rate = bp;
  }
  const lines: LineBody[] = [];
  const settling = o.status !== "QUOTATION" && f.settlements.length > 0;
  if (settling) Object.assign(errors, settlementErrors(f.settlements, "invoice"));
  for (const l of f.lines) {
    const id = `line-${l.key}`;
    if (settling && untouched(l)) continue;
    if (sub) {
      if (l.itemId === "") errors[`${id}-item`] = "Choose a magazine.";
      if (!WHOLE.test(l.copies.trim()) || Number(l.copies) < 1) errors[`${id}-copies`] = "Enter 1 or more.";
      const issues = l.issues.trim();
      if (issues === "" ? l.issuesRequired : !WHOLE.test(issues) || Number(issues) < 1) {
        errors[`${id}-issues`] = issues === "" ? "Enter how many issues this subscription covers." : "Enter 1 or more.";
      }
      if (l.rate.trim() !== "" && parseRupees(l.rate) === null) errors[`${id}-rate`] = "Enter a price, like 250.";
      const sb = lineBody(l, true);
      if (sb !== null) lines.push(sb);
      continue;
    }
    if (l.description.trim() === "") errors[`${id}-description`] = "Enter a description.";
    if (!WHOLE.test(l.quantity.trim()) || Number(l.quantity) < 1) errors[`${id}-quantity`] = "Enter 1 or more.";
    if (parseRupees(l.rate) === null) errors[`${id}-rate`] = "Enter a price, like 250.";
    if (l.gst.trim() !== "") {
      const bp = percentToBp(l.gst);
      if (bp === null) errors[`${id}-gst`] = "Enter 0 to 100.";
      else if (bp > 0 && f.taxType === "NONE") errors[`${id}-gst`] = "Pick a GST type above.";
    }
    const lb = lineBody(l, false);
    if (lb !== null) lines.push(lb);
  }
  const discount = sub || f.discount.trim() === "" ? 0 : parseRupees(f.discount);
  if (discount === null) errors["inv-discount"] = "Enter rupees, like 150 or 150.50.";
  const extra = sub || f.extra.trim() === "" ? 0 : parseRupees(f.extra);
  if (extra === null) errors["inv-extra"] = "Enter rupees, like 150 or 150.50.";
  if (o.withPayment && f.payNow && f.paymentReference.trim().length > 100) {
    errors["inv-pay-reference"] = "Keep the reference to 100 characters or fewer.";
  }
  if (Object.keys(errors).length > 0 || discount === null || extra === null) return { errors };
  return { body: headerBody(f, o, discount, extra, rate, lines) };
}

/**
 * What to send to the totals preview: whatever is usable so far, or null if there is nothing to total yet.
 * `keys` names the form line behind each sent line, in order, so the server's per-line amounts can be matched back.
 */
export function previewBody(f: FormState, o: BuildOptions): { body: InvoiceBody; keys: string[] } | null {
  if (f.businessId === "" || f.customerId === "") return null;
  if (f.subscription && (f.subFrom === "" || f.subTo === "" || f.subTo < f.subFrom)) return null;
  const lines: LineBody[] = [];
  const keys: string[] = [];
  for (const l of f.lines) {
    const lb = lineBody(l, f.subscription);
    if (lb !== null) {
      lines.push(lb);
      keys.push(l.key);
    }
  }
  // A document may carry only previous-balance rows; the server refuses one with neither.
  if (lines.length === 0 && (o.status === "QUOTATION" || usableSettlements(f.settlements, "invoice").length === 0)) return null;
  const plain = f.subscription;
  const discount = plain || f.discount.trim() === "" ? 0 : parseRupees(f.discount);
  const extra = plain || f.extra.trim() === "" ? 0 : parseRupees(f.extra);
  const rate = plain || f.taxType === "NONE" || f.docRate.trim() === "" ? 0 : percentToBp(f.docRate);
  if (discount === null || extra === null || rate === null) return null;
  return { body: headerBody(f, o, discount, extra, rate, lines), keys };
}
