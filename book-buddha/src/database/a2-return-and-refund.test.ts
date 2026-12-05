import { describe, expect, it } from "vitest";
import { AccountingRepository, RepositoryValidationError } from "./repository.js";
import { todayAt } from "./test-clock.js";

/**
 * A2 slice 2, task 2: "Return and refund now" at the counter. Hand figures (paise), GST left out:
 * INV 1,000 CASH (100000), return 300 (30000); bill 2,000 CASH, return 500 (50000).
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
  const entryLines = (id: string) =>
    r.db.prepare("SELECT account, debit_paise AS d, credit_paise AS c FROM journal_lines WHERE journal_entry_id = ? ORDER BY account").all(id) as Array<{ account: string; d: number; c: number }>;
  const count = (table: string): number => (r.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
  const counts = () => ({ notes: count("credit_notes"), returns: count("purchase_returns"), entries: count("journal_entries"), audit: count("audit_events") });
  const invoice = (paymentAccount: "CASH" | "RECEIVABLES", date = D): void => {
    r.saveDraft({
      id: "INV-1", number: "INV-1", businessId, customerId, paymentAccount, status: "DRAFT",
      taxType: "NONE", taxRateBasisPoints: 0, invoiceDate: date,
      lines: [{ itemId, description: "Line", quantity: 1, unitPricePaise: 100_000 }],
    });
    r.finalizeInvoice("INV-1", { confirmBackdatedMonth: true });
  };
  const counter = (extra: object = {}) =>
    r.returnAndRefundNow({
      id: "CN-1", invoiceId: "INV-1", reason: "Return", noteDate: D, refundId: "R1", paymentAccount: "CASH",
      lines: [{ itemId, description: "Returned", quantity: 1, unitPricePaise: 30_000 }], ...extra,
    });
  const bill = (paymentAccount: "CASH" | "PAYABLES") => {
    const b = r.createPurchaseBill({
      businessId, supplierId, number: "BILL-1", billDate: D, paymentAccount,
      lines: [{ itemId: stockId, description: "Stock", quantity: 20, unitPricePaise: 10_000 }],
    });
    r.finalizePurchaseBill(b.id);
    return b;
  };
  const counterBill = (billId: string, extra: object = {}) =>
    r.returnAndRefundNowOnBill({
      id: "PR-X", billId, reason: "Faulty", returnDate: D, refundId: "S1", paymentAccount: "CASH",
      lines: [{ itemId: stockId, description: "Stock", quantity: 5, unitPricePaise: 10_000 }], ...extra,
    });
  return { r, bal, entryLines, counts, invoice, counter, bill, counterBill };
}

describe("A2 slice 2: return and refund now", () => {
  it("counter return on a cash sale", () => {
    const w = world();
    w.invoice("CASH");
    const out = w.counter();
    expect(out.creditNoteId).toBe("CN-1");
    expect(out.refundId).toBe("R1");
    expect(w.entryLines("je-credit-note-CN-1")).toEqual([
      { account: "CUSTOMER_CREDITS", d: 0, c: 30_000 },
      { account: "SALES", d: 30_000, c: 0 },
    ]);
    expect(w.entryLines("je-refund-R1")).toEqual([
      { account: "CASH", d: 0, c: 30_000 },
      { account: "CUSTOMER_CREDITS", d: 30_000, c: 0 },
    ]);
    expect(out.noteEntry.id).toBe("je-credit-note-CN-1");
    expect(out.refundEntry.id).toBe("je-refund-R1");
    expect(w.bal("CASH")).toBe(70_000);
    expect(w.bal("SALES")).toBe(-70_000);
    expect(w.bal("CUSTOMER_CREDITS")).toBe(0);
    expect(w.r.getCreditNoteBalance("CN-1")).toMatchObject({ refundablePaise: 30_000, outstandingPaise: 0 });
    expect(w.r.getCreditNote("CN-1").number).toMatch(/^CN-/);
    const events = w.r.db.prepare("SELECT action FROM audit_events WHERE action LIKE 'credit_note.%' ORDER BY rowid").all() as Array<{ action: string }>;
    expect(events.map((e) => e.action)).toEqual([
      "credit_note.created", "credit_note.finalized", "credit_note.refunded", "credit_note.returned_and_refunded",
    ]);
    expect(w.r.verifyAuditChain().ok).toBe(true);
  });

  it("counter return on a paid-at-once bill", () => {
    const w = world();
    const b = w.bill("CASH");
    expect(w.bal("CASH")).toBe(-200_000);
    const out = w.counterBill(b.id);
    expect(out.purchaseReturnId).toBe("PR-X");
    expect(w.entryLines("je-supplier-refund-S1")).toEqual([
      { account: "CASH", d: 50_000, c: 0 },
      { account: "SUPPLIER_CREDITS", d: 0, c: 50_000 },
    ]);
    expect(w.bal("SUPPLIER_CREDITS")).toBe(0);
    expect(w.bal("CASH")).toBe(-150_000);
    expect(w.r.getPurchaseReturnBalance("PR-X")).toMatchObject({ creditPaise: 50_000, outstandingPaise: 0 });
    const events = w.r.db.prepare("SELECT action FROM audit_events WHERE action LIKE 'purchase_return.%' ORDER BY rowid").all() as Array<{ action: string }>;
    expect(events.map((e) => e.action)).toEqual([
      "purchase_return.created", "purchase_return.finalized", "purchase_return.refunded", "purchase_return.returned_and_refunded",
    ]);
  });

  it("refuses a credit invoice and a credit bill; nothing is written", () => {
    const w = world();
    w.invoice("RECEIVABLES");
    const before = w.counts();
    expect(() => w.counter()).toThrow("This sale was on credit: make the credit note, then refund what is left.");
    expect(w.counts()).toEqual(before);
    const b = w.bill("PAYABLES");
    const beforeBill = w.counts();
    expect(() => w.counterBill(b.id)).toThrow(RepositoryValidationError);
    expect(w.counts()).toEqual(beforeBill);
  });

  it("all or nothing: no refund account picked means nothing is saved", () => {
    const w = world();
    w.invoice("CASH");
    const before = w.counts();
    expect(() => w.counter({ paymentAccount: undefined })).toThrow("Pick the account the refund was paid from.");
    expect(w.counts()).toEqual(before);
    expect(w.r.verifyAuditChain().ok).toBe(true);
    // a failure AFTER the note was saved and finalized (unknown refund account) rolls everything back too
    expect(() => w.counter({ paymentAccount: undefined, moneyAccount: "NOPE" })).toThrow(RepositoryValidationError);
    expect(w.counts()).toEqual(before);
    expect(w.r.verifyAuditChain().ok).toBe(true);
    // and the supplier side
    const b = w.bill("CASH");
    const beforeBill = w.counts();
    expect(() => w.counterBill(b.id, { paymentAccount: undefined })).toThrow("Pick the account the refund was received into.");
    expect(() => w.counterBill(b.id, { paymentAccount: undefined, moneyAccount: "NOPE" })).toThrow(RepositoryValidationError);
    expect(w.counts()).toEqual(beforeBill);
    expect(w.r.verifyAuditChain().ok).toBe(true);
  });

  it("unknown invoice is refused", () => {
    const w = world();
    expect(() => w.counter({ invoiceId: "NOPE" })).toThrow(RepositoryValidationError);
  });

  it("back-dated counter return needs one confirm that covers both the note and the refund", () => {
    const w = world();
    w.invoice("CASH", "2025-11-01");
    const before = w.counts();
    expect(() => w.counter({ noteDate: "2025-12-10" })).toThrow(RepositoryValidationError);
    expect(w.counts()).toEqual(before);
    w.counter({ noteDate: "2025-12-10", confirmBackdatedMonth: true });
    const dates = w.r.db.prepare("SELECT id, entry_date FROM journal_entries WHERE id IN ('je-credit-note-CN-1', 'je-refund-R1') ORDER BY id").all();
    expect(dates).toEqual([
      { id: "je-credit-note-CN-1", entry_date: "2025-12-10" },
      { id: "je-refund-R1", entry_date: "2025-12-10" },
    ]);
  });

  it("each half cancels on its own: refund first, then the note", () => {
    const w = world();
    w.invoice("CASH");
    w.counter();
    expect(() => w.r.cancelCreditNote("CN-1")).toThrow(RepositoryValidationError);
    w.r.cancelCreditNoteRefund("R1");
    expect(w.bal("CASH")).toBe(100_000);
    expect(w.bal("CUSTOMER_CREDITS")).toBe(-30_000);
    w.r.cancelCreditNote("CN-1");
    expect(w.bal("CUSTOMER_CREDITS")).toBe(0);
    expect(w.bal("SALES")).toBe(-100_000);
  });
});
