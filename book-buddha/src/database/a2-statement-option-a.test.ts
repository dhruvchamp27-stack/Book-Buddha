import { describe, expect, it } from "vitest";
import { AccountingRepository } from "./repository.js";
import { buildCustomerStatement } from "./reports-customers.js";
import { todayAt } from "./test-clock.js";

/**
 * A2 slice 1, task 6: statements switch to option (a), S26-1.
 *
 * One running balance. A credit note is a minus row for its full amount; its refund, and its use on
 * another invoice, are plus rows. Closing = Receivables - Customer Credits for the party (may be
 * negative). Supplier side: closing = Payables - Supplier Credits. Figures are paise (300 = 30,000).
 * A cancelled refund and an undone use have no row at all (S13-1).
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
  /** Debit less credit on one account (the only customer / supplier in these books is the one party). */
  const bal = (account: string): number =>
    (r.db.prepare("SELECT COALESCE(SUM(debit_paise), 0) - COALESCE(SUM(credit_paise), 0) AS b FROM journal_lines WHERE account = ?").get(account) as { b: number }).b;
  /** Receivables less Customer Credits (a credit balance is negative in debit-less-credit terms). */
  const receivablesLessCredits = (): number => bal("RECEIVABLES") + bal("CUSTOMER_CREDITS");
  /** Payables less Supplier Credits. */
  const payablesLessCredits = (): number => 0 - bal("PAYABLES") - bal("SUPPLIER_CREDITS");

  const invoice = (id: string, date: string): void => {
    r.saveDraft({
      id, number: id, businessId, customerId, paymentAccount: "RECEIVABLES", status: "DRAFT",
      taxType: "NONE", taxRateBasisPoints: 0, invoiceDate: date,
      lines: [{ itemId, description: "Line", quantity: 1, unitPricePaise: 100_000 }],
    });
    r.finalizeInvoice(id, BACKDATED);
  };
  /** INV-001 100,000 (1 Dec), paid in full (5 Dec), CN-001 30,000 (10 Dec). */
  const noteOnPaidInvoice = (): void => {
    invoice("INV-001", "2025-12-01");
    r.recordPayment("INV-001", 100_000, "2025-12-05", {}, BACKDATED);
    r.saveCreditNote({
      id: "CN-001", invoiceId: "INV-001", number: "CN-001", reason: "Return", noteDate: "2025-12-10", status: "DRAFT",
      lines: [{ itemId, description: "Returned", quantity: 1, unitPricePaise: 30_000 }],
    });
    r.finalizeCreditNote("CN-001", BACKDATED);
  };
  const refund = (): void => {
    r.recordCreditNoteRefund({ id: "R1", creditNoteId: "CN-001", amountPaise: 30_000, refundedOn: "2025-12-12", moneyAccount: "SBI", ...BACKDATED });
  };
  /** INV-002 100,000 (15 Dec) and CN-001 used on it for 30,000 (20 Dec). */
  const useOnInv2 = (): void => {
    invoice("INV-002", "2025-12-15");
    r.applyCreditNote({ id: "AP-1", creditNoteId: "CN-001", invoiceId: "INV-002", amountPaise: 30_000, appliedOn: "2025-12-20", ...BACKDATED });
  };
  const statement = () => buildCustomerStatement(r.db, { customerId });
  const rowsOf = () => statement().rows.map((x) => [x.type, x.amountPaise, x.balancePaise, x.documentId]);

  /** Bill 200,000 (1 Dec); optionally paid (2 Dec); return 50,000 (10 Dec). */
  const bill = (paid: boolean) => {
    const b = r.createPurchaseBill({
      businessId, supplierId, number: "BILL-1", billDate: "2025-12-01", paymentAccount: "PAYABLES",
      lines: [{ itemId, description: "Line", quantity: 20, unitPricePaise: 10_000 }],
    });
    r.finalizePurchaseBill(b.id, BACKDATED);
    if (paid) r.recordSupplierPayment({ billId: b.id, amountPaise: 200_000, paidOn: "2025-12-02", ...BACKDATED });
    const ret = r.createPurchaseReturn({
      billId: b.id, number: "PR-1", reason: "Faulty", returnDate: "2025-12-10",
      lines: [{ itemId, description: "Novel", quantity: 5, unitPricePaise: 10_000 }],
    });
    r.finalizePurchaseReturn(ret.id, BACKDATED);
    return { billId: b.id, returnId: ret.id };
  };
  const supplierRefund = (returnId: string): void => {
    r.recordSupplierRefund({ id: "S1", purchaseReturnId: returnId, amountPaise: 50_000, refundedOn: "2025-12-12", moneyAccount: "SBI", ...BACKDATED });
  };
  const supplierRows = () => r.getSupplierStatement(supplierId).rows.map((x) => [x.type, x.amountPaise, x.balancePaise]);
  return { r, bal, receivablesLessCredits, payablesLessCredits, noteOnPaidInvoice, refund, useOnInv2, statement, rowsOf, bill, supplierRefund, supplierRows, supplierId };
}

describe("A2: customer statement, option (a)", () => {
  it("Ramesh, note then refund", () => {
    const w = world();
    w.noteOnPaidInvoice();
    w.refund();
    expect(w.rowsOf()).toEqual([
      ["INVOICE", 100_000, 100_000, "INV-001"],
      ["PAYMENT", -100_000, 0, "INV-001"],
      ["CREDIT_NOTE", -30_000, -30_000, "INV-001"],
      ["CREDIT_NOTE_REFUND", 30_000, 0, "INV-001"],
    ]);
    expect(w.statement().closingBalancePaise).toBe(0);
    expect(w.receivablesLessCredits()).toBe(0);
  });

  it("refund cancelled: the refund row is gone", () => {
    const w = world();
    w.noteOnPaidInvoice();
    w.refund();
    w.r.cancelCreditNoteRefund("R1");
    expect(w.statement().rows.map((x) => x.type)).toEqual(["INVOICE", "PAYMENT", "CREDIT_NOTE"]);
    expect(w.statement().closingBalancePaise).toBe(-30_000);
    expect(w.receivablesLessCredits()).toBe(-30_000);
  });

  it("note with no refund yet: the note shows as a minus row and closing is negative", () => {
    const w = world();
    w.noteOnPaidInvoice();
    expect(w.statement().closingBalancePaise).toBe(-30_000);
    expect(w.statement().closingBalancePaise).toBe(w.receivablesLessCredits());
    expect(w.statement().unappliedCreditPaise).toBe(30_000);
  });

  it("credit used instead of a refund", () => {
    const w = world();
    w.noteOnPaidInvoice();
    w.useOnInv2();
    expect(w.rowsOf()).toEqual([
      ["INVOICE", 100_000, 100_000, "INV-001"],
      ["PAYMENT", -100_000, 0, "INV-001"],
      ["CREDIT_NOTE", -30_000, -30_000, "INV-001"],
      ["INVOICE", 100_000, 70_000, "INV-002"],
      ["CREDIT_USED", 30_000, 100_000, "INV-001"],
      ["CREDIT_APPLIED", -30_000, 70_000, "INV-002"],
    ]);
    const used = w.statement().rows.find((x) => x.type === "CREDIT_USED");
    expect(used?.reference).toBe("INV-002");
    expect(w.statement().closingBalancePaise).toBe(70_000);
    expect(w.bal("RECEIVABLES")).toBe(70_000);
    expect(w.bal("CUSTOMER_CREDITS")).toBe(0);
    expect(w.receivablesLessCredits()).toBe(70_000);
  });

  it("use undone: both rows are gone and closing is still 70,000", () => {
    const w = world();
    w.noteOnPaidInvoice();
    w.useOnInv2();
    w.r.unapplyCreditNote({ id: "AP-1", reversedOn: "2026-01-05" });
    const types = w.statement().rows.map((x) => x.type);
    expect(types).not.toContain("CREDIT_USED");
    expect(types).not.toContain("CREDIT_APPLIED");
    expect(w.statement().closingBalancePaise).toBe(70_000);
    expect(w.bal("RECEIVABLES")).toBe(100_000);
    expect(w.bal("CUSTOMER_CREDITS")).toBe(-30_000);
    expect(w.receivablesLessCredits()).toBe(70_000);
  });

  it("cancelled note: the note row and its reversal net to nil", () => {
    const w = world();
    w.noteOnPaidInvoice();
    w.r.cancelCreditNote("CN-001");
    const notes = w.statement().rows.filter((x) => x.type === "CREDIT_NOTE");
    expect(notes.map((x) => [x.amountPaise, x.isReversal])).toEqual([[-30_000, false], [30_000, true]]);
    expect(w.statement().closingBalancePaise).toBe(0);
    expect(w.receivablesLessCredits()).toBe(0);
  });
});

describe("A2: supplier statement, option (a)", () => {
  it("bill paid, return, refund", () => {
    const w = world();
    const { returnId } = w.bill(true);
    w.supplierRefund(returnId);
    expect(w.supplierRows()).toEqual([
      ["BILL", 200_000, 200_000],
      ["PAYMENT", -200_000, 0],
      ["RETURN", -50_000, -50_000],
      ["SUPPLIER_REFUND", 50_000, 0],
    ]);
    expect(w.r.getSupplierStatement(w.supplierId).closingBalancePaise).toBe(0);
    expect(w.payablesLessCredits()).toBe(0);
  });

  it("supplier refund cancelled: closing -50,000", () => {
    const w = world();
    const { returnId } = w.bill(true);
    w.supplierRefund(returnId);
    w.r.cancelSupplierRefund("S1");
    expect(w.supplierRows().map((x) => x[0])).toEqual(["BILL", "PAYMENT", "RETURN"]);
    expect(w.r.getSupplierStatement(w.supplierId).closingBalancePaise).toBe(-50_000);
    expect(w.payablesLessCredits()).toBe(-50_000);
  });

  it("return on an unpaid bill: RETURN -50,000, closing 150,000", () => {
    const w = world();
    w.bill(false);
    expect(w.supplierRows()).toEqual([
      ["BILL", 200_000, 200_000],
      ["RETURN", -50_000, 150_000],
    ]);
    expect(w.r.getSupplierStatement(w.supplierId).closingBalancePaise).toBe(150_000);
    expect(w.payablesLessCredits()).toBe(150_000);
  });

  it("cancelled return: a RETURN row and a RETURN_CANCELLED row net to nil", () => {
    const w = world();
    const { returnId } = w.bill(false);
    w.r.cancelPurchaseReturn(returnId);
    expect(w.supplierRows()).toEqual([
      ["BILL", 200_000, 200_000],
      ["RETURN", -50_000, 150_000],
      ["RETURN_CANCELLED", 50_000, 200_000],
    ]);
    expect(w.r.getSupplierStatement(w.supplierId).closingBalancePaise).toBe(200_000);
    expect(w.payablesLessCredits()).toBe(200_000);
  });
});
