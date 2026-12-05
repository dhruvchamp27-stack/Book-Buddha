import { describe, expect, it } from "vitest";
import { insertStatementLine } from "../banking/statement-lines.js";
import { AccountingRepository } from "./repository.js";
import { buildCustomerStatement } from "./reports-customers.js";
import { creditNoteReport } from "./reports-sales.js";
import { todayAt } from "./test-clock.js";

/**
 * A2 slice 1, task 2: cancel a credit-note refund and a supplier refund, by reversal.
 *
 * Hand figures (paise): invoice 1,000 paid in full, credit note 300, refund of 300 from the bank.
 * Cancelling the refund puts the 300 back owed to the customer: Bank back up, Customer Credits
 * back to a 300 credit, the note's outstanding 300 again. Supplier mirror: bill 2,000 paid,
 * return 500, refund 500.
 */

const BACKDATED = { confirmBackdatedMonth: true } as const;

function world() {
  const r = new AccountingRepository(":memory:", todayAt("2026-01-05"));
  const companyId = r.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = r.createBusiness({ companyId, name: "Books" });
  const customerId = r.createCustomer({ companyId, name: "Ramesh" });
  const supplierId = r.createSupplier({ companyId, name: "Paper Co" });
  const itemId = r.createItem({ companyId, name: "Novel", unit: "each", trackStock: false });
  r.db
    .prepare("INSERT INTO chart_accounts (code, company_id, name, type, role, parent_code, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, 1, ?, ?)")
    .run("SBI", companyId, "SBI", "ASSET", "BANK", "2025-01-01T00:00:00.000Z", "2025-01-01T00:00:00.000Z");
  const bal = (account: string): number =>
    (r.db.prepare("SELECT COALESCE(SUM(debit_paise), 0) - COALESCE(SUM(credit_paise), 0) AS b FROM journal_lines WHERE account = ?").get(account) as { b: number }).b;
  const audit = (action: string): number =>
    (r.db.prepare("SELECT COUNT(*) AS n FROM audit_events WHERE action = ?").get(action) as { n: number }).n;

  /** INV 1,000 (1 Dec), paid 1,000 (5 Dec), CN 300 (10 Dec), refund R1 300 from the bank (12 Dec). */
  const customerSide = (): { noteId: string; bankBefore: number } => {
    r.saveDraft({
      id: "INV-1", number: "INV-1", businessId, customerId, paymentAccount: "RECEIVABLES", status: "DRAFT",
      taxType: "NONE", taxRateBasisPoints: 0, invoiceDate: "2025-12-01",
      lines: [{ itemId, description: "Line", quantity: 1, unitPricePaise: 100_000 }],
    });
    r.finalizeInvoice("INV-1", BACKDATED);
    r.recordPayment("INV-1", 100_000, "2025-12-05", {}, BACKDATED);
    r.saveCreditNote({
      id: "CN-1", invoiceId: "INV-1", number: "CN-1", reason: "Return", noteDate: "2025-12-10", status: "DRAFT",
      lines: [{ itemId, description: "Returned", quantity: 1, unitPricePaise: 30_000 }],
    });
    r.finalizeCreditNote("CN-1", BACKDATED);
    const bankBefore = bal("SBI");
    r.recordCreditNoteRefund({ id: "R1", creditNoteId: "CN-1", amountPaise: 30_000, refundedOn: "2025-12-12", moneyAccount: "SBI", ...BACKDATED });
    return { noteId: "CN-1", bankBefore };
  };
  /** Bill 2,000 (1 Dec), paid (2 Dec), return 500 (10 Dec), refund 500 from the bank (12 Dec). */
  const supplierSide = (): { returnId: string; bankBefore: number } => {
    const bill = r.createPurchaseBill({
      businessId, supplierId, number: "BILL-1", billDate: "2025-12-01", paymentAccount: "PAYABLES",
      lines: [{ itemId, description: "Line", quantity: 20, unitPricePaise: 10_000 }],
    });
    r.finalizePurchaseBill(bill.id, BACKDATED);
    r.recordSupplierPayment({ billId: bill.id, amountPaise: 200_000, paidOn: "2025-12-02", ...BACKDATED });
    const ret = r.createPurchaseReturn({
      billId: bill.id, number: "PR-1", reason: "Faulty", returnDate: "2025-12-10",
      lines: [{ itemId, description: "Novel", quantity: 5, unitPricePaise: 10_000 }],
    });
    r.finalizePurchaseReturn(ret.id, BACKDATED);
    const bankBefore = bal("SBI");
    r.recordSupplierRefund({ id: "S1", purchaseReturnId: ret.id, amountPaise: 50_000, refundedOn: "2025-12-12", moneyAccount: "SBI", ...BACKDATED });
    return { returnId: ret.id, bankBefore };
  };
  return { r, companyId, businessId, customerId, bal, audit, customerSide, supplierSide };
}

describe("A2: cancel a credit-note refund", () => {
  it("cancels a credit-note refund by reversal", () => {
    const w = world();
    const { noteId, bankBefore } = w.customerSide();
    expect(w.bal("SBI")).toBe(bankBefore - 30_000);
    expect(w.bal("CUSTOMER_CREDITS")).toBe(0);

    const reversal = w.r.cancelCreditNoteRefund("R1", "paid in error");
    expect(reversal.id).toBe("je-refund-R1-reversal");
    const entry = w.r.db.prepare("SELECT entry_date, business_id FROM journal_entries WHERE id = ?").get(reversal.id) as { entry_date: string; business_id: string };
    expect(entry.entry_date).toBe("2026-01-05");
    expect(entry.business_id).toBe(w.businessId);
    expect(w.bal("SBI")).toBe(bankBefore);
    expect(w.bal("CUSTOMER_CREDITS")).toBe(-30_000);
    expect(w.r.getCreditNoteBalance(noteId)).toMatchObject({ outstandingPaise: 30_000, dischargedPaise: 0 });
    const row = w.r.db.prepare("SELECT cancelled_on, cancellation_reason, reversal_entry_id FROM credit_note_refunds WHERE id = 'R1'").get();
    expect(row).toEqual({ cancelled_on: "2026-01-05", cancellation_reason: "paid in error", reversal_entry_id: "je-refund-R1-reversal" });
    expect(w.audit("credit_note.refund_cancelled")).toBe(1);
  });

  it("refuses a second cancel and an unknown id", () => {
    const w = world();
    w.customerSide();
    w.r.cancelCreditNoteRefund("R1");
    expect(() => w.r.cancelCreditNoteRefund("R1")).toThrow(/already cancelled/);
    expect(() => w.r.cancelCreditNoteRefund("nope")).toThrow("No refund nope.");
  });

  it("refuses while on a bank line", () => {
    const w = world();
    w.customerSide();
    const stmt = insertStatementLine(w.r.db, { companyId: w.companyId, accountCode: "SBI", txnDate: "2025-12-12", description: "NEFT REFUND", amountPaise: -30_000, businessId: w.businessId });
    const jl = w.r.db.prepare("SELECT id FROM journal_lines WHERE journal_entry_id = 'je-refund-R1' AND account = 'SBI'").get() as { id: number };
    w.r.db
      .prepare("INSERT INTO bank_statement_line_links (line_id, journal_line_id, journal_entry_id, link_kind, document_id, posted_by_feed, created_at) VALUES (?, ?, 'je-refund-R1', 'EXISTING', NULL, 0, ?)")
      .run(stmt.id, jl.id, "2026-01-05T00:00:00.000Z");
    expect(() => w.r.cancelCreditNoteRefund("R1")).toThrow(/bank statement line/);
    expect(w.r.db.prepare("SELECT cancelled_on FROM credit_note_refunds WHERE id = 'R1'").get()).toEqual({ cancelled_on: null });
  });

  it("then the credit note itself can be cancelled", () => {
    const w = world();
    const { noteId } = w.customerSide();
    expect(() => w.r.cancelCreditNote(noteId)).toThrow(/cancel the refund or undo the use first/);
    w.r.cancelCreditNoteRefund("R1");
    expect(() => w.r.cancelCreditNote(noteId)).not.toThrow();
  });

  it("a refund can be recorded again after the cancel", () => {
    const w = world();
    const { noteId } = w.customerSide();
    w.r.cancelCreditNoteRefund("R1");
    w.r.recordCreditNoteRefund({ id: "R2", creditNoteId: noteId, amountPaise: 30_000, refundedOn: "2026-01-05", moneyAccount: "SBI" });
    expect(w.r.getCreditNoteBalance(noteId)).toMatchObject({ outstandingPaise: 0, dischargedPaise: 30_000 });
  });

  it("customer report readers ignore the cancelled refund", () => {
    const w = world();
    w.customerSide();
    expect(buildCustomerStatement(w.r.db, { customerId: w.customerId }).unappliedCreditPaise).toBe(0);
    w.r.cancelCreditNoteRefund("R1");
    expect(buildCustomerStatement(w.r.db, { customerId: w.customerId }).unappliedCreditPaise).toBe(30_000);
    const row = creditNoteReport(w.r.db, {}).rows.find((x) => x.creditNoteId === "CN-1");
    expect(row).toMatchObject({ refundedPaise: 0, outstandingPaise: 30_000 });
  });

  it("lists refunds with their cancel state", () => {
    const w = world();
    const { noteId } = w.customerSide();
    expect(w.r.listCreditNoteRefunds(noteId)).toEqual([
      { id: "R1", amountPaise: 30_000, date: "2025-12-12", moneyAccount: "SBI", paymentMode: null, paymentReference: null, cancelledOn: null, cancellationReason: null },
    ]);
    w.r.cancelCreditNoteRefund("R1", "wrong");
    expect(w.r.listCreditNoteRefunds(noteId)[0]).toMatchObject({ id: "R1", cancelledOn: "2026-01-05", cancellationReason: "wrong" });
  });
});

describe("A2: cancel a supplier refund", () => {
  it("cancels a supplier refund by reversal", () => {
    const w = world();
    const { returnId, bankBefore } = w.supplierSide();
    expect(w.bal("SBI")).toBe(bankBefore + 50_000);
    expect(w.bal("SUPPLIER_CREDITS")).toBe(0);

    const reversal = w.r.cancelSupplierRefund("S1", "bounced");
    expect(reversal.id).toBe("je-supplier-refund-S1-reversal");
    expect(w.bal("SBI")).toBe(bankBefore);
    expect(w.bal("SUPPLIER_CREDITS")).toBe(50_000);
    expect(w.r.getPurchaseReturnBalance(returnId)).toMatchObject({ outstandingPaise: 50_000, refundedPaise: 0 });
    expect(w.r.db.prepare("SELECT cancelled_on, cancellation_reason, reversal_entry_id FROM supplier_refunds WHERE id = 'S1'").get())
      .toEqual({ cancelled_on: "2026-01-05", cancellation_reason: "bounced", reversal_entry_id: "je-supplier-refund-S1-reversal" });
    expect(w.audit("purchase_return.refund_cancelled")).toBe(1);
  });

  it("refuses a second cancel and an unknown id", () => {
    const w = world();
    w.supplierSide();
    w.r.cancelSupplierRefund("S1");
    expect(() => w.r.cancelSupplierRefund("S1")).toThrow(/already cancelled/);
    expect(() => w.r.cancelSupplierRefund("nope")).toThrow("No refund nope.");
  });

  it("the return can then be cancelled", () => {
    const w = world();
    const { returnId } = w.supplierSide();
    expect(() => w.r.cancelPurchaseReturn(returnId)).toThrow(/cancel the refund first/);
    w.r.cancelSupplierRefund("S1");
    expect(() => w.r.cancelPurchaseReturn(returnId)).not.toThrow();
  });

  it("lists refunds with their cancel state", () => {
    const w = world();
    const { returnId } = w.supplierSide();
    expect(w.r.listSupplierRefunds(returnId)).toEqual([
      { id: "S1", amountPaise: 50_000, date: "2025-12-12", moneyAccount: "SBI", paymentMode: null, paymentReference: null, cancelledOn: null, cancellationReason: null },
    ]);
    w.r.cancelSupplierRefund("S1");
    expect(w.r.listSupplierRefunds(returnId)[0]).toMatchObject({ cancelledOn: "2026-01-05", cancellationReason: null });
  });
});
