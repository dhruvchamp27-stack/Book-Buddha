/** The one runtime list of valid account codes. The AccountCode type is derived from it. */
export const ACCOUNT_CODES = [
  "CASH", "RECEIVABLES", "SALES", "INVENTORY", "COGS",
  "OUTPUT_CGST", "OUTPUT_SGST", "OUTPUT_IGST",
  "PAYABLES", "INPUT_CGST", "INPUT_SGST", "INPUT_IGST", "EXPENSE",
] as const;
export type AccountCode = (typeof ACCOUNT_CODES)[number];
export type InvoiceTaxType = "NONE" | "CGST_SGST" | "IGST";
/**
 * A company's stored reporting preference ONLY. Posting is ALWAYS accrual regardless of this
 * value; it is the default for the (sub-slice 7d) report-level Cash/Accrual toggle. Do not remove.
 */
export type AccountingBasis = "CASH" | "ACCRUAL";

export type InvoiceStatus = "DRAFT" | "QUOTATION" | "FINALIZED" | "CANCELLED";

export interface InvoiceLine {
  /** I-2: the stored line id; set on what the repository reads back, ignored on save. */
  readonly id?: number;
  readonly itemId?: string;
  readonly description: string;
  readonly quantity: number;
  readonly unitPricePaise: number;
  /** I-Q1: this line's GST rate. Absent / null = the line states none, so the document rate applies. */
  readonly taxRateBasisPoints?: number | null;
  /** Magazine subscriptions: copies sent per issue (set only on a subscription invoice's lines). */
  readonly copiesPerIssue?: number;
  /** Magazine subscriptions: how many issues this line covers; `quantity` = copiesPerIssue x issues. */
  readonly issues?: number;
  /** Magazine subscriptions: the item's issue frequency when the invoice was saved (absent when the item has none). */
  readonly frequencySnapshot?: "WEEKLY" | "FORTNIGHTLY" | "MONTHLY" | "QUARTERLY";
}

/**
 * Magazine subscriptions: a "Previous subscription balance" line. It names ONE line of a finalised subscription
 * invoice and settles money owed on it through Unearned Revenue, never Sales. Invoice: + collects, - gives back.
 * Credit note: > 0 only. Stored as entered.
 */
export interface SubscriptionSettlement {
  readonly invoiceLineId: number;
  readonly amountPaise: number;
}

export interface Invoice {
  readonly id: string;
  readonly number: string;
  readonly businessId: string;
  readonly customerId: string;
  readonly invoiceDate?: string;
  readonly dueDate?: string;
  readonly discountPaise?: number;
  readonly extraChargePaise?: number;
  readonly notes?: string;
  readonly paymentTerms?: string;
  readonly taxType?: InvoiceTaxType;
  readonly taxRateBasisPoints?: number;
  /**
   * I-Q5 (invoices only): the signed paise ADDED to the pre-round total to give the document total.
   * Stored at finalize and never recomputed; a draft or quotation shows it computed. Never from a client.
   */
  readonly roundOffPaise?: number;
  readonly projectId?: string;
  readonly buyerName?: string;
  readonly buyerContact?: string;
  /** Magazine subscriptions: the period covered (both or neither). Set = a subscription invoice (credits Unearned Revenue). */
  readonly subscriptionFrom?: string;
  readonly subscriptionTo?: string;
  readonly lines: readonly InvoiceLine[];
  /** Previous subscription balances this invoice collects or gives back (absent when none). */
  readonly subscriptionSettlements?: readonly SubscriptionSettlement[];
  readonly paymentAccount: AccountCode;
  readonly status: InvoiceStatus;
  readonly convertedInvoiceId?: string;
  /** S17-8: set on an invoice made from a quotation; the quotation it came from. */
  readonly sourceQuotationId?: string | null;
  /** S17-8: set on a quotation that was converted; the invoice(s) made from it. */
  readonly convertedInvoiceIds?: readonly string[];
  /**
   * Always false since S21-3 (FIX-2): nothing is kept as history any more - an invoice dated on or
   * before the opening date posts like any other (with `confirmBeforeOpening`). The v33
   * `before_opening` column stays but is never written. Always present on what the repository reads back.
   */
  readonly beforeOpening?: boolean;
}

/**
 * S17-4: what a create call takes. The APP numbers every document it originates; `number` is given
 * only by the import path (a past document keeps its old number).
 */
export type NewInvoice = Omit<Invoice, "number"> & { readonly number?: string };

export type CreditNoteStatus = "DRAFT" | "FINALIZED" | "CANCELLED";

export interface CreditNoteLine {
  readonly itemId?: string;
  readonly description: string;
  readonly quantity: number;
  readonly unitPricePaise: number;
  /** I-Q1: absent / null = take the rate of `invoiceLineId`'s invoice line, else the invoice's own rate. */
  readonly taxRateBasisPoints?: number | null;
  /** I-2: the invoice line this line gives back (must be a line of the note's own invoice). */
  readonly invoiceLineId?: number;
}

export interface CreditNote {
  readonly id: string;
  readonly invoiceId: string;
  readonly number: string;
  readonly reason: string;
  /**
   * The day the goods came back and the note takes effect (S11-4). Absent means no date was
   * given (S11-20): the note then posts on the day it is finalized.
   */
  readonly noteDate?: string;
  readonly status: CreditNoteStatus;
  readonly lines: readonly CreditNoteLine[];
  /** Previous subscription balances this credit note settles (a note on a subscription invoice carries these and no item lines). */
  readonly subscriptionSettlements?: readonly SubscriptionSettlement[];
  /** Always false since S21-3 (FIX-2): everything posts; the v33 `before_opening` column stays but is never written. */
  readonly beforeOpening?: boolean;
  /** I-Q8: the invoice's round-off, carried only by the note that completes the invoice; stored at finalize. */
  readonly roundOffPaise?: number;
}

/** S17-4: a credit note to create; the number is the app's unless the import path supplies one. */
export type NewCreditNote = Omit<CreditNote, "number"> & { readonly number?: string };

export interface JournalLine {
  /**
   * Any code in `chart_accounts`, which the user can extend at runtime (decision S2-1) - so this
   * CANNOT be the fixed `AccountCode` union: the union would make the accounts the user just
   * created unpostable at compile time, which is the whole point of the table. Validity is
   * enforced where it can be: the posting door (ledger.ts) looks the code up in the chart, and
   * a BEFORE INSERT trigger backs it up inside the database on every connection.
   * `AccountCode` stays as the typed set of codes the posting ENGINE itself emits.
   */
  readonly account: string;
  readonly debitPaise: number;
  readonly creditPaise: number;
}

/**
 * I-2: the GST rate a tax or sales journal line is tagged with (journal_lines.tax_rate_basis_points).
 * Kept OUTSIDE the line objects (a WeakMap keyed by the line) so every returned `lines` array stays
 * exactly the account / debit / credit it always was; only the posting door reads it, and
 * `withRateTag` / `rateTagOf` carry it through reversals. An untagged line posts NULL.
 */
const rateTags = new WeakMap<object, number>();
export function withRateTag<T extends object>(line: T, rateBasisPoints: number | null | undefined): T {
  if (rateBasisPoints !== null && rateBasisPoints !== undefined) rateTags.set(line, rateBasisPoints);
  return line;
}
export function rateTagOf(line: object): number | null {
  return rateTags.get(line) ?? null;
}

/**
 * OPENING_BALANCE is deliberately its own source type rather than defaulting to INVOICE: the cash
 * view walks documents by source type, and an opening set is not an invoice. It is also why the
 * cash view does not see opening income today - see the pinned test in opening-balances.test.ts.
 */
export type JournalSourceType =
  | "INVOICE"
  | "PURCHASE_BILL"
  | "EXPENSE"
  | "SUPPLIER_PAYMENT"
  | "OPENING_BALANCE"
  /**
   * Hand-entered opening stock and stock adjustments (R4c). `source_id` is the stock movement's
   * own id, which is also what makes the backfill idempotent: a movement has been posted exactly
   * when a STOCK_MOVEMENT entry carries its id, so no link table and no new migration is needed.
   * `source_type` has no CHECK constraint in SQLite, so this is a TypeScript widening only.
   */
  | "STOCK_MOVEMENT"
  /** R12c. An Internal Transfer between two of the company's own cash/bank accounts. */
  | "INTERNAL_TRANSFER"
  /**
   * R12c. A Receipt Voucher or Payment Voucher: money in or out of a cash/bank account against any
   * other account (interest received, capital, loans, bank charges, GST paid). Cash moves on the
   * entry's own date, so the cash view recognises its income/expense lines on that date.
   */
  | "MONEY_VOUCHER"
  /** A magazine challan: moves a delivery from Unearned Revenue to Sales (and stock to COGS). source_id = the challan id. */
  | "CHALLAN";

export interface JournalEntry {
  readonly id: string;
  readonly sourceId: string;
  /** Defaults to "INVOICE" (sales side) when omitted. */
  readonly sourceType?: JournalSourceType;
  readonly description: string;
  readonly lines: readonly JournalLine[];
  readonly isReversal: boolean;
}

export interface Payment {
  readonly id: string;
  readonly invoiceId: string;
  readonly amountPaise: number;
  /**
   * S21-2: the settlement discount given with this receipt (Dr DISCOUNT_ALLOWED on its entry), read
   * off the posted entry, never stored. Only `amountPaise` is cash; the invoice is settled by both.
   */
  readonly settlementDiscountPaise?: number;
  readonly paymentAccount: "CASH";
  readonly paidAt: string;
  /**
   * R8. When this payment was cancelled, or null while it stands. A cancelled payment is NEVER
   * deleted: the row stays, its original journal entry stays exactly as posted, and a reversing
   * entry is posted beside it. Every sum of what has been paid excludes a cancelled row.
   */
  readonly cancelledAt: string | null;
  readonly cancellationReason: string | null;
  /** Always false since S21-3 (FIX-2): everything posts; the v33 `before_opening` column stays but is never written. */
  readonly beforeOpening?: boolean;
}

export interface AuditEvent {
  readonly action: string;
  readonly entityId: string;
  readonly occurredAt: string;
}

export interface FinalizedInvoice {
  readonly invoice: Invoice;
  readonly journalEntry: JournalEntry;
  readonly auditEvent: AuditEvent;
}

export interface CancelledInvoice {
  readonly invoice: Invoice;
  readonly reversalEntry: JournalEntry;
  readonly auditEvent: AuditEvent;
}

export type PurchaseDocumentStatus = "DRAFT" | "FINALIZED" | "CANCELLED";
export type PurchasePaymentAccount = "CASH" | "PAYABLES";

export interface PurchaseBillLine {
  readonly itemId?: string;
  readonly description: string;
  readonly quantity: number;
  readonly unitPricePaise: number;
  /** I-Q1: absent / null = the bill's own rate applies. */
  readonly taxRateBasisPoints?: number | null;
}

export interface SupplierPayment {
  readonly id: string;
  readonly supplierId: string;
  readonly billId: string | null;
  readonly expenseId: string | null;
  readonly amountPaise: number;
  /** S17-7: discount received at payment (settles the document along with amountPaise); 0 when none. */
  readonly settlementDiscountPaise?: number;
  readonly paymentAccount: "CASH";
  readonly paidAt: string;
  /** R8. The supplier mirror of Payment.cancelledAt. */
  readonly cancelledAt: string | null;
  readonly cancellationReason: string | null;
  /** Always false since S21-3 (FIX-2): everything posts; the v33 `before_opening` column stays but is never written. */
  readonly beforeOpening?: boolean;
}
