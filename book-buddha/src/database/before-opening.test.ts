import { describe, expect, it } from "vitest";
import { buildApi } from "../api/server.js";
import { buildExport } from "../import-export/exports.js";
import { DOCUMENT_IMPORT_KINDS } from "../import-export/import-documents.js";
import type { ImportContext, MappedRow } from "../import-export/import-engine.js";
import { AccountingRepository } from "./repository.js";
import { moveToday, todayAt } from "./test-clock.js";

/**
 * S21-3 (owner ruling, QuickBooks-style posting): EVERY document and payment POSTS, whatever its date.
 * Nothing is "kept as history" any more. A document dated on or before the business's opening date is
 * counted twice beside the opening balances, so the door asks for `confirmBeforeOpening` first; with it,
 * the item posts like any other and goes through the financial-year lock and the back-dated-month
 * confirm. The user moves the opening date back and re-enters the opening balances by hand; the app
 * never adjusts an opening balance itself. This file was the F "history" suite; it is rewritten.
 * Also here: S21-2 (ONE opening date per business) and S21-4(1) (imports never confirm).
 *
 * Figures are PAISE in code, the rupee figure in a comment.
 */

const OPENING = "2025-03-31";
const CONFIRM = { confirmBeforeOpening: true } as const;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const readable = (iso: string): string => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const NEEDS_CONFIRM = (date: string): string =>
  `This is dated ${readable(date)}, on or before your opening date (${readable(OPENING)}). Your opening balances already include everything up to that date, so posting this will count it twice — unless you move your opening date back and re-enter your opening balances. Confirm to post it anyway.`;

function world() {
  const repository = new AccountingRepository(":memory:", todayAt("2025-03-01"));
  const companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = repository.createBusiness({ companyId, name: "Books" });
  const customerId = repository.createCustomer({ companyId, name: "Host School" });
  const supplierId = repository.createSupplier({ companyId, name: "Paper Co" });
  const novel = repository.createItem({ companyId, name: "Novel", unit: "each", trackStock: false });
  const atlas = repository.createItem({ companyId, name: "Atlas", unit: "each", trackStock: true });
  let counter = 0;
  const draftInvoice = (paise: number, date: string, itemId = novel, quantity = 1): string => {
    const id = `INV-${++counter}`;
    repository.saveDraft({
      id, number: id, businessId, customerId, paymentAccount: "RECEIVABLES", status: "DRAFT",
      taxType: "NONE", taxRateBasisPoints: 0, invoiceDate: date,
      lines: [{ itemId, description: "Line", quantity, unitPricePaise: paise }],
    });
    return id;
  };
  const draftBill = (paise: number, date: string, itemId = novel, quantity = 1): string => {
    const bill = repository.createPurchaseBill({
      businessId, supplierId, number: `BILL-${++counter}`, billDate: date, paymentAccount: "PAYABLES",
      lines: [{ itemId, description: "Line", quantity, unitPricePaise: paise }],
    });
    return bill.id;
  };
  const openCustomer = (paise: number): void => {
    repository.saveOpeningCustomerBalance({ id: "OCB-1", businessId, customerId, asAt: OPENING, amountPaise: paise, incomePaise: 0, confirmOpeningOverlap: true });
  };
  const openSupplier = (paise: number): void => {
    repository.saveOpeningSupplierBalance({ id: "OSB-1", businessId, supplierId, asAt: OPENING, amountPaise: paise, confirmOpeningOverlap: true });
  };
  const trial = (account: string): number => {
    const found = repository.getTrialBalance({ businessId }).find((r) => r.account === account);
    return found === undefined ? 0 : found.debitPaise - found.creditPaise;
  };
  const entriesFor = (sourceId: string): number =>
    (repository.db.prepare("SELECT COUNT(*) AS n FROM journal_entries WHERE source_id = ? OR id LIKE ?").get(sourceId, `%${sourceId}%`) as { n: number }).n;
  const entryCount = (): number =>
    (repository.db.prepare("SELECT COUNT(*) AS n FROM journal_entries").get() as { n: number }).n;
  const stockMovements = (): number =>
    (repository.db.prepare("SELECT COUNT(*) AS n FROM stock_movements").get() as { n: number }).n;
  return {
    repository, companyId, businessId, customerId, supplierId, novel, atlas,
    draftInvoice, draftBill, openCustomer, openSupplier, trial, entriesFor, entryCount, stockMovements,
  };
}

describe("S21-2: ONE opening date per business", () => {
  it("is the one as-at of the live opening sets; none means no rule", () => {
    const w = world();
    expect(w.repository.openingDateOf(w.businessId)).toBeUndefined();
    expect(w.repository.isBeforeOpening(w.businessId, "1999-01-01")).toBe(false);
    w.openCustomer(100_000);
    expect(w.repository.openingDateOf(w.businessId)).toBe(OPENING);
    expect(w.repository.isBeforeOpening(w.businessId, OPENING)).toBe(true);
    expect(w.repository.isBeforeOpening(w.businessId, "2025-04-01")).toBe(false);
  });

  it("a set on a different date is refused (customer, supplier and general); the same date is fine", () => {
    const w = world();
    w.openCustomer(100_000);
    const message = `Your opening date is ${readable(OPENING)}; every opening balance uses that date. To move it, reverse your opening balances and enter them again on the new date.`;
    expect(() => w.repository.saveOpeningSupplierBalance({ id: "OSB-9", businessId: w.businessId, supplierId: w.supplierId, asAt: "2025-06-30", amountPaise: 1 })).toThrow(message);
    expect(() => w.repository.saveOpeningBalances({
      id: "OB-9", businessId: w.businessId, asAt: "2025-04-30",
      lines: [{ account: "CASH", debitPaise: 100, creditPaise: 0 }, { account: "CAPITAL", debitPaise: 0, creditPaise: 100 }],
    })).toThrow(message);
    expect(() => w.repository.saveOpeningCustomerBalance({ id: "OCB-9", businessId: w.businessId, customerId: w.customerId, asAt: "2025-02-28", amountPaise: 1, incomePaise: 0 })).toThrow(message);
    w.openSupplier(1_000); // same date: allowed
    expect(w.repository.openingDateOf(w.businessId)).toBe(OPENING);
  });

  it("after every live set is reversed, a new date can be fixed", () => {
    const w = world();
    w.openCustomer(100_000);
    w.repository.reverseOpeningCustomerBalance({ id: "OCB-1", reversedOn: OPENING });
    expect(w.repository.openingDateOf(w.businessId)).toBeUndefined();
    w.repository.saveOpeningSupplierBalance({ id: "OSB-2", businessId: w.businessId, supplierId: w.supplierId, asAt: "2025-03-15", amountPaise: 5 });
    expect(w.repository.openingDateOf(w.businessId)).toBe("2025-03-15");
  });

  it("an invoice posted before any opening stays as posted when one is set later", () => {
    const w = world();
    const id = w.draftInvoice(50_000, "2025-03-01");
    w.repository.finalizeInvoice(id);
    w.openCustomer(100_000);
    expect(w.repository.getInvoice(id).beforeOpening).toBe(false);
    expect(w.entriesFor(`je-${id}`)).toBeGreaterThan(0);
  });
});

describe("S21-3: the hand figure - Rs 10,000 opening balance and a Rs 10,000 invoice dated before it", () => {
  it("is refused without the confirm; with it, it POSTS and the figure is counted twice (the user's call)", () => {
    const w = world();
    w.openCustomer(1_000_000); // Rs 10,000.00
    const id = w.draftInvoice(1_000_000, "2025-03-15");
    const before = w.entryCount();
    expect(() => w.repository.finalizeInvoice(id)).toThrow(NEEDS_CONFIRM("2025-03-15"));
    expect(w.repository.getInvoice(id).status).toBe("DRAFT");
    expect(w.entryCount()).toBe(before);

    const entry = w.repository.finalizeInvoice(id, CONFIRM);
    expect(entry.lines.length).toBeGreaterThan(0); // a real entry
    expect(w.entryCount()).toBeGreaterThan(before);
    expect(w.repository.getInvoice(id)).toMatchObject({ status: "FINALIZED", beforeOpening: false });
    expect(w.trial("RECEIVABLES")).toBe(2_000_000); // opening 10,000 + the invoice 10,000: the double count the warning is about
    expect(w.repository.getProfitAndLoss({ businessId: w.businessId }).totalIncomePaise).toBe(1_000_000);
    expect(w.repository.getSalesByItem({ businessId: w.businessId })).not.toEqual([]);
  });

  it("over HTTP: 400 with the exact message until confirmBeforeOpening is sent; then it posts", async () => {
    const w = world();
    const app = buildApi(w.repository, { __unsafeDisableAuthForTests: true });
    try {
      w.openCustomer(1_000_000);
      const id = w.draftInvoice(1_000_000, "2025-03-15");
      const refused = await app.inject({ method: "POST", url: `/invoices/${id}/finalize` });
      expect(refused.statusCode).toBe(400);
      expect(refused.json()).toMatchObject({ error: NEEDS_CONFIRM("2025-03-15"), code: "CONFIRMATION_REQUIRED" });
      expect(w.repository.getInvoice(id).status).toBe("DRAFT");

      const posted = await app.inject({ method: "POST", url: `/invoices/${id}/finalize`, payload: { confirmBeforeOpening: true } });
      expect(posted.statusCode).toBe(200);
      expect(posted.json().journalEntry.lines.length).toBeGreaterThan(0);

      const pay = { amountPaise: 400_000, paidOn: "2025-03-20" };
      const payRefused = await app.inject({ method: "POST", url: `/invoices/${id}/payments`, payload: pay });
      expect(payRefused.statusCode).toBe(400);
      expect(payRefused.json()).toMatchObject({
        error: NEEDS_CONFIRM("2025-03-20"),
        code: "CONFIRMATION_REQUIRED",
        details: { needs: ["BEFORE_OPENING"], openingDate: "2025-03-31" },
      });
      const paid = await app.inject({ method: "POST", url: `/invoices/${id}/payments`, payload: { ...pay, confirmBeforeOpening: true } });
      expect(paid.statusCode).toBe(201);
      expect(paid.json()).toMatchObject({ beforeOpening: false });

      const billId = w.draftBill(300_000, "2025-03-10");
      const billRefused = await app.inject({ method: "POST", url: `/purchase-bills/${billId}/finalize` });
      expect(billRefused.json()).toMatchObject({ error: NEEDS_CONFIRM("2025-03-10"), code: "CONFIRMATION_REQUIRED" });
      expect((await app.inject({ method: "POST", url: `/purchase-bills/${billId}/finalize`, payload: { confirmBeforeOpening: true } })).statusCode).toBe(200);
      const sp = { billId, amountPaise: 100_000, paidOn: "2025-03-25" };
      expect((await app.inject({ method: "POST", url: "/supplier-payments", payload: sp })).json()).toMatchObject({ error: NEEDS_CONFIRM("2025-03-25"), code: "CONFIRMATION_REQUIRED" });
      const spOk = await app.inject({ method: "POST", url: "/supplier-payments", payload: { ...sp, confirmBeforeOpening: true } });
      expect(spOk.statusCode).toBe(201);
    } finally {
      await app.close();
      w.repository.close();
    }
  });
});

describe("S21-3: every door posts, whatever its date", () => {
  it("dated ON the opening date needs the confirm; the day after posts with none", () => {
    const w = world();
    w.openCustomer(100_000);
    const on = w.draftInvoice(10_000, OPENING);
    const after = w.draftInvoice(10_000, "2025-04-01");
    expect(() => w.repository.finalizeInvoice(on)).toThrow(NEEDS_CONFIRM(OPENING));
    w.repository.finalizeInvoice(on, CONFIRM);
    w.repository.finalizeInvoice(after); // no confirmation needed, and none asked for
    expect(w.entriesFor(`je-${on}`)).toBe(1);
    expect(w.entriesFor(`je-${after}`)).toBe(1);
  });

  it("no opening set: nothing dated early is asked for anything", () => {
    const w = world();
    const id = w.draftInvoice(10_000, "2020-01-01");
    expect(() => w.repository.finalizeInvoice(id, { confirmBackdatedMonth: true })).not.toThrow();
  });

  it("a bill of a stock item posts and moves stock; an invoice of it consumes it", () => {
    const w = world();
    w.openCustomer(100_000);
    const billId = w.draftBill(50_000, "2025-03-10", w.atlas, 4);
    expect(() => w.repository.finalizePurchaseBill(billId)).toThrow(NEEDS_CONFIRM("2025-03-10"));
    expect(w.stockMovements()).toBe(0);
    w.repository.finalizePurchaseBill(billId, CONFIRM);
    expect(w.repository.getPurchaseBill(billId)).toMatchObject({ status: "FINALIZED", beforeOpening: false });
    expect(w.stockMovements()).toBe(1);
    expect(w.repository.getInventoryValuation().reduce((t, r) => t + r.valuePaise, 0)).toBe(200_000);
    expect(w.entriesFor(billId)).toBeGreaterThan(0);

    const invoiceId = w.draftInvoice(90_000, "2025-03-12", w.atlas, 3);
    w.repository.finalizeInvoice(invoiceId, CONFIRM);
    expect(w.stockMovements()).toBe(2);
    expect(w.repository.getInventoryValuation().reduce((t, r) => t + r.valuePaise, 0)).toBe(50_000); // one Atlas left, at Rs 500
  });

  it("an expense: refused, then posts, and cancels with a real reversal", () => {
    const w = world();
    w.openCustomer(100_000);
    const expense = w.repository.createExpense({
      businessId: w.businessId, supplierId: w.supplierId, number: "EXP-1", expenseDate: "2025-03-05",
      description: "Tape", amountPaise: 20_000, paymentAccount: "PAYABLES",
    });
    expect(() => w.repository.finalizeExpense(expense.id)).toThrow(NEEDS_CONFIRM("2025-03-05"));
    const before = w.entryCount();
    w.repository.finalizeExpense(expense.id, CONFIRM);
    expect(w.entryCount()).toBe(before + 1);
    expect(w.trial("PAYABLES")).toBe(-20_000);
    expect(w.repository.cancelExpense(expense.id).lines.length).toBeGreaterThan(0);
    expect(w.entryCount()).toBe(before + 2);
    expect(w.trial("PAYABLES")).toBe(0);
  });

  it("a credit note (saved, finalized with the confirm) posts, and can be cancelled", () => {
    const w = world();
    w.openCustomer(100_000);
    const id = w.draftInvoice(100_000, "2025-03-15");
    w.repository.finalizeInvoice(id, CONFIRM);
    const before = w.entryCount();
    w.repository.saveCreditNote({
      id: "CN-1", invoiceId: id, reason: "Return", noteDate: "2025-03-20", status: "DRAFT",
      lines: [{ description: "Return", quantity: 1, unitPricePaise: 100 }],
    }); // saving a draft against an early invoice is no longer refused
    expect(() => w.repository.finalizeCreditNote("CN-1")).toThrow(NEEDS_CONFIRM("2025-03-20"));
    const entry = w.repository.finalizeCreditNote("CN-1", CONFIRM);
    expect(entry.lines.length).toBeGreaterThan(0);
    expect(w.entryCount()).toBeGreaterThan(before);
    expect(w.repository.getCreditNote("CN-1")).toMatchObject({ status: "FINALIZED", beforeOpening: false });
    expect(w.repository.getCreditNoteReport({ businessId: w.businessId }).rows).not.toEqual([]);
    w.repository.cancelCreditNote("CN-1");
    expect(w.repository.getCreditNote("CN-1").status).toBe("CANCELLED");
  });

  it("an undated credit note posts today; with today on or before the opening date it asks too", () => {
    const w = world(); // today is 2025-03-01
    w.openCustomer(100_000);
    const id = w.draftInvoice(100_000, "2025-04-10");
    w.repository.finalizeInvoice(id);
    w.repository.saveCreditNote({ id: "CN-U", invoiceId: id, reason: "Return", status: "DRAFT", lines: [{ description: "Return", quantity: 1, unitPricePaise: 100 }] });
    expect(() => w.repository.finalizeCreditNote("CN-U")).toThrow(NEEDS_CONFIRM("2025-03-01"));
    expect(() => w.repository.finalizeCreditNote("CN-U", CONFIRM)).not.toThrow();
  });

  it("a purchase return posts and moves the goods out, after the confirm", () => {
    const w = world();
    w.openCustomer(100_000);
    const billId = w.draftBill(100_000, "2025-03-10", w.atlas, 2);
    w.repository.finalizePurchaseBill(billId, CONFIRM);
    const created = w.repository.createPurchaseReturn({
      billId, reason: "Wrong", returnDate: "2025-03-12", lines: [{ itemId: w.atlas, description: "Atlas", quantity: 1, unitPricePaise: 100_000 }],
    });
    const before = { entries: w.entryCount(), moves: w.stockMovements() };
    expect(() => w.repository.finalizePurchaseReturn(created.id)).toThrow(NEEDS_CONFIRM("2025-03-12"));
    w.repository.finalizePurchaseReturn(created.id, CONFIRM);
    expect(w.entryCount()).toBe(before.entries + 1);
    expect(w.stockMovements()).toBe(before.moves + 1);
    expect(w.repository.cancelPurchaseReturn(created.id).lines.length).toBeGreaterThan(0);
  });

  it("a customer payment and a supplier payment dated before the opening are refused, then post, and cancel with a reversal", () => {
    const w = world();
    w.openCustomer(1_000_000);
    const id = w.draftInvoice(1_000_000, "2025-03-15");
    w.repository.finalizeInvoice(id, CONFIRM);
    expect(() => w.repository.recordPayment(id, 400_000, "2025-03-20")).toThrow(NEEDS_CONFIRM("2025-03-20"));
    const cashBefore = w.trial("CASH");
    const payment = w.repository.recordPayment(id, 400_000, "2025-03-20", {}, CONFIRM);
    expect(payment.beforeOpening).toBe(false);
    expect(w.trial("CASH")).toBe(cashBefore + 400_000);
    expect(() => w.repository.recordPayment(id, 700_000, "2025-03-21", {}, CONFIRM)).toThrow(/cannot exceed/);
    expect(w.repository.cancelPayment(payment.id, "keyed twice").lines.length).toBeGreaterThan(0);
    expect(w.trial("CASH")).toBe(cashBefore);

    const billId = w.draftBill(300_000, "2025-03-10");
    w.repository.finalizePurchaseBill(billId, CONFIRM);
    const sp = { billId, amountPaise: 100_000, paidOn: "2025-03-25" };
    expect(() => w.repository.recordSupplierPayment(sp)).toThrow(NEEDS_CONFIRM("2025-03-25"));
    const paid = w.repository.recordSupplierPayment({ ...sp, ...CONFIRM });
    expect(w.trial("PAYABLES")).toBe(-200_000);
    expect(w.repository.cancelSupplierPayment(paid.id).lines.length).toBeGreaterThan(0);
    expect(w.trial("PAYABLES")).toBe(-300_000);
  });

  it("a supplier payment dated before the opening can carry a settlement discount (no history refusal)", () => {
    const w = world();
    w.openCustomer(100_000);
    const billId = w.draftBill(300_000, "2025-03-10");
    w.repository.finalizePurchaseBill(billId, CONFIRM);
    expect(() => w.repository.recordSupplierPayment({ billId, amountPaise: 90_000, settlementDiscountPaise: 10_000, paidOn: "2025-03-25", ...CONFIRM })).not.toThrow();
  });

  it("a payment dated before the opening on an invoice posted earlier is no longer refused outright: confirm and it posts", () => {
    const w = world();
    const id = w.draftInvoice(100_000, "2025-03-01");
    w.repository.finalizeInvoice(id); // no opening yet
    w.openCustomer(100_000);
    expect(() => w.repository.recordPayment(id, 1_000, OPENING)).toThrow(NEEDS_CONFIRM(OPENING));
    expect(() => w.repository.recordPayment(id, 1_000, OPENING, {}, CONFIRM)).not.toThrow();
  });
});

describe("S21-3: the guards still apply WITH the confirm", () => {
  it("a locked financial year refuses even with the confirm; the lock is absolute", () => {
    const w = world();
    w.openCustomer(100_000);
    const id = w.draftInvoice(10_000, "2025-03-15");
    const year = w.repository.createFinancialYear({ businessId: w.businessId, startsOn: "2025-03-01", endsOn: "2025-03-31" });
    w.repository.setFinancialYearLocked(year, true);
    const before = w.entryCount();
    expect(() => w.repository.finalizeInvoice(id, CONFIRM)).toThrow(/locked/);
    expect(w.entryCount()).toBe(before);
    const billId = w.draftBill(10_000, "2025-03-10");
    expect(() => w.repository.finalizePurchaseBill(billId, CONFIRM)).toThrow(/locked/);
  });

  it("a month already reported still needs its own confirm, and the two confirms are independent", () => {
    const w = world();
    w.openCustomer(100_000);
    const id = w.draftInvoice(10_000, "2025-03-15");
    moveToday(w.repository, "2025-05-10"); // March is now an earlier month
    expect(() => w.repository.finalizeInvoice(id, CONFIRM)).toThrow(/in a month that has already passed/);
    expect(() => w.repository.finalizeInvoice(id, { confirmBackdatedMonth: true })).toThrow(/on or before your opening date/);
    expect(() => w.repository.finalizeInvoice(id, { ...CONFIRM, confirmBackdatedMonth: true })).not.toThrow();
  });
});

describe("F: opening-balance receipts and settlements - ON the as-at date is already inside the balance", () => {
  it("refuses a receipt dated on the opening date, accepts the day after", () => {
    const w = world();
    w.openCustomer(1_000_000);
    const message = `This receipt is dated on or before the opening date (${readable(OPENING)}), so it is already included in the opening balance.`;
    expect(() => w.repository.recordOpeningBalanceReceipt({
      id: "RC-1", openingCustomerBalanceId: "OCB-1", amountPaise: 100_000, receivedOn: OPENING, paymentAccount: "CASH",
    })).toThrow(message);
    expect(() => w.repository.recordOpeningBalanceReceipt({
      id: "RC-1", openingCustomerBalanceId: "OCB-1", amountPaise: 100_000, receivedOn: "2025-03-01", paymentAccount: "CASH",
    })).toThrow(message);
    w.repository.recordOpeningBalanceReceipt({
      id: "RC-2", openingCustomerBalanceId: "OCB-1", amountPaise: 100_000, receivedOn: "2025-04-01", paymentAccount: "CASH",
    });
  });

  it("refuses a settlement dated on the opening date, accepts the day after", () => {
    const w = world();
    w.openSupplier(500_000);
    const message = `This settlement is dated on or before the opening date (${readable(OPENING)}), so it is already included in the opening balance.`;
    expect(() => w.repository.recordOpeningBalanceSettlement({
      id: "ST-1", openingSupplierBalanceId: "OSB-1", amountPaise: 100_000, paidOn: OPENING, paymentAccount: "CASH",
    })).toThrow(message);
    w.repository.recordOpeningBalanceSettlement({
      id: "ST-2", openingSupplierBalanceId: "OSB-1", amountPaise: 100_000, paidOn: "2025-04-01", paymentAccount: "CASH",
    });
  });
});

describe("S21-4(1): imports never confirm - a row on or before the opening date fails", () => {
  const importKind = (name: string) => {
    const kind = DOCUMENT_IMPORT_KINDS.find((k) => k.kind === name);
    if (kind === undefined) throw new Error(`no kind ${name}`);
    return kind;
  };
  const row = (rowNumber: number, values: Record<string, string>): MappedRow => ({ rowNumber, values });
  const run = (w: ReturnType<typeof world>, name: string, rows: MappedRow[]) => {
    const context: ImportContext = { repository: w.repository, companyId: w.companyId, businessId: w.businessId, dateFormat: "YYYY-MM-DD" };
    return w.repository.db.transaction(() => importKind(name).post(context, rows))();
  };
  const MESSAGE = `This row is dated on or before your opening date (${OPENING}). Move your opening date back first, then import it.`;

  it("invoice and payment rows dated on or before the opening date fail with the message; later rows post", () => {
    const w = world();
    w.openCustomer(1_000_000);
    const early = row(2, { number: "OLD-1", invoiceDate: "2025-03-15", customer: "Host School", description: "Books", quantity: "1", unitPrice: "10000" });
    expect(() => run(w, "invoices", [early])).toThrow(MESSAGE);
    expect(() => run(w, "invoices", [row(2, { ...early.values, number: "ON-1", invoiceDate: OPENING })])).toThrow(MESSAGE);
    expect(w.repository.listInvoices(w.businessId)).toHaveLength(0);
    expect(w.trial("RECEIVABLES")).toBe(1_000_000);
    const later = row(2, { ...early.values, number: "NEW-1", invoiceDate: "2025-04-05" });
    expect(run(w, "invoices", [later]).status).toBe("CREATED");
    expect(() => run(w, "payments", [row(2, { invoiceNumber: "NEW-1", amount: "100", paidOn: "2025-03-20" })])).toThrow(MESSAGE);
    expect(run(w, "payments", [row(2, { invoiceNumber: "NEW-1", amount: "100", paidOn: "2025-04-06" })]).status).toBe("CREATED");
  });

  it("the old 'Before opening' column is ignored, not honoured", () => {
    const w = world();
    w.openCustomer(1_000_000);
    const later = row(2, { number: "NEW-2", invoiceDate: "2025-04-05", customer: "Host School", description: "Books", quantity: "1", unitPrice: "10000", beforeOpening: "Yes" });
    expect(run(w, "invoices", [later]).status).toBe("CREATED");
    expect(w.repository.getInvoice(w.repository.listInvoices(w.businessId)[0]?.id ?? "").beforeOpening).toBe(false);
  });
});

describe("S22: exports no longer carry the always-blank 'Before opening' column", () => {
  it("none of the five document exports has it", () => {
    const w = world();
    w.openCustomer(1_000_000);
    const id = w.draftInvoice(10_000, "2025-03-15");
    w.repository.finalizeInvoice(id, CONFIRM);
    w.repository.recordPayment(id, 5_000, "2025-03-20", {}, CONFIRM);
    const billId = w.draftBill(10_000, "2025-03-10");
    w.repository.finalizePurchaseBill(billId, CONFIRM);
    w.repository.recordSupplierPayment({ billId, amountPaise: 1_000, paidOn: "2025-03-20", ...CONFIRM });
    for (const dataset of ["invoices", "payments", "purchase-bills", "supplier-payments", "credit-notes"] as const) {
      const out = buildExport(w.repository, dataset);
      expect(out.columns, dataset).not.toContain("Before opening");
      for (const r of out.rows) expect(r, dataset).toHaveLength(out.columns.length);
    }
  });
});
