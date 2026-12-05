import { describe, expect, it } from "vitest";
import { AccountingRepository } from "./repository.js";
import { buildCustomerStatement } from "./reports-customers.js";
import { todayAt } from "./test-clock.js";

/**
 * A2/A3 slice 2, task 4: the statement shows the notes, refunds and credit uses that hang off
 * paid-at-once (CASH) invoices and bills. The cash invoice / bill itself has NO row. The closing is
 * still Receivables - Customer Credits (customer) and Payables - Supplier Credits (supplier).
 * Figures are paise (300 = 30,000).
 */

const D = "2026-01-05";

function world() {
  const r = new AccountingRepository(":memory:", todayAt(D));
  const companyId = r.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = r.createBusiness({ companyId, name: "Books" });
  const customerId = r.createCustomer({ companyId, name: "Ramesh" });
  const supplierId = r.createSupplier({ companyId, name: "Paper Co" });
  const itemId = r.createItem({ companyId, name: "Novel", unit: "each", trackStock: false });
  const stockId = r.createItem({ companyId, name: "Stocked", unit: "each", trackStock: true });
  const bal = (account: string): number =>
    (r.db.prepare("SELECT COALESCE(SUM(debit_paise), 0) - COALESCE(SUM(credit_paise), 0) AS b FROM journal_lines WHERE account = ?").get(account) as { b: number }).b;
  const receivablesLessCredits = (): number => bal("RECEIVABLES") + bal("CUSTOMER_CREDITS");
  const payablesLessCredits = (): number => 0 - bal("PAYABLES") - bal("SUPPLIER_CREDITS");

  const invoice = (id: string, account: "CASH" | "RECEIVABLES"): void => {
    r.saveDraft({
      id, number: id, businessId, customerId, paymentAccount: account, status: "DRAFT",
      taxType: "NONE", taxRateBasisPoints: 0, invoiceDate: D,
      lines: [{ itemId, description: "Line", quantity: 1, unitPricePaise: 100_000 }],
    });
    r.finalizeInvoice(id);
  };
  const noteLines = [{ itemId, description: "Returned", quantity: 1, unitPricePaise: 30_000 }];
  const note = (): void => {
    r.saveCreditNote({ id: "CN-1", invoiceId: "INV-1", number: "CN-1", reason: "Return", status: "DRAFT", lines: noteLines });
    r.finalizeCreditNote("CN-1");
  };
  const refund = (): void => {
    r.recordCreditNoteRefund({ id: "R1", creditNoteId: "CN-1", amountPaise: 30_000, refundedOn: D, paymentAccount: "CASH" });
  };
  const statement = () => buildCustomerStatement(r.db, { customerId });
  const rowsOf = () => statement().rows.map((x) => [x.type, x.amountPaise, x.balancePaise, x.documentId]);

  const cashBill = () => {
    const b = r.createPurchaseBill({
      businessId, supplierId, number: "BILL-1", billDate: D, paymentAccount: "CASH",
      lines: [{ itemId: stockId, description: "Stock", quantity: 20, unitPricePaise: 10_000 }],
    });
    r.finalizePurchaseBill(b.id);
    const ret = r.createPurchaseReturn({
      billId: b.id, number: "PR-1", reason: "Faulty", returnDate: D,
      lines: [{ itemId: stockId, description: "Stock", quantity: 5, unitPricePaise: 10_000 }],
    });
    r.finalizePurchaseReturn(ret.id);
    return { billId: b.id, returnId: ret.id };
  };
  const supplierRows = () => r.getSupplierStatement(supplierId).rows.map((x) => [x.type, x.amountPaise, x.balancePaise, x.documentId]);
  const supplierClosing = () => r.getSupplierStatement(supplierId).closingBalancePaise;
  return { r, bal, receivablesLessCredits, payablesLessCredits, invoice, note, noteLines, refund, statement, rowsOf, cashBill, supplierRows, supplierClosing };
}

describe("A3 slice 2: customer statement, notes on cash sales", () => {
  it("counter return nets to nil: -300 and +300, no row for the cash invoice", () => {
    const w = world();
    w.invoice("INV-1", "CASH");
    w.r.returnAndRefundNow({
      id: "CN-1", invoiceId: "INV-1", reason: "Return", noteDate: D, number: "CN-1", refundId: "R1", paymentAccount: "CASH",
      lines: w.noteLines,
    });
    expect(w.rowsOf()).toEqual([
      ["CREDIT_NOTE", -30_000, -30_000, "INV-1"],
      ["CREDIT_NOTE_REFUND", 30_000, 0, "INV-1"],
    ]);
    expect(w.statement().documents).toEqual([]);
    expect(w.statement().closingBalancePaise).toBe(0);
    expect(w.receivablesLessCredits()).toBe(0);
  });

  it("cash-sale note not yet refunded: closing -300 = 0 less Customer Credits 300", () => {
    const w = world();
    w.invoice("INV-1", "CASH");
    w.note();
    expect(w.rowsOf()).toEqual([["CREDIT_NOTE", -30_000, -30_000, "INV-1"]]);
    expect(w.statement().closingBalancePaise).toBe(-30_000);
    expect(w.receivablesLessCredits()).toBe(-30_000);
    expect(w.statement().unappliedCreditPaise).toBe(30_000);
  });

  it("cash-sale credit used on a credit invoice", () => {
    const w = world();
    w.invoice("INV-1", "CASH");
    w.note();
    w.invoice("INV-2", "RECEIVABLES");
    w.r.applyCreditNote({ id: "AP-1", creditNoteId: "CN-1", invoiceId: "INV-2", amountPaise: 30_000, appliedOn: D });
    expect(w.rowsOf()).toEqual([
      ["INVOICE", 100_000, 100_000, "INV-2"],
      ["CREDIT_NOTE", -30_000, 70_000, "INV-1"],
      ["CREDIT_USED", 30_000, 100_000, "INV-1"],
      ["CREDIT_APPLIED", -30_000, 70_000, "INV-2"],
    ]);
    expect(w.statement().closingBalancePaise).toBe(70_000);
    expect(w.bal("RECEIVABLES")).toBe(70_000);
    expect(w.bal("CUSTOMER_CREDITS")).toBe(0);
    expect(w.receivablesLessCredits()).toBe(70_000);
  });

  it("cancelled cash-sale note (after its refund is cancelled): two rows netting to nil", () => {
    const w = world();
    w.invoice("INV-1", "CASH");
    w.note();
    w.refund();
    w.r.cancelCreditNoteRefund("R1");
    w.r.cancelCreditNote("CN-1");
    const notes = w.statement().rows.filter((x) => x.type === "CREDIT_NOTE");
    expect(notes.map((x) => [x.amountPaise, x.isReversal])).toEqual([[-30_000, false], [30_000, true]]);
    expect(w.statement().rows.map((x) => x.type)).toEqual(["CREDIT_NOTE", "CREDIT_NOTE"]);
    expect(w.statement().closingBalancePaise).toBe(0);
    expect(w.receivablesLessCredits()).toBe(0);
  });
});

describe("A3 slice 2: supplier statement, returns on paid-at-once bills", () => {
  it("return refunded: -500 and +500, closing 0, no row for the bill", () => {
    const w = world();
    const { billId, returnId } = w.cashBill();
    w.r.recordSupplierRefund({ id: "S1", purchaseReturnId: returnId, amountPaise: 50_000, refundedOn: D, paymentAccount: "CASH" });
    expect(w.supplierRows()).toEqual([
      ["RETURN", -50_000, -50_000, billId],
      ["SUPPLIER_REFUND", 50_000, 0, billId],
    ]);
    expect(w.supplierClosing()).toBe(0);
    expect(w.payablesLessCredits()).toBe(0);
  });

  it("return not refunded: closing -500 = Payables 0 less Supplier Credits 500", () => {
    const w = world();
    const { billId } = w.cashBill();
    expect(w.supplierRows()).toEqual([["RETURN", -50_000, -50_000, billId]]);
    expect(w.supplierClosing()).toBe(-50_000);
    expect(w.payablesLessCredits()).toBe(-50_000);
  });
});
