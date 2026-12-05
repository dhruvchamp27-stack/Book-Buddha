import { describe, expect, it } from "vitest";
import { AccountingRepository } from "./repository.js";
import { todayAt } from "./test-clock.js";

/**
 * A2 slice 2, task 1: a note on a paid-at-once (CASH) document never touches Cash or Bank.
 * S25-2 (2): a note never means money moved; the refund is its own document.
 *
 * Hand figures (paise), GST left out: INV 1,000 CASH (100000), note 300 (30000).
 * Bill 2,000 CASH (200000), return 500 (50000).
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
  r.db
    .prepare("INSERT INTO chart_accounts (code, company_id, name, type, role, parent_code, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, 1, ?, ?)")
    .run("HDFC", companyId, "HDFC", "ASSET", "BANK", "2025-01-01T00:00:00.000Z", "2025-01-01T00:00:00.000Z");
  const bal = (account: string): number =>
    (r.db.prepare("SELECT COALESCE(SUM(debit_paise), 0) - COALESCE(SUM(credit_paise), 0) AS b FROM journal_lines WHERE account = ?").get(account) as { b: number }).b;
  const entryLines = (id: string) =>
    r.db.prepare("SELECT account, debit_paise AS d, credit_paise AS c FROM journal_lines WHERE journal_entry_id = ? ORDER BY account").all(id) as Array<{ account: string; d: number; c: number }>;

  const cashInvoice = (moneyAccount?: string): void => {
    r.saveDraft({
      id: "INV-1", number: "INV-1", businessId, customerId, paymentAccount: "CASH", status: "DRAFT",
      ...(moneyAccount === undefined ? {} : { moneyAccount }),
      taxType: "NONE", taxRateBasisPoints: 0, invoiceDate: D,
      lines: [{ itemId, description: "Line", quantity: 1, unitPricePaise: 100_000 }],
    });
    r.finalizeInvoice("INV-1");
  };
  const note = (): void => {
    r.saveCreditNote({
      id: "CN-1", invoiceId: "INV-1", number: "CN-1", reason: "Return", status: "DRAFT",
      lines: [{ itemId, description: "Returned", quantity: 1, unitPricePaise: 30_000 }],
    });
    r.finalizeCreditNote("CN-1");
  };
  return { r, businessId, supplierId, stockId, bal, entryLines, cashInvoice, note };
}

describe("A2 slice 2: notes on paid-at-once documents", () => {
  it("cash-sale note goes to Customer Credits", () => {
    const w = world();
    w.cashInvoice();
    expect(w.bal("CASH")).toBe(100_000);
    w.note();
    expect(w.entryLines("je-credit-note-CN-1")).toEqual([
      { account: "CUSTOMER_CREDITS", d: 0, c: 30_000 },
      { account: "SALES", d: 30_000, c: 0 },
    ]);
    expect(w.bal("CASH")).toBe(100_000);
    expect(w.r.getCreditNoteBalance("CN-1")).toMatchObject({ refundablePaise: 30_000, outstandingPaise: 30_000 });
  });

  it("then refunded: Dr Customer Credits / Cr Cash", () => {
    const w = world();
    w.cashInvoice();
    w.note();
    w.r.recordCreditNoteRefund({ id: "R1", creditNoteId: "CN-1", amountPaise: 30_000, refundedOn: D, paymentAccount: "CASH" });
    expect(w.entryLines("je-refund-R1")).toEqual([
      { account: "CASH", d: 0, c: 30_000 },
      { account: "CUSTOMER_CREDITS", d: 30_000, c: 0 },
    ]);
    expect(w.bal("CASH")).toBe(70_000);
    expect(w.bal("CUSTOMER_CREDITS")).toBe(0);
  });

  it("paid-at-once bill return goes to Supplier Credits", () => {
    const w = world();
    const bill = w.r.createPurchaseBill({
      businessId: w.businessId, supplierId: w.supplierId, number: "BILL-1", billDate: D, paymentAccount: "CASH",
      lines: [{ itemId: w.stockId, description: "Stock", quantity: 20, unitPricePaise: 10_000 }],
    });
    w.r.finalizePurchaseBill(bill.id);
    expect(w.bal("CASH")).toBe(-200_000);
    const ret = w.r.createPurchaseReturn({
      billId: bill.id, number: "PR-1", reason: "Faulty", returnDate: D,
      lines: [{ itemId: w.stockId, description: "Stock", quantity: 5, unitPricePaise: 10_000 }],
    });
    w.r.finalizePurchaseReturn(ret.id);
    const lines = w.entryLines(`je-purchase-return-${ret.id}`);
    expect(lines).toContainEqual({ account: "SUPPLIER_CREDITS", d: 50_000, c: 0 });
    expect(lines.some((l) => l.account === "CASH")).toBe(false);
    expect(w.bal("CASH")).toBe(-200_000);
    expect(w.r.getPurchaseReturnBalance(ret.id).outstandingPaise).toBe(50_000);
    w.r.recordSupplierRefund({ id: "S1", purchaseReturnId: ret.id, amountPaise: 50_000, refundedOn: D, paymentAccount: "CASH" });
    expect(w.bal("SUPPLIER_CREDITS")).toBe(0);
    expect(w.bal("CASH")).toBe(-150_000);
  });

  it("HDFC sale: the bank does not move until the refund, from the account the user picks", () => {
    const w = world();
    w.cashInvoice("HDFC");
    expect(w.bal("HDFC")).toBe(100_000);
    w.note();
    expect(w.bal("HDFC")).toBe(100_000);
    expect(w.bal("CASH")).toBe(0);
    expect(w.bal("CUSTOMER_CREDITS")).toBe(-30_000);
    w.r.recordCreditNoteRefund({ id: "R1", creditNoteId: "CN-1", amountPaise: 30_000, refundedOn: D, moneyAccount: "HDFC" });
    expect(w.bal("HDFC")).toBe(70_000);
    expect(w.bal("CASH")).toBe(0);
    expect(w.bal("CUSTOMER_CREDITS")).toBe(0);
  });

  it("cancel order: the note cannot be cancelled while its refund is live", () => {
    const w = world();
    w.cashInvoice();
    w.note();
    w.r.recordCreditNoteRefund({ id: "R1", creditNoteId: "CN-1", amountPaise: 30_000, refundedOn: D, paymentAccount: "CASH" });
    expect(() => w.r.cancelCreditNote("CN-1")).toThrow(/cancel the refund/);
    w.r.cancelCreditNoteRefund("R1");
    expect(() => w.r.cancelCreditNote("CN-1")).not.toThrow();
    expect(w.bal("CUSTOMER_CREDITS")).toBe(0);
    expect(w.bal("CASH")).toBe(100_000);
    expect(w.bal("SALES")).toBe(-100_000);
  });

  it("cash-sale invoice cancel is still refused while a note is live", () => {
    const w = world();
    w.cashInvoice();
    w.note();
    expect(() => w.r.cancelInvoice("INV-1")).toThrow(/credit note/);
  });
});
