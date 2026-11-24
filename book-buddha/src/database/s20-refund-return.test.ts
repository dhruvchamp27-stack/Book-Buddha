import { describe, expect, it } from "vitest";
import type { Invoice } from "../accounting/types.js";
import { AccountingRepository } from "./repository.js";
import { todayAt } from "./test-clock.js";

/**
 * S20-1 (owner ruling) hand figures. Money is whole PAISE; the rupee figure sits beside it.
 *
 * ITEM 5 - REPLACED by S21-2 (FIX-3a): the app no longer suggests a refund account. A refund with no
 * account named is refused; the named account is the one used, whatever the document was paid through.
 *
 * ITEM 7 - purchase return reverses its share of the bill discount. The bill discount is spread
 * over the stock lines pro rata (S17-7), so each unit carries its share; a return takes units back
 * at that discounted cost, which reverses exactly the returned items' share, and returns that add
 * up to the whole bill leave payables and stock at exactly 0.
 */

const NOW = "2026-01-01T00:00:00.000Z";

interface World {
  r: AccountingRepository; businessId: string; customerId: string; supplierId: string;
  itemA: string; itemB: string;
}

function world(): World {
  const r = new AccountingRepository(":memory:", todayAt("2026-01-01"));
  const companyId = r.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = r.createBusiness({ companyId, name: "Books" });
  const customerId = r.createCustomer({ companyId, name: "Asha" });
  const supplierId = r.createSupplier({ companyId, name: "Paper Co" });
  const itemA = r.createItem({ companyId, name: "Novel", unit: "each", trackStock: true });
  const itemB = r.createItem({ companyId, name: "Atlas", unit: "each", trackStock: true });
  r.db
    .prepare("INSERT INTO chart_accounts (code, company_id, name, type, role, parent_code, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, 1, ?, ?)")
    .run("BANKX", companyId, "Bank X", "ASSET", "BANK", NOW, NOW);
  return { r, businessId, customerId, supplierId, itemA, itemB };
}

function bal(r: AccountingRepository, account: string): number {
  return (r.db.prepare("SELECT COALESCE(SUM(debit_paise), 0) - COALESCE(SUM(credit_paise), 0) AS b FROM journal_lines WHERE account = ?").get(account) as { b: number }).b;
}
function ledgerBalances(r: AccountingRepository): boolean {
  const row = r.db.prepare("SELECT COALESCE(SUM(debit_paise), 0) AS dr, COALESCE(SUM(credit_paise), 0) AS cr FROM journal_lines").get() as { dr: number; cr: number };
  return row.dr === row.cr;
}
function stockValue(w: World, itemId: string): { quantity: number; value: number } {
  const v = w.r.getInventoryValuation().find((row) => row.itemId === itemId);
  return { quantity: v?.quantity ?? 0, value: v?.valuePaise ?? 0 };
}

function creditInvoice(w: World, id: string, totalPaise: number): void {
  const inv: Invoice = {
    id, number: `INV-${id}`, businessId: w.businessId, customerId: w.customerId, invoiceDate: "2026-01-01",
    taxType: "NONE", taxRateBasisPoints: 0, paymentAccount: "RECEIVABLES", status: "DRAFT",
    lines: [{ description: "Books", quantity: 1, unitPricePaise: totalPaise }],
  };
  w.r.saveDraft(inv);
  w.r.finalizeInvoice(id);
}
function creditNote(w: World, id: string, invoiceId: string, paise: number): void {
  w.r.saveCreditNote({ id, invoiceId, number: `CN-${id}`, reason: "Return", status: "DRAFT", lines: [{ description: "Back", quantity: 1, unitPricePaise: paise }] });
  w.r.finalizeCreditNote(id);
}

describe("S21-2 (replaces S20-1 (5)): no suggested refund account - the user picks", () => {
  it("customer refund with no account is refused and posts nothing; a named account is the one used", () => {
    // Invoice i1 Rs 10,000 paid in full into BANKX. Credit note Rs 5,000. A Rs 1,000 refund with no
    // account is refused (no default to BANKX any more). Named CASH: Rs 1,000 out of CASH only.
    const w = world();
    try {
      creditInvoice(w, "i1", 1_000_000);
      w.r.recordPayment("i1", 1_000_000, "2026-01-01", { moneyAccount: "BANKX" });
      creditNote(w, "cn1", "i1", 500_000);
      expect(() => w.r.recordCreditNoteRefund({ id: "rf0", creditNoteId: "cn1", amountPaise: 100_000, refundedOn: "2026-01-02" }))
        .toThrow("Pick the account the refund was paid from.");
      expect(bal(w.r, "BANKX")).toBe(1_000_000);
      expect(bal(w.r, "CASH")).toBe(0);
      w.r.recordCreditNoteRefund({ id: "rf2", creditNoteId: "cn1", amountPaise: 100_000, refundedOn: "2026-01-02", moneyAccount: "CASH" });
      expect(bal(w.r, "CASH")).toBe(-100_000);
      expect(bal(w.r, "BANKX")).toBe(1_000_000);
      w.r.recordCreditNoteRefund({ id: "rf3", creditNoteId: "cn1", amountPaise: 100_000, refundedOn: "2026-01-02", moneyAccount: "BANKX" });
      expect(bal(w.r, "BANKX")).toBe(900_000);
      expect(ledgerBalances(w.r)).toBe(true);
    } finally { w.r.close(); }
  });

  it("payments through several accounts: still no default; the named account wins", () => {
    const w = world();
    try {
      creditInvoice(w, "i1", 1_000_000);
      w.r.recordPayment("i1", 600_000, "2026-01-01");
      w.r.recordPayment("i1", 400_000, "2026-01-01", { moneyAccount: "BANKX" });
      creditNote(w, "cn1", "i1", 500_000);
      expect(() => w.r.recordCreditNoteRefund({ id: "rf1", creditNoteId: "cn1", amountPaise: 100_000, refundedOn: "2026-01-02" }))
        .toThrow("Pick the account the refund was paid from.");
      w.r.recordCreditNoteRefund({ id: "rf2", creditNoteId: "cn1", amountPaise: 100_000, refundedOn: "2026-01-02", moneyAccount: "BANKX" });
      expect(bal(w.r, "BANKX")).toBe(300_000);
      expect(bal(w.r, "CASH")).toBe(600_000);
    } finally { w.r.close(); }
  });

  it("supplier refund with no account is refused; a named account is the one it comes back into", () => {
    // Bill B1 Rs 1,000 on credit, paid from BANKX. Return 2 of 10 = Rs 200. No default to BANKX.
    const w = world();
    try {
      const b1 = w.r.createPurchaseBill({ businessId: w.businessId, supplierId: w.supplierId, number: "B1", billDate: "2026-01-02", paymentAccount: "PAYABLES", lines: [{ itemId: w.itemA, description: "Novel", quantity: 10, unitPricePaise: 10_000 }] });
      w.r.finalizePurchaseBill(b1.id);
      w.r.recordSupplierPayment({ billId: b1.id, amountPaise: 100_000, paidOn: "2026-01-03", moneyAccount: "BANKX" });
      const ret = w.r.createPurchaseReturn({ billId: b1.id, number: "PR-1", reason: "x", returnDate: "2026-01-05", lines: [{ itemId: w.itemA, description: "Novel", quantity: 2, unitPricePaise: 10_000 }] });
      w.r.finalizePurchaseReturn(ret.id);
      const bank = bal(w.r, "BANKX");
      const cash = bal(w.r, "CASH");
      expect(() => w.r.recordSupplierRefund({ purchaseReturnId: ret.id, amountPaise: 20_000, refundedOn: "2026-01-06" }))
        .toThrow("Pick the account the refund was received into.");
      expect(bal(w.r, "BANKX")).toBe(bank);
      w.r.recordSupplierRefund({ purchaseReturnId: ret.id, amountPaise: 20_000, refundedOn: "2026-01-06", moneyAccount: "BANKX" });
      expect(bal(w.r, "BANKX")).toBe(bank + 20_000);
      expect(bal(w.r, "CASH")).toBe(cash);
    } finally { w.r.close(); }
  });
});

describe("S20-1 (7): a purchase return reverses its share of the bill discount", () => {
  function twoLineBill(w: World, number = "B1") {
    // Line 1: 10 Novels @ Rs 100 = Rs 1,000. Line 2: 5 Atlases @ Rs 100 = Rs 500. Discount Rs 150.
    // Shares (pro rata to value): 1,000/1,500 x 150 = Rs 100; 500/1,500 x 150 = Rs 50.
    // Lots: Novels 10 @ Rs 90 (Rs 900), Atlases 5 @ Rs 90 (Rs 450). Payables owed Rs 1,350.
    const bill = w.r.createPurchaseBill({
      businessId: w.businessId, supplierId: w.supplierId, number, billDate: "2026-01-02", paymentAccount: "PAYABLES", discountPaise: 15_000,
      lines: [
        { itemId: w.itemA, description: "Novel", quantity: 10, unitPricePaise: 10_000 },
        { itemId: w.itemB, description: "Atlas", quantity: 5, unitPricePaise: 10_000 },
      ],
    });
    w.r.finalizePurchaseBill(bill.id);
    return bill;
  }
  function ret(w: World, billId: string, n: string, lines: Array<[string, number]>) {
    const rec = w.r.createPurchaseReturn({
      billId, number: n, reason: "x", returnDate: "2026-01-05",
      lines: lines.map(([itemId, quantity]) => ({ itemId, description: "x", quantity, unitPricePaise: 10_000 })),
    });
    return w.r.finalizePurchaseReturn(rec.id);
  }

  it("half of line 1 reverses Rs 50 of its Rs 100 share; the rest leaves supplier balance and stock at exactly 0", () => {
    const w = world();
    try {
      const bill = twoLineBill(w);
      expect(bal(w.r, "PAYABLES")).toBe(-135_000);
      // Return 5 Novels: gross Rs 500, less its Rs 50 share = Rs 450 off payables and stock.
      const e1 = ret(w, bill.id, "PR-1", [[w.itemA, 5]]);
      expect(e1.lines.find((l) => l.account === "INVENTORY")?.creditPaise).toBe(45_000);
      expect(bal(w.r, "PAYABLES")).toBe(-(135_000 - 45_000));
      expect(stockValue(w, w.itemA)).toEqual({ quantity: 5, value: 45_000 });
      // Return the other 5 Novels and all 5 Atlases: Rs 450 + Rs 450.
      ret(w, bill.id, "PR-2", [[w.itemA, 5], [w.itemB, 5]]);
      expect(bal(w.r, "PAYABLES")).toBe(0);
      expect(bal(w.r, "SUPPLIER_CREDITS")).toBe(0);
      expect(bal(w.r, "INVENTORY")).toBe(0);
      expect(bal(w.r, "PURCHASE_DISCOUNT")).toBe(0);
      expect(stockValue(w, w.itemA)).toEqual({ quantity: 0, value: 0 });
      expect(stockValue(w, w.itemB)).toEqual({ quantity: 0, value: 0 });
      expect(ledgerBalances(w.r)).toBe(true);
    } finally { w.r.close(); }
  });

  it("awkward paise: 7 x Rs 100 less Rs 150, returned 3 + 3 + 1, comes back to exactly 0", () => {
    // Lots 6 @ 78.57 + 1 @ 78.58 = Rs 550.00. First 3 = 23,571; next 3 = 23,571; last 1 = 7,858.
    // 23571 + 23571 + 7858 = 55000.
    const w = world();
    try {
      const bill = w.r.createPurchaseBill({ businessId: w.businessId, supplierId: w.supplierId, number: "B2", billDate: "2026-01-02", paymentAccount: "PAYABLES", discountPaise: 15_000, lines: [{ itemId: w.itemA, description: "Novel", quantity: 7, unitPricePaise: 10_000 }] });
      w.r.finalizePurchaseBill(bill.id);
      ret(w, bill.id, "PR-1", [[w.itemA, 3]]);
      expect(bal(w.r, "PAYABLES")).toBe(-(55_000 - 23_571));
      ret(w, bill.id, "PR-2", [[w.itemA, 3]]);
      ret(w, bill.id, "PR-3", [[w.itemA, 1]]);
      expect(bal(w.r, "PAYABLES")).toBe(0);
      expect(bal(w.r, "INVENTORY")).toBe(0);
      expect(stockValue(w, w.itemA)).toEqual({ quantity: 0, value: 0 });
      expect(ledgerBalances(w.r)).toBe(true);
    } finally { w.r.close(); }
  });

  it("with 5% GST the whole bill comes back to exactly 0 in two returns", () => {
    // Taxable Rs 1,350, GST 5% = Rs 67.50, payables Rs 1,417.50.
    const w = world();
    try {
      const bill = w.r.createPurchaseBill({
        businessId: w.businessId, supplierId: w.supplierId, number: "B3", billDate: "2026-01-02", paymentAccount: "PAYABLES", discountPaise: 15_000,
        taxType: "CGST_SGST", taxRateBasisPoints: 500,
        lines: [
          { itemId: w.itemA, description: "Novel", quantity: 10, unitPricePaise: 10_000 },
          { itemId: w.itemB, description: "Atlas", quantity: 5, unitPricePaise: 10_000 },
        ],
      });
      w.r.finalizePurchaseBill(bill.id);
      expect(bal(w.r, "PAYABLES")).toBe(-141_750);
      ret(w, bill.id, "PR-1", [[w.itemA, 5]]);
      ret(w, bill.id, "PR-2", [[w.itemA, 5], [w.itemB, 5]]);
      expect(bal(w.r, "PAYABLES")).toBe(0);
      expect(bal(w.r, "INVENTORY")).toBe(0);
      expect(bal(w.r, "INPUT_CGST") + bal(w.r, "INPUT_SGST")).toBe(0);
      expect(ledgerBalances(w.r)).toBe(true);
    } finally { w.r.close(); }
  });
});
