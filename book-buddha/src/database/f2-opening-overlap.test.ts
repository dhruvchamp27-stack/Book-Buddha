import { describe, expect, it } from "vitest";
import { buildApi } from "../api/server.js";
import { AccountingRepository } from "./repository.js";
import { todayAt } from "./test-clock.js";

/**
 * F2 (owner ruling S19-3): warn with a count and require a confirm in both cases; documents are left
 * alone; the history flag stays frozen.
 *   1. Saving an opening set dated ON or AFTER documents already posted would count them twice.
 *   2. Reversing the last live opening set leaves history items (kept before the opening date) with no
 *      opening figure behind them.
 * One flag for both: `confirmOpeningOverlap`.
 */

const OPENING = "2025-03-31";
const TWICE = (n: number) => new RegExp(`^${n} posted ${n === 1 ? "document is" : "documents are"} dated on or before 31 March 2025 and would be counted twice with this opening set\\. Confirm to save anyway\\.$`);
const ORPHAN = (n: number) => new RegExp(`^${n} earlier ${n === 1 ? "document is" : "documents are"} kept as history .* Confirm to reverse anyway\\.$`);
const CASH_CAPITAL = [
  { account: "CASH", debitPaise: 100_000, creditPaise: 0 },
  { account: "CAPITAL", debitPaise: 0, creditPaise: 100_000 },
];

function world() {
  const repository = new AccountingRepository(":memory:", todayAt("2025-03-01"));
  const companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = repository.createBusiness({ companyId, name: "Books" });
  const customerId = repository.createCustomer({ companyId, name: "Host School" });
  const otherCustomerId = repository.createCustomer({ companyId, name: "Other School" });
  const supplierId = repository.createSupplier({ companyId, name: "Paper Co" });
  const novel = repository.createItem({ companyId, name: "Novel", unit: "each", trackStock: false });
  let counter = 0;
  const invoice = (date: string, custId = customerId, confirm = false): string => {
    const id = `INV-${++counter}`;
    repository.saveDraft({
      id, number: id, businessId, customerId: custId, paymentAccount: "RECEIVABLES", status: "DRAFT",
      taxType: "NONE", taxRateBasisPoints: 0, invoiceDate: date,
      lines: [{ itemId: novel, description: "Line", quantity: 1, unitPricePaise: 50_000 }],
    });
    repository.finalizeInvoice(id, confirm ? { confirmBeforeOpening: true } : {});
    return id;
  };
  const bill = (date: string, confirm = false): string => {
    const b = repository.createPurchaseBill({
      businessId, supplierId, number: `BILL-${++counter}`, billDate: date, paymentAccount: "PAYABLES",
      lines: [{ itemId: novel, description: "Line", quantity: 1, unitPricePaise: 30_000 }],
    });
    repository.finalizePurchaseBill(b.id, confirm ? { confirmBeforeOpening: true } : {});
    return b.id;
  };
  const general = (confirmOpeningOverlap?: boolean): string =>
    repository.saveOpeningBalances({ id: "OB-1", businessId, asAt: OPENING, lines: CASH_CAPITAL, ...(confirmOpeningOverlap === undefined ? {} : { confirmOpeningOverlap }) });
  const entryCount = (): number =>
    (repository.db.prepare("SELECT COUNT(*) AS n FROM journal_entries").get() as { n: number }).n;
  return { repository, companyId, businessId, customerId, otherCustomerId, supplierId, invoice, bill, general, entryCount };
}

describe("F2 case 1: saving an opening set over posted documents", () => {
  it("general balances: refused with the count, saved with the confirm, documents untouched", () => {
    const w = world();
    const inv = w.invoice("2025-03-01");
    w.bill("2025-03-10");
    w.invoice("2025-04-05"); // after the opening date: not counted
    const before = w.entryCount();
    expect(() => w.general()).toThrow(TWICE(2));
    expect(w.repository.getOpeningBalances(w.businessId)).toEqual([]);
    expect(w.entryCount()).toBe(before);
    w.general(true);
    expect(w.repository.getOpeningBalances(w.businessId)).toHaveLength(1);
    expect(w.repository.getInvoice(inv).beforeOpening).toBe(false); // left alone, still posted
  });

  it("no overlap: saves with no confirm needed (documents only after the date, or none)", () => {
    const w = world();
    w.invoice("2025-04-05");
    expect(() => w.general()).not.toThrow();
    const w2 = world();
    expect(() => w2.general()).not.toThrow();
  });

  it("history items and cancelled documents are not counted", () => {
    const w = world();
    const posted = w.invoice("2025-03-01");
    w.repository.cancelInvoice(posted);
    expect(() => w.general()).not.toThrow(); // the only document is cancelled
    // A history invoice (dated on/before the opening just saved) is kept as history, not counted when a later set is saved.
    w.invoice(OPENING, w.customerId, true);
    expect(w.repository.listInvoices(w.businessId).filter((i) => i.beforeOpening)).toHaveLength(1);
    expect(() => w.repository.saveOpeningCustomerBalance({ id: "OCB-1", businessId: w.businessId, customerId: w.customerId, asAt: "2025-04-30", amountPaise: 1_000, incomePaise: 0 })).not.toThrow();
  });

  it("customer opening: only that customer's posted documents count", () => {
    const w = world();
    const inv = w.invoice("2025-03-01");
    const save = (customerId: string, confirmOpeningOverlap?: boolean) =>
      w.repository.saveOpeningCustomerBalance({
        id: `OCB-${customerId}`, businessId: w.businessId, customerId, asAt: OPENING, amountPaise: 1_000, incomePaise: 0,
        ...(confirmOpeningOverlap === undefined ? {} : { confirmOpeningOverlap }),
      });
    expect(() => save(w.otherCustomerId)).not.toThrow(); // another customer's document is not in scope
    expect(() => save(w.customerId)).toThrow(TWICE(1));
    save(w.customerId, true);
    expect(w.repository.getInvoice(inv).beforeOpening).toBe(false);
  });

  it("supplier opening: refused over the supplier's posted bill, saved with the confirm", () => {
    const w = world();
    w.bill("2025-03-10");
    const save = (confirmOpeningOverlap?: boolean) =>
      w.repository.saveOpeningSupplierBalance({
        id: "OSB-1", businessId: w.businessId, supplierId: w.supplierId, asAt: OPENING, amountPaise: 1_000,
        ...(confirmOpeningOverlap === undefined ? {} : { confirmOpeningOverlap }),
      });
    expect(() => save()).toThrow(TWICE(1));
    save(true);
    expect(w.repository.listOpeningSupplierBalances(w.businessId)).toHaveLength(1);
  });

  it("over HTTP: 400 { error } with the count, then 201 with confirmOpeningOverlap", async () => {
    const w = world();
    w.invoice("2025-03-01");
    const app = buildApi(w.repository, { __unsafeDisableAuthForTests: true });
    try {
      const body = { businessId: w.businessId, asAt: OPENING, lines: CASH_CAPITAL };
      const refused = await app.inject({ method: "POST", url: "/opening-balances", payload: body });
      expect(refused.statusCode).toBe(400);
      expect(refused.json<{ error: string }>().error).toMatch(TWICE(1));
      const saved = await app.inject({ method: "POST", url: "/opening-balances", payload: { ...body, confirmOpeningOverlap: true } });
      expect(saved.statusCode).toBe(201);
    } finally {
      await app.close();
    }
  });
});

describe("F2 case 2: reversing an opening set that leaves history with no opening figure", () => {
  it("general balances: refused with the count, reversed with the confirm, history flag frozen", () => {
    const w = world();
    w.general();
    const a = w.invoice("2025-03-10", w.customerId, true);
    const b = w.invoice("2025-03-20", w.customerId, true);
    expect(w.repository.getInvoice(a).beforeOpening).toBe(true);
    expect(() => w.repository.reverseOpeningBalances({ id: "OB-1", reversedOn: OPENING })).toThrow(ORPHAN(2));
    expect(w.repository.getOpeningBalances(w.businessId)[0]?.reversedAt).toBeNull();
    w.repository.reverseOpeningBalances({ id: "OB-1", reversedOn: OPENING, confirmOpeningOverlap: true });
    expect(w.repository.getOpeningBalances(w.businessId)[0]?.reversedAt).toBe(OPENING);
    expect(w.repository.getInvoice(a).beforeOpening).toBe(true);
    expect(w.repository.getInvoice(b).beforeOpening).toBe(true);
  });

  it("no history items: reverses with no confirm needed", () => {
    const w = world();
    w.general();
    expect(() => w.repository.reverseOpeningBalances({ id: "OB-1", reversedOn: OPENING })).not.toThrow();
  });

  it("customer opening: counts only that customer's history", () => {
    const w = world();
    w.repository.saveOpeningCustomerBalance({ id: "OCB-1", businessId: w.businessId, customerId: w.customerId, asAt: OPENING, amountPaise: 1_000, incomePaise: 0 });
    const mine = w.invoice("2025-03-10", w.customerId, true);
    w.invoice("2025-03-12", w.otherCustomerId, true);
    expect(() => w.repository.reverseOpeningCustomerBalance({ id: "OCB-1", reversedOn: OPENING })).toThrow(ORPHAN(1));
    w.repository.reverseOpeningCustomerBalance({ id: "OCB-1", reversedOn: OPENING, confirmOpeningOverlap: true });
    expect(w.repository.listOpeningCustomerBalances(w.businessId)[0]?.reversedAt).toBe(OPENING);
    expect(w.repository.getInvoice(mine).beforeOpening).toBe(true);
  });

  it("supplier opening: refused over the supplier's history bill, reversed with the confirm", () => {
    const w = world();
    w.repository.saveOpeningSupplierBalance({ id: "OSB-1", businessId: w.businessId, supplierId: w.supplierId, asAt: OPENING, amountPaise: 1_000 });
    const billId = w.bill("2025-03-10", true);
    expect(() => w.repository.reverseOpeningSupplierBalance({ id: "OSB-1", reversedOn: OPENING })).toThrow(ORPHAN(1));
    w.repository.reverseOpeningSupplierBalance({ id: "OSB-1", reversedOn: OPENING, confirmOpeningOverlap: true });
    expect(w.repository.listOpeningSupplierBalances(w.businessId)[0]?.reversedAt).toBe(OPENING);
    expect(w.repository.getPurchaseBill(billId).beforeOpening).toBe(true);
  });

  it("a remaining live opening set that still covers the history means no warning", () => {
    const w = world();
    w.general();
    w.repository.saveOpeningSupplierBalance({ id: "OSB-1", businessId: w.businessId, supplierId: w.supplierId, asAt: OPENING, amountPaise: 1_000 });
    w.bill("2025-03-10", true);
    // Business opening date is still OPENING via the general set, so the bill remains before an opening date.
    expect(() => w.repository.reverseOpeningSupplierBalance({ id: "OSB-1", reversedOn: OPENING })).not.toThrow();
  });
});
