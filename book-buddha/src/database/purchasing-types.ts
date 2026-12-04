import type {
  InvoiceTaxType,
  PurchaseBillLine,
  PurchaseDocumentStatus,
  PurchasePaymentAccount,
} from "../accounting/types.js";

export interface SupplierInput {
  readonly id?: string;
  readonly companyId: string;
  readonly name: string;
  readonly email?: string;
  readonly phone?: string;
  readonly phone2?: string;
  readonly classification?: string;
  readonly gstin?: string;
  readonly website?: string;
  readonly billingAddress?: string;
  readonly shippingAddress?: string;
  readonly internalNotes?: string;
}

/** Editable supplier fields. `null` clears a value. */
export interface SupplierPatch {
  readonly name?: string;
  readonly email?: string | null;
  readonly phone?: string | null;
  readonly phone2?: string | null;
  readonly classification?: string | null;
  readonly gstin?: string | null;
  readonly website?: string | null;
  readonly billingAddress?: string | null;
  readonly shippingAddress?: string | null;
  readonly internalNotes?: string | null;
}

export interface SupplierRecord {
  readonly id: string;
  readonly companyId: string;
  readonly name: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly phone2: string | null;
  readonly classification: string | null;
  readonly gstin: string | null;
  readonly website: string | null;
  readonly billingAddress: string | null;
  readonly shippingAddress: string | null;
  readonly internalNotes: string | null;
  readonly active: boolean;
}

export interface ExpenseCategoryRecord {
  readonly id: string;
  readonly companyId: string;
  readonly name: string;
  readonly active: boolean;
}

export interface PurchaseBillInput {
  readonly id?: string;
  readonly businessId: string;
  readonly supplierId: string;
  /** Optional project (fair); must belong to the business's company. Fixed once finalized. */
  readonly fairId?: string;
  readonly number: string;
  readonly supplierInvoiceNumber?: string;
  /** YYYY-MM-DD */
  readonly billDate: string;
  readonly dueDate?: string;
  readonly notes?: string;
  readonly taxType?: InvoiceTaxType;
  readonly taxRateBasisPoints?: number;
  /**
   * R8 (migration v18). Header-level discount the supplier gave on the bill as a whole, mirroring
   * the invoice. Cannot exceed the line subtotal. Credits PURCHASE_DISCOUNT ("Discount Received")
   * rather than reducing the goods cost - see V18_ADDED_ACCOUNTS for why, and for the trade-off
   * that accepts.
   */
  readonly discountPaise?: number;
  /** R8. Freight, packing and the like added by the supplier. Debits PURCHASE_EXTRA_CHARGES. */
  readonly extraChargePaise?: number;
  /** I-Q6: optional typed round-off, signed, under Rs 1 (default 0). Added to the payable; Dr ROUND_OFF when positive. */
  readonly roundOffPaise?: number;
  readonly paymentAccount: PurchasePaymentAccount;
  readonly lines: readonly PurchaseBillLine[];
}

export interface PurchaseBillRecord {
  readonly id: string;
  readonly businessId: string;
  readonly supplierId: string;
  readonly number: string;
  readonly supplierInvoiceNumber: string | null;
  readonly billDate: string;
  readonly dueDate: string | null;
  readonly notes: string | null;
  readonly taxType: InvoiceTaxType;
  readonly taxRateBasisPoints: number;
  readonly paymentAccount: PurchasePaymentAccount;
  readonly status: PurchaseDocumentStatus;
  /** Present only when the bill is tagged to a project (fair). */
  readonly fairId?: string;
  readonly lines: readonly PurchaseBillLine[];
  /** The lines, before the header discount and extra charge. */
  readonly subtotalPaise: number;
  readonly discountPaise: number;
  readonly extraChargePaise: number;
  /** subtotal - discount + extra charge. What input GST is charged on. */
  readonly taxablePaise: number;
  readonly taxPaise: number;
  /** I-Q6: the typed round-off (0 when none). */
  readonly roundOffPaise: number;
  /** taxable + tax + round-off: what the supplier is actually owed. */
  readonly totalPaise: number;
  readonly paidPaise: number;
  /** Always false since S21-3 (FIX-2): everything posts; the v33 `before_opening` column stays but is never written. */
  readonly beforeOpening: boolean;
  /** N4: why it was cancelled (optional); null when live or cancelled without a reason. */
  readonly cancellationReason: string | null;
}

export interface ExpenseInput {
  readonly id?: string;
  readonly businessId: string;
  readonly supplierId?: string;
  readonly categoryId?: string;
  /** Optional project (fair); must belong to the business's company. Fixed once finalized. */
  readonly fairId?: string;
  readonly number: string;
  /** YYYY-MM-DD */
  readonly expenseDate: string;
  readonly description: string;
  readonly amountPaise: number;
  readonly taxType?: InvoiceTaxType;
  readonly taxRateBasisPoints?: number;
  /** I-Q6: optional typed round-off, signed, under Rs 1 (default 0). */
  readonly roundOffPaise?: number;
  readonly paymentAccount: PurchasePaymentAccount;
}

export interface ExpenseRecord {
  readonly id: string;
  readonly businessId: string;
  readonly supplierId: string | null;
  readonly categoryId: string | null;
  readonly number: string;
  readonly expenseDate: string;
  readonly description: string;
  readonly amountPaise: number;
  readonly taxType: InvoiceTaxType;
  readonly taxRateBasisPoints: number;
  readonly paymentAccount: PurchasePaymentAccount;
  readonly status: PurchaseDocumentStatus;
  /** Present only when the expense is tagged to a project (fair). */
  readonly fairId?: string;
  readonly taxPaise: number;
  /** I-Q6: the typed round-off (0 when none). */
  readonly roundOffPaise: number;
  readonly totalPaise: number;
  readonly paidPaise: number;
  /** Always false since S21-3 (FIX-2): everything posts; the v33 `before_opening` column stays but is never written. */
  readonly beforeOpening: boolean;
  /** N4: why it was cancelled (optional); null when live or cancelled without a reason. */
  readonly cancellationReason: string | null;
}

export interface SupplierPaymentInput {
  /** S21-3: confirms posting a payment dated on or before the opening date (it may count twice with the opening balances). */
  readonly confirmBeforeOpening?: boolean;
  /** Q12: confirm that a payment dated in an earlier month than today changes figures already reported. */
  readonly confirmBackdatedMonth?: boolean | undefined;
  readonly billId?: string;
  readonly expenseId?: string;
  /** The money that actually leaves the money account. */
  readonly amountPaise: number;
  /**
   * Q2 / S17-7. A discount the supplier allows AT PAYMENT (whole paise, >= 0): "Discount received"
   * income. The document is settled by amount + discount; only `amountPaise` leaves the account.
   */
  readonly settlementDiscountPaise?: number;
  /**
   * S21-4: what happens to what is left of the document after this payment. "DISCOUNT" = the whole
   * remainder is a settlement discount (discount = outstanding - amount; refused if nothing is left or
   * a different explicit discount was also given). "STILL_OWED" (default) = it stays owed.
   */
  readonly remainder?: "DISCOUNT" | "STILL_OWED";
  /** Business date the money moved (YYYY-MM-DD, IST). Defaults to today. */
  readonly paidOn?: string;
}

export interface PayableRow {
  readonly documentType: "BILL" | "EXPENSE" | "OPENING";
  readonly documentId: string;
  readonly documentNumber: string;
  readonly supplierId: string;
  readonly documentDate: string;
  readonly totalPaise: number;
  readonly paidPaise: number;
  readonly outstandingPaise: number;
  readonly ageDays: number;
}

export interface SupplierStatementRow {
  readonly date: string;
  readonly type: "BILL" | "EXPENSE" | "PAYMENT" | "RETURN" | "OPENING" | "SETTLEMENT" | "OPENING_CREDIT" | "OPENING_CREDIT_RECEIPT"
    | "OPENING_CREDIT_APPLIED" | "OPENING_CREDIT_USED"
    // Option (a), S26-1: a cancelled return's reversal (positive) and the supplier's refund of a return (positive).
    | "RETURN_CANCELLED" | "SUPPLIER_REFUND";
  readonly documentId: string;
  readonly reference: string;
  /**
   * Positive = we owe more (bill/expense/opening balance); negative = payment, return or opening settlement.
   * Option (a), S26-1: a RETURN is the full debit note (Payables plus Supplier Credits part), negative; a
   * SUPPLIER_REFUND (they paid us back) and a RETURN_CANCELLED (the cancelled return's reversal) are positive.
   * FIX-3c: OPENING_CREDIT is negative (the supplier owes us) and OPENING_CREDIT_RECEIPT positive (they paid it back).
   * S23-1: a credit used on a bill is two rows that net to nil - OPENING_CREDIT_APPLIED negative (settles the bill)
   * and OPENING_CREDIT_USED positive (the credit used up).
   */
  readonly amountPaise: number;
  readonly balancePaise: number;
}

export interface SupplierStatement {
  readonly supplierId: string;
  readonly supplierName: string;
  readonly rows: readonly SupplierStatementRow[];
  /** Option (a), S26-1: Payables less Supplier Credits for this supplier (the sum of the rows); may be negative. */
  readonly closingBalancePaise: number;
}

/**
 * R8 purchase returns (migration v19) - the supplier mirror of a credit note.
 *
 * Deliberately shaped like CreditNoteLine / CreditNote, because that is exactly what this is on
 * the other side of the books, and the next person should not have to learn two vocabularies.
 */
export interface PurchaseReturnLine {
  /** Absent for a line that was never a stock item (a service, freight, a one-off). */
  readonly itemId?: string;
  readonly description: string;
  readonly quantity: number;
  /** Must be the price the BILL charged for this item: that is what the stock layer holds. */
  readonly unitPricePaise: number;
  /** I-Q1: absent / null = the rate of the bill line it returns (matched on item and price), else the bill's rate. */
  readonly taxRateBasisPoints?: number | null;
}

export interface PurchaseReturnInput {
  readonly id?: string;
  readonly billId: string;
  /** S17-4: the app numbers a purchase return (PR-001/25-26); given only by the import path. */
  readonly number?: string;
  readonly reason: string;
  /**
   * YYYY-MM-DD, the day the goods actually went back. Defaults to today (IST).
   *
   * A credit note has no date of its own and is dated at finalize instead (S4-8), which the owner
   * has an open complaint about (S8-4: a return cannot be back-dated). A purchase return is new,
   * so it carries its own document date from the start rather than inheriting that problem.
   */
  readonly returnDate?: string;
  readonly lines: readonly PurchaseReturnLine[];
}

export interface PurchaseReturnRecord {
  readonly id: string;
  readonly billId: string;
  readonly number: string;
  readonly reason: string;
  readonly returnDate: string;
  readonly status: PurchaseDocumentStatus;
  readonly lines: readonly PurchaseReturnLine[];
  /** The lines: what the goods were billed at. */
  readonly valuePaise: number;
  /**
   * P5: the NET value posted to stock / expense when the return was finalized (before GST, after the
   * bill discount given back). 0 for a draft. Equals `valuePaise` on a bill with no discount.
   */
  readonly postedValuePaise: number;
  /** Always false since S21-3 (FIX-2): everything posts; the v33 `before_opening` column stays but is never written. */
  readonly beforeOpening: boolean;
}

/** What a finalized return is worth back from the supplier, and how much is still undischarged. */
export interface PurchaseReturnBalance {
  /** Posted to SUPPLIER_CREDITS: the part that exceeded what was still owed on the bill. */
  readonly creditPaise: number;
  readonly refundedPaise: number;
  readonly outstandingPaise: number;
}
