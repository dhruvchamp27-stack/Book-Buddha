import { describe, expect, it } from "vitest";
import { buildApi } from "../api/server.js";
import { AccountingRepository } from "./repository.js";
import { todayAt } from "./test-clock.js";

/**
 * F2 (owner ruling S19-3), completed by S21-3 / RB-5. Saving an opening set dated ON or AFTER entries
 * already posted would count them twice, so it warns with a count and needs `confirmOpeningOverlap`.
 * The count is now taken from the JOURNAL (every posted entry dated on or before the as-at, by its IST
 * business date), so every kind that posts is in. The "reversing orphans history" half is gone: nothing
 * is kept as history any more, so reversing a set warns about nothing.
 */

const OPENING = "2025-03-31";
const TWICE = (n: number) => new RegExp(`^${n} posted ${n === 1 ? "document is" : "documents are"} dated on or before 31 March 2025 and would be counted twice with this opening set\\. Confirm to save anyway\\.$`);
const CASH_CAPITAL = [
  { account: "CASH", debitPaise: 100_000, creditPaise: 0 },
  { account: "CAPITAL", debitPaise: 0, creditPaise: 100_000 },
];

function world(today = "2025-03-20") {
  const repository = new AccountingRepository(":memory:", todayAt(today));
  const companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = repository.createBusiness({ companyId, name: "Books" });
  const customerId = repository.createCustomer({ companyId, name: "Host School" });
  const otherCustomerId = repository.createCustomer({ companyId, name: "Other School" });
  const supplierId = repository.createSupplier({ companyId, name: "Paper Co" });
  const novel = repository.createItem({ companyId, name: "Novel", unit: "each", trackStock: false });
  const atlas = repository.createItem({ companyId, name: "Atlas", unit: "each", trackStock: true });
  let counter = 0;
  const invoice = (date: string | undefined, custId = customerId, paise = 50_000, itemId = novel, quantity = 1): string => {
    const id = `INV-${++counter}`;
    repository.saveDraft({
      id, number: id, businessId, customerId: custId, paymentAccount: "RECEIVABLES", status: "DRAFT",
      taxType: "NONE", taxRateBasisPoints: 0, ...(date === undefined ? {} : { invoiceDate: date }),
      lines: [{ itemId, description: "Line", quantity, unitPricePaise: paise }],
    });
    repository.finalizeInvoice(id);
    return id;
  };
  const bill = (date: string, itemId = novel, quantity = 1, paise = 30_000): string => {
    const b = repository.createPurchaseBill({
      businessId, supplierId, number: `BILL-${++counter}`, billDate: date, paymentAccount: "PAYABLES",
      lines: [{ itemId, description: "Line", quantity, unitPricePaise: paise }],
    });
    repository.finalizePurchaseBill(b.id);
    return b.id;
  };
  const general = (confirmOpeningOverlap?: boolean): string =>
    repository.saveOpeningBalances({ id: "OB-1", businessId, asAt: OPENING, lines: CASH_CAPITAL, ...(confirmOpeningOverlap === undefined ? {} : { confirmOpeningOverlap }) });
  const customerOpening = (custId: string, confirmOpeningOverlap?: boolean): string =>
    repository.saveOpeningCustomerBalance({
      id: `OCB-${custId}`, businessId, customerId: custId, asAt: OPENING, amountPaise: 1_000, incomePaise: 0,
      ...(confirmOpeningOverlap === undefined ? {} : { confirmOpeningOverlap }),
    });
  const supplierOpening = (confirmOpeningOverlap?: boolean): string =>
    repository.saveOpeningSupplierBalance({
      id: "OSB-1", businessId, supplierId, asAt: OPENING, amountPaise: 1_000,
      ...(confirmOpeningOverlap === undefined ? {} : { confirmOpeningOverlap }),
    });
  const entryCount = (): number =>
    (repository.db.prepare("SELECT COUNT(*) AS n FROM journal_entries").get() as { n: number }).n;
  return { repository, companyId, businessId, customerId, otherCustomerId, supplierId, novel, atlas, invoice, bill, general, customerOpening, supplierOpening, entryCount };
}

describe("F2: saving an opening set over posted entries", () => {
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
    expect(w.repository.getInvoice(inv).status).toBe("FINALIZED"); // left alone, still posted
  });

  it("no overlap: saves with no confirm needed (entries only after the date, or none)", () => {
    const w = world();
    w.invoice("2025-04-05");
    expect(() => w.general()).not.toThrow();
    const w2 = world();
    expect(() => w2.general()).not.toThrow();
  });

  it("cancelled documents are not counted (the entry and its reversal both drop out)", () => {
    const w = world();
    const posted = w.invoice("2025-03-01");
    w.repository.cancelInvoice(posted);
    const paid = w.invoice("2025-03-02");
    const payment = w.repository.recordPayment(paid, 1_000, "2025-03-03");
    w.repository.cancelPayment(payment.id);
    w.repository.cancelInvoice(paid);
    expect(() => w.general()).not.toThrow();
  });

  it("customer opening: only that customer's entries count", () => {
    const w = world();
    const inv = w.invoice("2025-03-01");
    expect(() => w.customerOpening(w.otherCustomerId)).not.toThrow(); // another customer's document is not in scope
    expect(() => w.customerOpening(w.customerId)).toThrow(TWICE(1));
    w.customerOpening(w.customerId, true);
    expect(w.repository.getInvoice(inv).status).toBe("FINALIZED");
  });

  it("supplier opening: refused over the supplier's posted bill, saved with the confirm", () => {
    const w = world();
    w.bill("2025-03-10");
    expect(() => w.supplierOpening()).toThrow(TWICE(1));
    w.supplierOpening(true);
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

describe("F2 (RB-5): the count now includes every posted kind", () => {
  it("a credit-note refund counts (invoice + payment + note + refund = 4; the old count stopped at 3)", () => {
    const w = world();
    const inv = w.invoice("2025-03-01", w.customerId, 100_000);
    w.repository.recordPayment(inv, 100_000, "2025-03-02");
    w.repository.saveCreditNote({
      id: "CN-1", invoiceId: inv, number: "CN-1", reason: "Return", noteDate: "2025-03-10", status: "DRAFT",
      lines: [{ itemId: w.novel, description: "Returned", quantity: 1, unitPricePaise: 40_000 }],
    });
    w.repository.finalizeCreditNote("CN-1");
    expect(() => w.general()).toThrow(TWICE(3));
    w.repository.recordCreditNoteRefund({ id: "R-1", creditNoteId: "CN-1", amountPaise: 40_000, refundedOn: "2025-03-12", moneyAccount: "CASH" });
    expect(() => w.general()).toThrow(TWICE(4));
    expect(() => w.customerOpening(w.customerId)).toThrow(TWICE(4));
    expect(() => w.customerOpening(w.otherCustomerId)).not.toThrow();
  });

  it("a credit-note application counts (the second invoice + the application)", () => {
    const w = world();
    const first = w.invoice("2025-03-01", w.customerId, 100_000);
    w.repository.recordPayment(first, 100_000, "2025-03-02");
    w.repository.saveCreditNote({
      id: "CN-1", invoiceId: first, number: "CN-1", reason: "Return", noteDate: "2025-03-10", status: "DRAFT",
      lines: [{ itemId: w.novel, description: "Returned", quantity: 1, unitPricePaise: 40_000 }],
    });
    w.repository.finalizeCreditNote("CN-1");
    w.invoice("2025-03-11", w.customerId, 100_000);
    expect(() => w.customerOpening(w.customerId)).toThrow(TWICE(4)); // invoice, payment, note, second invoice
    w.repository.applyCreditNote({ id: "AP-1", creditNoteId: "CN-1", invoiceId: "INV-2", amountPaise: 40_000, appliedOn: "2025-03-12" });
    expect(() => w.customerOpening(w.customerId)).toThrow(TWICE(5));
  });

  it("a supplier refund counts (bill + payment + return + refund = 4; the old count stopped at 3)", () => {
    const w = world();
    const billId = w.bill("2025-03-01", w.novel, 4, 10_000);
    w.repository.recordSupplierPayment({ billId, amountPaise: 40_000, paidOn: "2025-03-02" });
    const ret = w.repository.createPurchaseReturn({
      billId, number: "PR-1", reason: "Faulty", returnDate: "2025-03-10",
      lines: [{ itemId: w.novel, description: "Novel", quantity: 2, unitPricePaise: 10_000 }],
    });
    w.repository.finalizePurchaseReturn(ret.id);
    expect(() => w.supplierOpening()).toThrow(TWICE(3));
    w.repository.recordSupplierRefund({ purchaseReturnId: ret.id, amountPaise: 10_000, refundedOn: "2025-03-12", paymentAccount: "CASH" });
    expect(() => w.supplierOpening()).toThrow(TWICE(4));
    expect(() => w.general()).toThrow(TWICE(4));
  });

  it("opening stock, a stock adjustment and a write-down count (general scope only)", () => {
    const w = world();
    w.repository.addStockMovement({ itemId: w.atlas, movementType: "OPENING", quantity: 10, unitCostPaise: 5_000, occurredOn: "2025-03-01" });
    expect(() => w.general()).toThrow(TWICE(1));
    w.repository.addStockMovement({ itemId: w.atlas, movementType: "ADJUSTMENT", quantity: 2, unitCostPaise: 5_000, occurredOn: "2025-03-05" });
    expect(() => w.general()).toThrow(TWICE(2));
    w.repository.writeDownStock({ itemId: w.atlas, quantity: 1, occurredOn: "2025-03-06" });
    expect(() => w.general()).toThrow(TWICE(3));
    // Party scopes do not see stock.
    expect(() => w.customerOpening(w.customerId)).not.toThrow();
  });

  it("a sale of a stock item is ONE document (its stock-value companion entry is not counted twice)", () => {
    const w = world();
    w.bill("2025-03-01", w.atlas, 4, 5_000);
    w.invoice("2025-03-05", w.customerId, 9_000, w.atlas, 2);
    expect(() => w.general()).toThrow(TWICE(2));
  });

  it("the IST business date decides: an undated invoice posted today (31 March IST) counts for a set dated 31 March", () => {
    const w = world("2025-03-31");
    w.invoice(undefined);
    expect(() => w.general()).toThrow(TWICE(1));
    // ...and one posted the next day does not.
    const w2 = world("2025-04-01");
    w2.invoice(undefined);
    expect(() => w2.repository.saveOpeningBalances({ id: "OB-1", businessId: w2.businessId, asAt: OPENING, lines: CASH_CAPITAL, confirmBackdatedMonth: true })).not.toThrow();
  });
});

describe("F2: reversing an opening set warns about nothing (S21-3: nothing is kept as history)", () => {
  const early = (w: ReturnType<typeof world>, id: string, custId: string): void => {
    w.repository.saveDraft({
      id, number: id, businessId: w.businessId, customerId: custId, paymentAccount: "RECEIVABLES", status: "DRAFT",
      taxType: "NONE", taxRateBasisPoints: 0, invoiceDate: "2025-03-10",
      lines: [{ itemId: w.novel, description: "Line", quantity: 1, unitPricePaise: 50_000 }],
    });
    w.repository.finalizeInvoice(id, { confirmBeforeOpening: true });
  };

  it("general balances reverse with no confirm, with documents posted (confirmed) before the opening date", () => {
    const w = world();
    w.general();
    early(w, "E-1", w.customerId);
    early(w, "E-2", w.customerId);
    expect(() => w.repository.reverseOpeningBalances({ id: "OB-1", reversedOn: OPENING })).not.toThrow();
    expect(w.repository.getOpeningBalances(w.businessId)[0]?.reversedAt).toBe(OPENING);
    expect(w.repository.getInvoice("E-1").status).toBe("FINALIZED"); // the documents stay posted
  });

  it("customer and supplier sets reverse with no confirm either", () => {
    const w = world();
    w.customerOpening(w.customerId);
    w.supplierOpening();
    early(w, "E-1", w.customerId);
    expect(() => w.repository.reverseOpeningCustomerBalance({ id: `OCB-${w.customerId}`, reversedOn: OPENING })).not.toThrow();
    expect(() => w.repository.reverseOpeningSupplierBalance({ id: "OSB-1", reversedOn: OPENING })).not.toThrow();
  });
});
