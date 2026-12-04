import { describe, expect, it } from "vitest";
import { buildApi } from "../api/server.js";
import { AccountingRepository } from "./repository.js";
import { todayAt } from "./test-clock.js";

/**
 * FIX-3a (owner rulings S21-2 / S21-3). A refund is recorded from the account the money really came
 * out of / went into: the app never suggests or defaults one (this replaces S20-1 (5)). And a refund
 * dated on or before the opening date still posts, but only after the user confirms (like payments).
 *
 * Hand figures: customer side - Rs 1,000 invoice paid in cash, Rs 400 credit note, Rs 400 refund.
 * Supplier side - Rs 400 bill (4 x Rs 100) paid in cash, 2 returned = Rs 200, Rs 200 refund.
 */

const OPENING = "2025-03-31";
const NO_ACCOUNT_CUSTOMER = "Pick the account the refund was paid from.";
const NO_ACCOUNT_SUPPLIER = "Pick the account the refund was received into.";

function world() {
  const r = new AccountingRepository(":memory:", todayAt("2025-03-20"));
  const companyId = r.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = r.createBusiness({ companyId, name: "Books" });
  const customerId = r.createCustomer({ companyId, name: "Host School" });
  const supplierId = r.createSupplier({ companyId, name: "Paper Co" });
  const itemId = r.createItem({ companyId, name: "Novel", unit: "each", trackStock: false });
  r.db
    .prepare("INSERT INTO chart_accounts (code, company_id, name, type, role, parent_code, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, 1, ?, ?)")
    .run("SBI", companyId, "SBI", "ASSET", "BANK", "2025-01-01T00:00:00.000Z", "2025-01-01T00:00:00.000Z");
  const bal = (account: string): number =>
    (r.db.prepare("SELECT COALESCE(SUM(debit_paise), 0) - COALESCE(SUM(credit_paise), 0) AS b FROM journal_lines WHERE account = ?").get(account) as { b: number }).b;
  const entryCount = (): number => (r.db.prepare("SELECT COUNT(*) AS n FROM journal_entries").get() as { n: number }).n;

  /** Invoice 2025-03-01 Rs 1,000, paid in cash, then a Rs 400 credit note dated 2025-03-10. */
  const note = (): string => {
    r.saveDraft({
      id: "INV-1", number: "INV-1", businessId, customerId, paymentAccount: "RECEIVABLES", status: "DRAFT",
      taxType: "NONE", taxRateBasisPoints: 0, invoiceDate: "2025-03-01",
      lines: [{ itemId, description: "Line", quantity: 1, unitPricePaise: 100_000 }],
    });
    r.finalizeInvoice("INV-1");
    r.recordPayment("INV-1", 100_000, "2025-03-02");
    r.saveCreditNote({
      id: "CN-1", invoiceId: "INV-1", number: "CN-1", reason: "Return", noteDate: "2025-03-10", status: "DRAFT",
      lines: [{ itemId, description: "Returned", quantity: 1, unitPricePaise: 40_000 }],
    });
    r.finalizeCreditNote("CN-1");
    return "CN-1";
  };
  /** Bill 2025-03-01 Rs 400, paid in cash, then 2 of 4 returned on 2025-03-10 (Rs 200). */
  const purchaseReturn = (): string => {
    const bill = r.createPurchaseBill({
      businessId, supplierId, number: "BILL-1", billDate: "2025-03-01", paymentAccount: "PAYABLES",
      lines: [{ itemId, description: "Line", quantity: 4, unitPricePaise: 10_000 }],
    });
    r.finalizePurchaseBill(bill.id);
    r.recordSupplierPayment({ billId: bill.id, amountPaise: 40_000, paidOn: "2025-03-02" });
    const ret = r.createPurchaseReturn({
      billId: bill.id, number: "PR-1", reason: "Faulty", returnDate: "2025-03-10",
      lines: [{ itemId, description: "Novel", quantity: 2, unitPricePaise: 10_000 }],
    });
    r.finalizePurchaseReturn(ret.id);
    return ret.id;
  };
  /** An opening set dated 2025-03-31 over the posted history (confirmed, as the overlap rule asks). */
  const setOpening = (): void => {
    r.saveOpeningBalances({
      id: "OB-1", businessId, asAt: OPENING, confirmOpeningOverlap: true,
      lines: [
        { account: "CASH", debitPaise: 100_000, creditPaise: 0 },
        { account: "CAPITAL", debitPaise: 0, creditPaise: 100_000 },
      ],
    });
  };
  return { r, businessId, customerId, bal, entryCount, note, purchaseReturn, setOpening };
}

describe("FIX-3a: a refund needs the account named", () => {
  it("customer refund with no account is refused and posts nothing", () => {
    const w = world();
    const noteId = w.note();
    const before = w.entryCount();
    expect(() => w.r.recordCreditNoteRefund({ id: "R-1", creditNoteId: noteId, amountPaise: 40_000, refundedOn: "2025-03-12" }))
      .toThrow(NO_ACCOUNT_CUSTOMER);
    expect(w.entryCount()).toBe(before);
    expect(w.r.getCreditNoteBalance(noteId).outstandingPaise).toBe(40_000);
  });

  it("supplier refund with no account is refused and posts nothing", () => {
    const w = world();
    const returnId = w.purchaseReturn();
    const before = w.entryCount();
    expect(() => w.r.recordSupplierRefund({ purchaseReturnId: returnId, amountPaise: 20_000, refundedOn: "2025-03-12" }))
      .toThrow(NO_ACCOUNT_SUPPLIER);
    expect(w.entryCount()).toBe(before);
    expect(w.r.getPurchaseReturnBalance(returnId).outstandingPaise).toBe(20_000);
  });

  it("customer refund through SBI credits SBI by exactly the refund (Dr CUSTOMER_CREDITS / Cr SBI)", () => {
    const w = world();
    const noteId = w.note();
    const cash = w.bal("CASH");
    const entry = w.r.recordCreditNoteRefund({ id: "R-1", creditNoteId: noteId, amountPaise: 40_000, refundedOn: "2025-03-12", moneyAccount: "SBI" });
    expect(entry.lines).toEqual([
      { account: "CUSTOMER_CREDITS", debitPaise: 40_000, creditPaise: 0 },
      { account: "SBI", debitPaise: 0, creditPaise: 40_000 },
    ]);
    expect(w.bal("SBI")).toBe(-40_000);
    expect(w.bal("CASH")).toBe(cash);
  });

  it("supplier refund into SBI debits SBI by exactly the refund (Dr SBI / Cr SUPPLIER_CREDITS)", () => {
    const w = world();
    const returnId = w.purchaseReturn();
    const cash = w.bal("CASH");
    const entry = w.r.recordSupplierRefund({ purchaseReturnId: returnId, amountPaise: 20_000, refundedOn: "2025-03-12", moneyAccount: "SBI" });
    expect(entry.lines).toEqual([
      { account: "SBI", debitPaise: 20_000, creditPaise: 0 },
      { account: "SUPPLIER_CREDITS", debitPaise: 0, creditPaise: 20_000 },
    ]);
    expect(w.bal("SBI")).toBe(20_000);
    expect(w.bal("CASH")).toBe(cash);
  });

  it("the old paymentAccount choice still counts as naming the account", () => {
    const w = world();
    const noteId = w.note();
    const cash = w.bal("CASH");
    w.r.recordCreditNoteRefund({ id: "R-1", creditNoteId: noteId, amountPaise: 40_000, refundedOn: "2025-03-12", paymentAccount: "CASH" });
    expect(w.bal("CASH")).toBe(cash - 40_000);
  });
});

describe("FIX-3a (S21-3): a refund dated on or before the opening date needs the confirm", () => {
  it("customer refund: refused with no confirm and nothing posted; posts with confirmBeforeOpening", () => {
    const w = world();
    const noteId = w.note();
    w.setOpening();
    const before = w.entryCount();
    expect(() => w.r.recordCreditNoteRefund({ id: "R-1", creditNoteId: noteId, amountPaise: 40_000, refundedOn: "2025-03-12", moneyAccount: "CASH" }))
      .toThrow(/on or before your opening date \(31 March 2025\)/);
    expect(w.entryCount()).toBe(before);
    w.r.recordCreditNoteRefund({ id: "R-1", creditNoteId: noteId, amountPaise: 40_000, refundedOn: "2025-03-12", moneyAccount: "CASH", confirmBeforeOpening: true });
    expect(w.entryCount()).toBe(before + 1);
    expect(w.r.getCreditNoteBalance(noteId).outstandingPaise).toBe(0);
  });

  it("supplier refund: refused with no confirm and nothing posted; posts with confirmBeforeOpening", () => {
    const w = world();
    const returnId = w.purchaseReturn();
    w.setOpening();
    const before = w.entryCount();
    expect(() => w.r.recordSupplierRefund({ purchaseReturnId: returnId, amountPaise: 20_000, refundedOn: "2025-03-12", moneyAccount: "CASH" }))
      .toThrow(/on or before your opening date \(31 March 2025\)/);
    expect(w.entryCount()).toBe(before);
    w.r.recordSupplierRefund({ purchaseReturnId: returnId, amountPaise: 20_000, refundedOn: "2025-03-12", moneyAccount: "CASH", confirmBeforeOpening: true });
    expect(w.entryCount()).toBe(before + 1);
  });

  it("a refund dated AFTER the opening date needs no confirm", () => {
    const w = world();
    const noteId = w.note();
    w.setOpening();
    w.r.recordCreditNoteRefund({ id: "R-1", creditNoteId: noteId, amountPaise: 40_000, refundedOn: "2025-04-01", moneyAccount: "CASH" });
    expect(w.r.getCreditNoteBalance(noteId).outstandingPaise).toBe(0);
  });

  it("applying a credit note on or before the opening date needs the confirm too", () => {
    const w = world();
    const noteId = w.note();
    w.r.saveDraft({
      id: "INV-2", number: "INV-2", businessId: w.businessId, customerId: w.customerId,
      paymentAccount: "RECEIVABLES", status: "DRAFT", taxType: "NONE", taxRateBasisPoints: 0, invoiceDate: "2025-03-11",
      lines: [{ description: "Line", quantity: 1, unitPricePaise: 100_000 }],
    });
    w.r.finalizeInvoice("INV-2");
    w.setOpening();
    expect(() => w.r.applyCreditNote({ id: "AP-1", creditNoteId: noteId, invoiceId: "INV-2", amountPaise: 40_000, appliedOn: "2025-03-12" }))
      .toThrow(/on or before your opening date/);
    w.r.applyCreditNote({ id: "AP-1", creditNoteId: noteId, invoiceId: "INV-2", amountPaise: 40_000, appliedOn: "2025-03-12", confirmBeforeOpening: true });
    expect(w.r.getCreditNoteBalance(noteId).outstandingPaise).toBe(0);
  });
});

describe("FIX-3a: the refund routes", () => {
  it("POST refund without an account is a 400 carrying the plain message (both sides)", async () => {
    const w = world();
    const noteId = w.note();
    const returnId = w.purchaseReturn();
    const app = buildApi(w.r, { __unsafeDisableAuthForTests: true });
    try {
      const customer = await app.inject({ method: "POST", url: `/credit-notes/${noteId}/refunds`, payload: { amountPaise: 40_000, refundedOn: "2025-03-12" } });
      expect(customer.statusCode).toBe(400);
      expect(customer.body).toContain(NO_ACCOUNT_CUSTOMER);
      const supplier = await app.inject({ method: "POST", url: `/purchase-returns/${returnId}/refunds`, payload: { amountPaise: 20_000, refundedOn: "2025-03-12" } });
      expect(supplier.statusCode).toBe(400);
      expect(supplier.body).toContain(NO_ACCOUNT_SUPPLIER);
    } finally { await app.close(); }
  });

  it("POST refund before the opening date: 400 without the confirm, 201 with confirmBeforeOpening", async () => {
    const w = world();
    const noteId = w.note();
    w.setOpening();
    const app = buildApi(w.r, { __unsafeDisableAuthForTests: true });
    try {
      const payload = { amountPaise: 40_000, refundedOn: "2025-03-12", moneyAccount: "SBI" };
      const refused = await app.inject({ method: "POST", url: `/credit-notes/${noteId}/refunds`, payload });
      expect(refused.statusCode).toBe(400);
      expect(refused.body).toContain("opening date");
      const posted = await app.inject({ method: "POST", url: `/credit-notes/${noteId}/refunds`, payload: { ...payload, confirmBeforeOpening: true } });
      expect(posted.statusCode).toBe(201);
      expect(w.bal("SBI")).toBe(-40_000);
    } finally { await app.close(); }
  });
});
