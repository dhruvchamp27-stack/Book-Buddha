import { describe, expect, it } from "vitest";
import { AccountingRepository } from "./repository.js";
import { moveToday, todayAt } from "./test-clock.js";

/**
 * A2 slice 2, task 3: on the cash basis, a credit note on a paid-at-once (CASH) sale, or a purchase
 * return on a paid-at-once bill, counts when its credit is refunded or used - not on its own date -
 * and is taken back when that refund or use is cancelled. Figures in paise, GST left out.
 * Base: INV-1 100,000 CASH on 1 Dec 2025; note CN-1 30,000 on 10 Dec 2025.
 */

const BACKDATED = { confirmBackdatedMonth: true } as const;
const DEC = ["2025-12-01", "2025-12-31"] as const;
const JAN = ["2026-01-01", "2026-01-31"] as const;

function world() {
  const r = new AccountingRepository(":memory:", todayAt("2026-03-01"));
  const companyId = r.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = r.createBusiness({ companyId, name: "Books" });
  const customerId = r.createCustomer({ companyId, name: "Ramesh" });
  const supplierId = r.createSupplier({ companyId, name: "Paper Co" });
  const itemId = r.createItem({ companyId, name: "Novel", unit: "each", trackStock: false });
  const stockId = r.createItem({ companyId, name: "Stocked", unit: "each", trackStock: true });
  r.db
    .prepare("INSERT INTO chart_accounts (code, company_id, name, type, role, parent_code, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, 1, ?, ?)")
    .run("SBI", companyId, "SBI", "ASSET", "BANK", "2025-01-01T00:00:00.000Z", "2025-01-01T00:00:00.000Z");
  const invoice = (id: string, date: string, paymentAccount: "CASH" | "RECEIVABLES", item = itemId, quantity = 1, unitPricePaise = 100_000): void => {
    r.saveDraft({
      id, number: id, businessId, customerId, paymentAccount, status: "DRAFT",
      taxType: "NONE", taxRateBasisPoints: 0, invoiceDate: date,
      lines: [{ itemId: item, description: "Line", quantity, unitPricePaise }],
    });
    r.finalizeInvoice(id, BACKDATED);
  };
  const note = (noteDate: string, item = itemId, unitPricePaise = 30_000): void => {
    r.saveCreditNote({
      id: "CN-1", invoiceId: "INV-1", number: "CN-1", reason: "Return", noteDate, status: "DRAFT",
      lines: [{ itemId: item, description: "Returned", quantity: 1, unitPricePaise }],
    });
    r.finalizeCreditNote("CN-1", BACKDATED);
  };
  const refund = (id: string, refundedOn: string): void => {
    r.recordCreditNoteRefund({ id, creditNoteId: "CN-1", amountPaise: 30_000, refundedOn, moneyAccount: "SBI", ...BACKDATED });
  };
  const pl = (basis: "CASH" | "ACCRUAL", from: string, to: string) => r.getProfitAndLoss({ basis, fromDate: from, toDate: to, businessId });
  const acc = (basis: "CASH" | "ACCRUAL", account: string, range: readonly [string, string]): number => {
    const p = pl(basis, range[0], range[1]);
    const inc = p.income.find((row) => row.account === account);
    if (inc !== undefined) return inc.creditPaise - inc.debitPaise;
    return p.expenses.find((row) => row.account === account)?.balancePaise ?? 0;
  };
  return { r, businessId, supplierId, customerId, itemId, stockId, invoice, note, refund, pl, acc };
}

describe("A2 slice 2: cash basis, paid-at-once notes count when refunded or used", () => {
  it("same-day counter return: Dec Sales 70,000, as before", () => {
    const w = world();
    w.invoice("INV-1", "2025-12-01", "CASH");
    w.r.returnAndRefundNow({
      id: "CN-1", invoiceId: "INV-1", reason: "Return", noteDate: "2025-12-10", refundId: "R1", moneyAccount: "SBI",
      lines: [{ itemId: w.itemId, description: "Returned", quantity: 1, unitPricePaise: 30_000 }], ...BACKDATED,
    });
    expect(w.acc("CASH", "SALES", DEC)).toBe(70_000);
    expect(w.acc("ACCRUAL", "SALES", DEC)).toBe(70_000);
  });

  it("refund next month: cash Dec 100,000 and Jan -30,000; accrual Dec 70,000", () => {
    const w = world();
    w.invoice("INV-1", "2025-12-01", "CASH");
    w.note("2025-12-10");
    w.refund("R1", "2026-01-05");
    expect(w.acc("CASH", "SALES", DEC)).toBe(100_000);
    expect(w.acc("CASH", "SALES", JAN)).toBe(-30_000);
    expect(w.acc("ACCRUAL", "SALES", DEC)).toBe(70_000);
  });

  it("note not yet refunded: nothing counted on the cash basis", () => {
    const w = world();
    w.invoice("INV-1", "2025-12-01", "CASH");
    w.note("2025-12-10");
    expect(w.acc("CASH", "SALES", DEC)).toBe(100_000);
    expect(w.acc("CASH", "SALES", ["2025-12-01", "2026-02-28"])).toBe(100_000);
  });

  it("refund cancelled: Dec 70,000, Jan +30,000", () => {
    const w = world();
    w.invoice("INV-1", "2025-12-01", "CASH");
    w.note("2025-12-10");
    w.refund("R1", "2025-12-12");
    moveToday(w.r, "2026-01-05");
    w.r.cancelCreditNoteRefund("R1");
    expect(w.acc("CASH", "SALES", DEC)).toBe(70_000);
    expect(w.acc("CASH", "SALES", JAN)).toBe(30_000);
  });

  it("credit used on a credit invoice: source side counts -30,000 on 20 Dec", () => {
    const w = world();
    w.invoice("INV-1", "2025-12-01", "CASH");
    w.note("2025-12-10");
    w.invoice("INV-2", "2025-12-15", "RECEIVABLES");
    w.r.applyCreditNote({ id: "AP-1", creditNoteId: "CN-1", invoiceId: "INV-2", amountPaise: 30_000, appliedOn: "2025-12-20", ...BACKDATED });
    // INV-1 100,000 - 30,000 (use) + INV-2 30,000 (its paid part, from the use) = 100,000 in Dec.
    expect(w.acc("CASH", "SALES", ["2025-12-01", "2025-12-19"])).toBe(100_000);
    expect(w.acc("CASH", "SALES", ["2025-12-20", "2025-12-20"])).toBe(0);
    expect(w.acc("CASH", "SALES", DEC)).toBe(100_000);
  });

  it("stock item: COGS moves back on the refund date, not the note date", () => {
    const w = world();
    const bill = w.r.createPurchaseBill({
      businessId: w.businessId, supplierId: w.supplierId, number: "BILL-S", billDate: "2025-11-01", paymentAccount: "CASH",
      lines: [{ itemId: w.stockId, description: "Stock", quantity: 5, unitPricePaise: 10_000 }],
    });
    w.r.finalizePurchaseBill(bill.id, BACKDATED);
    w.invoice("INV-1", "2025-12-01", "CASH", w.stockId, 2, 100_000);
    w.note("2025-12-10", w.stockId, 100_000);
    w.r.recordCreditNoteRefund({ id: "R1", creditNoteId: "CN-1", amountPaise: 100_000, refundedOn: "2026-01-05", moneyAccount: "SBI", ...BACKDATED });
    expect(w.acc("CASH", "COGS", DEC)).toBe(20_000);
    expect(w.acc("CASH", "COGS", JAN)).toBe(-10_000);
    expect(w.acc("ACCRUAL", "COGS", DEC)).toBe(10_000);
    expect(w.acc("CASH", "SALES", DEC)).toBe(200_000);
    expect(w.acc("CASH", "SALES", JAN)).toBe(-100_000);
  });

  it("paid-at-once bill return refunded next month: expense taken back in the refund month", () => {
    const w = world();
    const bill = w.r.createPurchaseBill({
      businessId: w.businessId, supplierId: w.supplierId, number: "BILL-1", billDate: "2025-12-01", paymentAccount: "CASH",
      lines: [{ itemId: w.itemId, description: "Line", quantity: 20, unitPricePaise: 10_000 }],
    });
    w.r.finalizePurchaseBill(bill.id, BACKDATED);
    const ret = w.r.createPurchaseReturn({
      billId: bill.id, number: "PR-1", reason: "Faulty", returnDate: "2025-12-10",
      lines: [{ itemId: w.itemId, description: "Novel", quantity: 5, unitPricePaise: 10_000 }],
    });
    w.r.finalizePurchaseReturn(ret.id, BACKDATED);
    expect(w.acc("CASH", "EXPENSE", DEC)).toBe(200_000);
    w.r.recordSupplierRefund({ id: "S1", purchaseReturnId: ret.id, amountPaise: 50_000, refundedOn: "2026-01-05", moneyAccount: "SBI", ...BACKDATED });
    expect(w.acc("CASH", "EXPENSE", DEC)).toBe(200_000);
    expect(w.acc("CASH", "EXPENSE", JAN)).toBe(-50_000);
    expect(w.acc("ACCRUAL", "EXPENSE", DEC)).toBe(150_000);
  });
});

const FEB = ["2026-02-01", "2026-02-28"] as const;

describe("A2 slice 2: cash basis, cancels on paid-at-once notes and returns", () => {
  it("cancelled note never refunded: cash Dec 100,000 and Jan 0; accrual Dec 70,000 and Jan +30,000", () => {
    const w = world();
    w.invoice("INV-1", "2025-12-01", "CASH");
    w.note("2025-12-10");
    moveToday(w.r, "2026-01-05");
    w.r.cancelCreditNote("CN-1");
    expect(w.acc("CASH", "SALES", DEC)).toBe(100_000);
    expect(w.acc("CASH", "SALES", JAN)).toBe(0);
    expect(w.acc("ACCRUAL", "SALES", DEC)).toBe(70_000);
    expect(w.acc("ACCRUAL", "SALES", JAN)).toBe(30_000);
  });

  it("refund and note both cancelled later: cash Dec 100,000, Jan -30,000, Feb +30,000", () => {
    const w = world();
    w.invoice("INV-1", "2025-12-01", "CASH");
    w.note("2025-12-10");
    w.refund("R1", "2026-01-05");
    moveToday(w.r, "2026-02-10");
    w.r.cancelCreditNoteRefund("R1");
    w.r.cancelCreditNote("CN-1");
    expect(w.acc("CASH", "SALES", DEC)).toBe(100_000);
    expect(w.acc("CASH", "SALES", JAN)).toBe(-30_000);
    expect(w.acc("CASH", "SALES", FEB)).toBe(30_000);
  });

  const cashBillReturn = (w: ReturnType<typeof world>) => {
    const bill = w.r.createPurchaseBill({
      businessId: w.businessId, supplierId: w.supplierId, number: "BILL-1", billDate: "2025-12-01", paymentAccount: "CASH",
      lines: [{ itemId: w.itemId, description: "Line", quantity: 20, unitPricePaise: 10_000 }],
    });
    w.r.finalizePurchaseBill(bill.id, BACKDATED);
    const ret = w.r.createPurchaseReturn({
      billId: bill.id, number: "PR-1", reason: "Faulty", returnDate: "2025-12-10",
      lines: [{ itemId: w.itemId, description: "Novel", quantity: 5, unitPricePaise: 10_000 }],
    });
    w.r.finalizePurchaseReturn(ret.id, BACKDATED);
    return ret.id;
  };

  it("bill return cancelled, never refunded: expense Dec 200,000 and Jan 0", () => {
    const w = world();
    const retId = cashBillReturn(w);
    moveToday(w.r, "2026-01-05");
    w.r.cancelPurchaseReturn(retId);
    expect(w.acc("CASH", "EXPENSE", DEC)).toBe(200_000);
    expect(w.acc("CASH", "EXPENSE", JAN)).toBe(0);
  });

  it("bill return refund and return both cancelled later: expense Dec 200,000, Jan -50,000, Feb +50,000", () => {
    const w = world();
    const retId = cashBillReturn(w);
    w.r.recordSupplierRefund({ id: "S1", purchaseReturnId: retId, amountPaise: 50_000, refundedOn: "2026-01-05", moneyAccount: "SBI", ...BACKDATED });
    moveToday(w.r, "2026-02-10");
    w.r.cancelSupplierRefund("S1");
    w.r.cancelPurchaseReturn(retId);
    expect(w.acc("CASH", "EXPENSE", DEC)).toBe(200_000);
    expect(w.acc("CASH", "EXPENSE", JAN)).toBe(-50_000);
    expect(w.acc("CASH", "EXPENSE", FEB)).toBe(50_000);
  });
});
