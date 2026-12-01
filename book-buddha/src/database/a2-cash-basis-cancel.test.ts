import { describe, expect, it } from "vitest";
import { AccountingRepository } from "./repository.js";
import { moveToday, todayAt } from "./test-clock.js";

/**
 * A2 slice 1, task 5: the cash-basis P&L keeps a cancelled refund (or an undone credit use) at its
 * own date and takes it back on the cancel date, so a month already reported never moves.
 * Figures in paise. Base (Ramesh): INV-001 100,000 paid 100,000 on 5 Dec; CN-001 30,000 on 10 Dec.
 */

const BACKDATED = { confirmBackdatedMonth: true } as const;

function world() {
  const r = new AccountingRepository(":memory:", todayAt("2026-03-01"));
  const companyId = r.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = r.createBusiness({ companyId, name: "Books" });
  const customerId = r.createCustomer({ companyId, name: "Ramesh" });
  const supplierId = r.createSupplier({ companyId, name: "Paper Co" });
  const itemId = r.createItem({ companyId, name: "Novel", unit: "each", trackStock: false });
  r.db
    .prepare("INSERT INTO chart_accounts (code, company_id, name, type, role, parent_code, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, 1, ?, ?)")
    .run("SBI", companyId, "SBI", "ASSET", "BANK", "2025-01-01T00:00:00.000Z", "2025-01-01T00:00:00.000Z");
  const invoice = (id: string, date: string): void => {
    r.saveDraft({
      id, number: id, businessId, customerId, paymentAccount: "RECEIVABLES", status: "DRAFT",
      taxType: "NONE", taxRateBasisPoints: 0, invoiceDate: date,
      lines: [{ itemId, description: "Line", quantity: 1, unitPricePaise: 100_000 }],
    });
    r.finalizeInvoice(id, BACKDATED);
  };
  /** INV-001 100,000 paid in full 5 Dec; CN-001 30,000 on 10 Dec. */
  const base = (): void => {
    invoice("INV-001", "2025-12-01");
    r.recordPayment("INV-001", 100_000, "2025-12-05", {}, BACKDATED);
    r.saveCreditNote({
      id: "CN-001", invoiceId: "INV-001", number: "CN-001", reason: "Return", noteDate: "2025-12-10", status: "DRAFT",
      lines: [{ itemId, description: "Returned", quantity: 1, unitPricePaise: 30_000 }],
    });
    r.finalizeCreditNote("CN-001", BACKDATED);
  };
  const refund = (id: string, amountPaise: number, refundedOn: string): void => {
    r.recordCreditNoteRefund({ id, creditNoteId: "CN-001", amountPaise, refundedOn, moneyAccount: "SBI", ...BACKDATED });
  };
  const pl = (fromDate: string, toDate: string) => r.getProfitAndLoss({ basis: "CASH", fromDate, toDate, businessId });
  const sales = (fromDate: string, toDate: string): number =>
    (([row]) => (row === undefined ? 0 : row.creditPaise - row.debitPaise))(pl(fromDate, toDate).income.filter((r2) => r2.account === "SALES"));
  return { r, businessId, supplierId, itemId, invoice, base, refund, pl, sales };
}

describe("A2: cash basis, cancelled refund and undone use", () => {
  it("cancelled refund: its month stands, the cancel month takes it back", () => {
    // Dec: 100,000 sold and collected, less the 30,000 refunded on 12 Dec = 70,000.
    // The cancel on 5 Jan gives the 30,000 back: Jan Sales +30,000. Dec never moves.
    const w = world();
    w.base();
    w.refund("R1", 30_000, "2025-12-12");
    expect(w.sales("2025-12-01", "2025-12-31")).toBe(70_000);
    moveToday(w.r, "2026-01-05");
    w.r.cancelCreditNoteRefund("R1");
    expect(w.sales("2025-12-01", "2025-12-31")).toBe(70_000);
    expect(w.sales("2026-01-01", "2026-01-31")).toBe(30_000);
    expect(w.pl("2026-01-01", "2026-01-31").totalIncomePaise).toBe(30_000);
  });

  it("same-day refund and cancel", () => {
    // Refund and cancel both on 12 Dec net to nothing: Dec Sales stays 100,000, no ROUNDING line.
    const w = world();
    w.base();
    moveToday(w.r, "2025-12-12");
    w.refund("R1", 30_000, "2025-12-12");
    w.r.cancelCreditNoteRefund("R1");
    expect(w.sales("2025-12-01", "2025-12-31")).toBe(100_000);
    expect(w.pl("2025-12-01", "2025-12-31").income.some((row) => row.account === "ROUNDING")).toBe(false);
  });

  it("re-refund after a partial cancel", () => {
    // Refunds 10,000 and 20,000 in Dec: Dec Sales 70,000. Cancel the 10,000 on 5 Jan: Jan +10,000.
    // Refund 10,000 again on 5 Feb: Feb -10,000. Dec to Feb together = 70,000.
    const w = world();
    w.base();
    w.refund("R1", 10_000, "2025-12-12");
    w.refund("R2", 20_000, "2025-12-13");
    moveToday(w.r, "2026-01-05");
    w.r.cancelCreditNoteRefund("R1");
    moveToday(w.r, "2026-02-05");
    w.refund("R3", 10_000, "2026-02-05");
    expect(w.sales("2025-12-01", "2025-12-31")).toBe(70_000);
    expect(w.sales("2026-01-01", "2026-01-31")).toBe(10_000);
    expect(w.sales("2026-02-01", "2026-02-28")).toBe(-10_000);
    expect(w.sales("2025-12-01", "2026-02-28")).toBe(70_000);
  });

  it("undone use", () => {
    // INV-002 100,000 on 15 Dec. CN-001 30,000 applied to it on 20 Dec, undone 5 Jan, INV-002 paid 10 Feb.
    // Dec: INV-001 100,000 + 30,000 on INV-002 from the use - 30,000 CN discharged = 100,000.
    // Jan: undo takes back +30,000 on the CN and -30,000 on INV-002 = 0. Feb: INV-002 paid = +100,000.
    const w = world();
    w.base();
    w.invoice("INV-002", "2025-12-15");
    w.r.applyCreditNote({ id: "AP-1", creditNoteId: "CN-001", invoiceId: "INV-002", amountPaise: 30_000, appliedOn: "2025-12-20", ...BACKDATED });
    moveToday(w.r, "2026-01-05");
    w.r.unapplyCreditNote({ id: "AP-1", reversedOn: "2026-01-05" });
    w.r.recordPayment("INV-002", 100_000, "2026-02-10", {}, BACKDATED);
    expect(w.sales("2025-12-01", "2025-12-31")).toBe(100_000);
    expect(w.sales("2026-01-01", "2026-01-31")).toBe(0);
    expect(w.sales("2026-02-01", "2026-02-28")).toBe(100_000);
    expect(w.sales("2025-12-01", "2026-02-28")).toBe(200_000);
  });

  it("supplier refund cancel", () => {
    // Bill 200,000 paid 2 Dec; return 50,000 refunded 12 Dec: Dec expense 200,000 - 50,000 = 150,000.
    // Cancel on 5 Jan: Jan expense +50,000. Dec never moves.
    const w = world();
    const bill = w.r.createPurchaseBill({
      businessId: w.businessId, supplierId: w.supplierId, number: "BILL-1", billDate: "2025-12-01", paymentAccount: "PAYABLES",
      lines: [{ itemId: w.itemId, description: "Line", quantity: 20, unitPricePaise: 10_000 }],
    });
    w.r.finalizePurchaseBill(bill.id, BACKDATED);
    w.r.recordSupplierPayment({ billId: bill.id, amountPaise: 200_000, paidOn: "2025-12-02", ...BACKDATED });
    const ret = w.r.createPurchaseReturn({
      billId: bill.id, number: "PR-1", reason: "Faulty", returnDate: "2025-12-10",
      lines: [{ itemId: w.itemId, description: "Novel", quantity: 5, unitPricePaise: 10_000 }],
    });
    w.r.finalizePurchaseReturn(ret.id, BACKDATED);
    w.r.recordSupplierRefund({ id: "S1", purchaseReturnId: ret.id, amountPaise: 50_000, refundedOn: "2025-12-12", moneyAccount: "SBI", ...BACKDATED });
    const expense = (from: string, to: string): number =>
      w.pl(from, to).expenses.find((row) => row.account === "EXPENSE")?.balancePaise ?? 0;
    expect(expense("2025-12-01", "2025-12-31")).toBe(150_000);
    moveToday(w.r, "2026-01-05");
    w.r.cancelSupplierRefund("S1");
    expect(expense("2025-12-01", "2025-12-31")).toBe(150_000);
    expect(expense("2026-01-01", "2026-01-31")).toBe(50_000);
  });
});
