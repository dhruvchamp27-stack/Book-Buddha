import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { AccountingRepository } from "../database/repository.js";
import { createVoucher } from "../banking/vouchers.js";
import { addItemPrice } from "./item-prices.js";
import { subscriptionReconciliation, unearnedLedgerBalance, type ReconRow } from "./reconciliation.js";

const NOW = "2026-04-01T00:00:00.000Z";
let today = "2026-04-01";
let repo: AccountingRepository;
let magA: string;
let plain: string; // a magazine with no issue frequency

beforeEach(() => {
  today = "2026-04-01";
  repo = new AccountingRepository(":memory:", { today: () => today });
  repo.db.exec(`
    INSERT INTO companies (id, name, created_at) VALUES ('co', 'Sunrise', '${NOW}');
    INSERT INTO businesses (id, company_id, name, created_at) VALUES ('b1', 'co', 'Sunrise Books', '${NOW}');
    INSERT INTO businesses (id, company_id, name, created_at) VALUES ('b2', 'co', 'Other Books', '${NOW}');
    INSERT INTO customers (id, company_id, name, created_at) VALUES ('c1', 'co', 'Sunrise School', '${NOW}');
    INSERT INTO customers (id, company_id, name, created_at) VALUES ('c2', 'co', 'Other School', '${NOW}');
  `);
  magA = repo.createItem({ companyId: "co", name: "Magazine A", unit: "copy", sellingPricePaise: 10000, issueFrequency: "MONTHLY" });
  plain = repo.createItem({ companyId: "co", name: "Annual Digest", unit: "copy", sellingPricePaise: 10000 });
  addItemPrice(repo.db, "dhruv", { itemId: magA, pricePaise: 10000, effectiveFrom: "2026-04-01" });
  addItemPrice(repo.db, "dhruv", { itemId: magA, pricePaise: 12000, effectiveFrom: "2026-10-01" });
});

function subscription(over: { itemId?: string; to?: string; issues?: number; customerId?: string; invoiceDate?: string; businessId?: string } = {}): { id: string; lineId: number } {
  const id = randomUUID();
  repo.saveDraft({
    id, businessId: over.businessId ?? "b1", customerId: over.customerId ?? "c1", invoiceDate: over.invoiceDate ?? "2026-04-01", paymentAccount: "RECEIVABLES", status: "DRAFT",
    subscriptionFrom: "2026-04-01", subscriptionTo: over.to ?? "2027-03-31",
    lines: [{
      itemId: over.itemId ?? magA, description: "Magazine", quantity: 1, unitPricePaise: 10000, copiesPerIssue: 1,
      ...(over.issues === undefined ? {} : { issues: over.issues }),
    }],
  } as never);
  repo.finalizeInvoice(id);
  const line = repo.db.prepare("SELECT id FROM invoice_lines WHERE invoice_id = ?").get(id) as { id: number };
  return { id, lineId: line.id };
}

/** Month m (calendar month, FY Apr-Mar) of the 2026-27 year: first of that month. */
const monthDate = (m: number): string => `${m >= 4 ? 2026 : 2027}-${String(m).padStart(2, "0")}-01`;

function deliver(inv: { id: string; lineId: number }, months: number[], finalize = true): string[] {
  const ids: string[] = [];
  for (const m of months) {
    const date = monthDate(m);
    today = date;
    const c = repo.createChallan({ businessId: "b1", customerId: "c1", invoiceId: inv.id, challanDate: date, lines: [{ invoiceLineId: inv.lineId, copies: 1 }] }, "dhruv");
    if (finalize) repo.finalizeChallan(c.id, "dhruv");
    ids.push(c.id);
  }
  return ids;
}

const YEAR = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];

function settleInvoice(settlements: Array<{ invoiceLineId: number; amountPaise: number }>, invoiceDate?: string): string {
  const id = randomUUID();
  repo.saveDraft({
    id, businessId: "b1", customerId: "c1", paymentAccount: "RECEIVABLES", status: "DRAFT", lines: [], subscriptionSettlements: settlements,
    ...(invoiceDate === undefined ? {} : { invoiceDate }),
  } as never);
  return id;
}

/** The anti-goal-1 check: the report's Σ balance is the Unearned Revenue ledger, on that date. */
function tied(asOf: string, businessId?: string): ReconRow[] {
  const rows = subscriptionReconciliation(repo.db, { asOf, ...(businessId === undefined ? {} : { businessId }) });
  const sum = rows.reduce((s, r) => s + r.balancePaise, 0);
  expect(sum).toBe(unearnedLedgerBalance(repo.db, asOf, businessId));
  return rows;
}

describe("subscription reconciliation", () => {
  it("Sunrise, all twelve delivered: balance -12000, to collect 12000", () => {
    const inv = subscription();
    deliver(inv, YEAR);
    today = "2027-03-31";
    const rows = tied("2027-03-31");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      invoiceLineId: inv.lineId, invoiceId: inv.id, customerName: "Sunrise School", itemName: "Magazine A",
      periodFrom: "2026-04-01", periodTo: "2027-03-31", copiesPerIssue: 1, issues: 12, ordered: 12, due: 12, delivered: 12, short: 0, stillToCome: 0,
      prepaidPaise: 120000, deliveredValuePaise: 132000, priceEffectPaise: 12000, settledPaise: 0, balancePaise: -12000,
      leftToDeliverPaise: 0, toCollectOrPayBackPaise: -12000,
    });
    expect(rows[0]?.invoiceNumber).toBeTruthy();
    expect(tied("2027-03-31", "b1")).toHaveLength(1);
    expect(tied("2027-03-31", "b2")).toHaveLength(0);
  });

  it("as of 15 Nov 2026 with 8 delivered: left to deliver 4 x 12000, to collect 12000", () => {
    const inv = subscription();
    deliver(inv, [4, 5, 6, 7, 8, 9, 10, 11]);
    today = "2026-11-15";
    const rows = tied("2026-11-15");
    expect(rows[0]).toMatchObject({
      ordered: 12, due: 8, delivered: 8, short: 0, stillToCome: 4,
      deliveredValuePaise: 84000, balancePaise: 36000, leftToDeliverPaise: 48000, toCollectOrPayBackPaise: -12000,
    });
  });

  it("a challan skipped: short 1 at year end", () => {
    const inv = subscription();
    deliver(inv, YEAR.filter((m) => m !== 8));
    const rows = tied("2027-03-31");
    expect(rows[0]).toMatchObject({ due: 12, delivered: 11, short: 1, stillToCome: 0, leftToDeliverPaise: 12000 });
    expect(rows[0]?.toCollectOrPayBackPaise).toBe(rows[0]!.balancePaise - 12000);
  });

  it("Review 1: a back-dated price row before a finalised challan leaves its frozen rate; the ledger still ties", () => {
    const inv = subscription();
    deliver(inv, [4, 5, 6, 7, 8, 9, 10]);
    today = "2026-11-15";
    addItemPrice(repo.db, "dhruv", { itemId: magA, pricePaise: 15000, effectiveFrom: "2026-08-15" });
    const rows = tied("2026-11-15");
    // Aug, Sep and Oct challans keep their frozen rates (the 1 Oct row still wins on 15 Nov, so 5 x 12000 is left).
    expect(rows[0]).toMatchObject({ deliveredValuePaise: 6 * 10000 + 12000, delivered: 7, leftToDeliverPaise: 5 * 12000 });
  });

  it("Review 2: a challan cancelled after a settlement brings the balance back and the ledger still ties", () => {
    const inv = subscription();
    const ids = deliver(inv, YEAR);
    today = "2027-04-02";
    const set = settleInvoice([{ invoiceLineId: inv.lineId, amountPaise: 12000 }], "2027-04-02");
    repo.finalizeInvoice(set);
    expect(tied("2027-04-02")[0]).toMatchObject({ settledPaise: 12000, balancePaise: 0, toCollectOrPayBackPaise: 0 });
    expect(subscriptionReconciliation(repo.db, { asOf: "2027-04-02", status: "SETTLED" })).toHaveLength(1);
    expect(subscriptionReconciliation(repo.db, { asOf: "2027-04-02", status: "OPEN" })).toHaveLength(0);
    today = "2027-04-10";
    repo.cancelChallan(ids[6] as string, "Wrong copies", "dhruv"); // the October challan, 12000
    const rows = tied("2027-04-10");
    // 12000 held, 12000 still to deliver (1 copy at 12000): nothing to collect, but one issue is short -> not "settled" by delivery.
    expect(rows[0]).toMatchObject({ delivered: 11, short: 1, deliveredValuePaise: 120000, settledPaise: 12000, balancePaise: 12000, leftToDeliverPaise: 12000, toCollectOrPayBackPaise: 0 });
  });

  it("Review 5: an item with no frequency - Due equals Delivered until the period ends, then Ordered", () => {
    const inv = subscription({ itemId: plain, to: "2026-09-30", issues: 6 });
    deliver(inv, [4, 5, 6]);
    today = "2026-07-15";
    const mid = tied("2026-07-15");
    expect(mid[0]).toMatchObject({ ordered: 6, due: 3, delivered: 3, short: 0, stillToCome: 3, leftToDeliverPaise: 3 * 10000 });
    today = "2026-10-01";
    const end = tied("2026-10-01");
    expect(end[0]).toMatchObject({ due: 6, delivered: 3, short: 3, stillToCome: 0 });
  });

  it("as-of between a challan's date and its cancel date: the challan still counts and the ledger ties", () => {
    const inv = subscription();
    const [oct] = deliver(inv, [10]);
    today = "2026-12-10";
    repo.cancelChallan(oct as string, "Returned", "dhruv");
    const before = tied("2026-11-15");
    expect(before[0]).toMatchObject({ delivered: 1, deliveredValuePaise: 12000, balancePaise: 108000 });
    const on = tied("2026-12-10");
    expect(on[0]).toMatchObject({ delivered: 0, deliveredValuePaise: 0, balancePaise: 120000 });
    expect(tied("2026-09-30")[0]).toMatchObject({ delivered: 0, balancePaise: 120000 });
  });

  it("as-of between a settling invoice's date and its cancel date: the settlement still counts and the ledger ties", () => {
    const inv = subscription();
    deliver(inv, YEAR);
    today = "2027-04-05";
    const set = settleInvoice([{ invoiceLineId: inv.lineId, amountPaise: 12000 }], "2027-04-05");
    repo.finalizeInvoice(set);
    today = "2027-04-20";
    repo.cancelInvoice(set);
    expect(tied("2027-04-04")[0]?.settledPaise).toBe(0);
    expect(tied("2027-04-10")[0]).toMatchObject({ settledPaise: 12000, balancePaise: 0 });
    expect(tied("2027-04-20")[0]).toMatchObject({ settledPaise: 0, balancePaise: -12000 });
  });

  it("a credit-note settlement lowers Settled, and cancelling it puts it back, on the right dates", () => {
    const inv = subscription();
    deliver(inv, YEAR);
    today = "2027-04-05";
    const note = randomUUID();
    repo.saveCreditNote({ id: note, invoiceId: inv.id, reason: "Price", status: "DRAFT", lines: [], subscriptionSettlements: [{ invoiceLineId: inv.lineId, amountPaise: 6000 }] } as never);
    repo.finalizeCreditNote(note);
    expect(tied("2027-04-05")[0]).toMatchObject({ settledPaise: -6000, balancePaise: -18000 });
    expect(tied("2027-04-04")[0]?.settledPaise).toBe(0);
    today = "2027-04-12";
    repo.cancelCreditNote(note);
    expect(tied("2027-04-08")[0]?.settledPaise).toBe(-6000);
    expect(tied("2027-04-12")[0]).toMatchObject({ settledPaise: 0, balancePaise: -12000 });
  });

  it("an invoice cancelled before any delivery drops out from its cancel date, and a draft never counts", () => {
    const inv = subscription();
    const draft = randomUUID();
    repo.saveDraft({
      id: draft, businessId: "b1", customerId: "c1", invoiceDate: "2026-04-01", paymentAccount: "RECEIVABLES", status: "DRAFT",
      subscriptionFrom: "2026-04-01", subscriptionTo: "2027-03-31", lines: [{ itemId: magA, description: "M", quantity: 1, unitPricePaise: 10000, copiesPerIssue: 1 }],
    } as never);
    expect(tied("2026-06-01")).toHaveLength(1);
    today = "2026-06-10";
    repo.cancelInvoice(inv.id);
    expect(tied("2026-06-05")).toHaveLength(1);
    expect(tied("2026-06-10")).toHaveLength(0);
    expect(unearnedLedgerBalance(repo.db, "2026-06-10")).toBe(0);
  });

  it("filters by customer and magazine, and a fresh database has no other Unearned Revenue source", () => {
    expect(unearnedLedgerBalance(repo.db, "2027-03-31")).toBe(0);
    subscription();
    subscription({ customerId: "c2" });
    subscription({ itemId: plain, issues: 4 });
    const all = tied("2026-04-01");
    expect(all).toHaveLength(3);
    expect(subscriptionReconciliation(repo.db, { asOf: "2026-04-01", customerId: "c2" })).toHaveLength(1);
    expect(subscriptionReconciliation(repo.db, { asOf: "2026-04-01", itemId: plain })).toHaveLength(1);
  });

  it("fix 1: a challan dated before its invoice gives a row from the challan's date (prepaid 0 until the invoice posts)", () => {
    const inv = subscription({ invoiceDate: "2026-04-15" });
    today = "2026-04-16";
    const c = repo.createChallan({ businessId: "b1", customerId: "c1", invoiceId: inv.id, challanDate: "2026-04-01", lines: [{ invoiceLineId: inv.lineId, copies: 1 }] }, "dhruv");
    repo.finalizeChallan(c.id, "dhruv", { confirmBackdatedMonth: true } as never);
    expect(tied("2026-03-31")).toHaveLength(0);
    const early = tied("2026-04-10");
    expect(early).toHaveLength(1);
    expect(early[0]).toMatchObject({ prepaidPaise: 0, deliveredValuePaise: 10000, delivered: 1, balancePaise: -10000 });
    expect(tied("2026-04-20")[0]).toMatchObject({ prepaidPaise: 120000, deliveredValuePaise: 10000, balancePaise: 110000 });
  });

  it("fix 1b: with both businesses populated, the business-filtered tie holds on every date", () => {
    const a = subscription({ invoiceDate: "2026-04-15" });
    today = "2026-04-16";
    const c = repo.createChallan({ businessId: "b1", customerId: "c1", invoiceId: a.id, challanDate: "2026-04-01", lines: [{ invoiceLineId: a.lineId, copies: 1 }] }, "dhruv");
    repo.finalizeChallan(c.id, "dhruv", { confirmBackdatedMonth: true } as never);
    today = "2026-04-01";
    const b = subscription({ businessId: "b2", customerId: "c2", invoiceDate: "2026-04-05" });
    expect(b.id).toBeTruthy();
    for (const asOf of ["2026-04-03", "2026-04-10", "2026-04-20"]) {
      const all = tied(asOf);
      const one = tied(asOf, "b1");
      const two = tied(asOf, "b2");
      expect(one.length + two.length).toBe(all.length);
    }
    expect(tied("2026-04-10", "b1")[0]).toMatchObject({ prepaidPaise: 0, balancePaise: -10000 });
    expect(tied("2026-04-10", "b2")[0]).toMatchObject({ prepaidPaise: 120000, balancePaise: 120000 });
  });

  it("S55-9 C1: an opening balance on Unearned Revenue shows as one 'Not linked to a subscription' row and the report ties", () => {
    repo.saveOpeningBalances({
      id: "ob-1", businessId: "b1", asAt: "2026-04-01",
      lines: [{ account: "CASH", debitPaise: 50000, creditPaise: 0 }, { account: "UNEARNED_REVENUE", debitPaise: 0, creditPaise: 50000 }],
    });
    const rows = tied("2026-04-01");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ unlinked: true, customerName: "Not linked to a subscription", balancePaise: 50000, invoiceLineId: null, invoiceId: null });
    expect(subscriptionReconciliation(repo.db, { asOf: "2026-04-01", status: "OPEN" })).toHaveLength(1);
    expect(subscriptionReconciliation(repo.db, { asOf: "2026-04-01", status: "SETTLED" })).toHaveLength(0);
    expect(tied("2026-03-31")).toHaveLength(0); // before the opening date: nothing
  });

  it("S55-9 C1: a receipt voucher to Unearned Revenue, plus a normal subscription: one extra row, tie on several dates and filters", () => {
    today = "2026-03-31";
    repo.saveOpeningBalances({
      id: "ob-2", businessId: "b1", asAt: "2026-03-31",
      lines: [{ account: "CASH", debitPaise: 3000, creditPaise: 0 }, { account: "UNEARNED_REVENUE", debitPaise: 0, creditPaise: 3000 }],
    });
    today = "2026-04-01";
    const inv = subscription();
    deliver(inv, [4, 5, 6]);
    today = "2026-06-20";
    createVoucher(repo.db, { kind: "RECEIPT", businessId: "b1", date: "2026-06-20", moneyAccount: "CASH", lines: [{ account: "UNEARNED_REVENUE", amountPaise: 7000 }] });
    for (const asOf of ["2026-04-01", "2026-06-19", "2026-06-20", "2026-12-01"]) {
      const rows = tied(asOf);
      expect(rows.filter((r) => r.unlinked)).toHaveLength(1);
      tied(asOf, "b1");
      expect(tied(asOf, "b2")).toHaveLength(0);
    }
    // The row belongs to no customer or magazine: a customer or item filter hides it.
    expect(subscriptionReconciliation(repo.db, { asOf: "2026-06-20", customerId: "c1" }).some((r) => r.unlinked)).toBe(false);
    expect(subscriptionReconciliation(repo.db, { asOf: "2026-06-20", itemId: magA }).some((r) => r.unlinked)).toBe(false);
    // Opening balance and voucher together: still one row for the business, summed.
    expect(tied("2026-06-20").filter((r) => r.unlinked)).toHaveLength(1);
    expect(tied("2026-06-20").find((r) => r.unlinked)?.balancePaise).toBe(10000);
  });

  it("S55-9 C1: a business with its own unlinked postings gets its own row", () => {
    createVoucher(repo.db, { kind: "RECEIPT", businessId: "b1", date: "2026-04-01", moneyAccount: "CASH", lines: [{ account: "UNEARNED_REVENUE", amountPaise: 100 }] });
    createVoucher(repo.db, { kind: "RECEIPT", businessId: "b2", date: "2026-04-01", moneyAccount: "CASH", lines: [{ account: "UNEARNED_REVENUE", amountPaise: 200 }] });
    expect(tied("2026-04-01").filter((r) => r.unlinked).map((r) => r.balancePaise).sort()).toEqual([100, 200]);
    expect(tied("2026-04-01", "b2").filter((r) => r.unlinked).map((r) => r.balancePaise)).toEqual([200]);
  });

  it("I2: quarterly line, 3 of 4 delivered, period over: still Open (an issue is undelivered), not Settled", () => {
    const q = repo.createItem({ companyId: "co", name: "Quarterly", unit: "copy", sellingPricePaise: 10000, issueFrequency: "QUARTERLY" });
    addItemPrice(repo.db, "dhruv", { itemId: q, pricePaise: 10000, effectiveFrom: "2026-04-01" });
    const inv = subscription({ itemId: q, to: "2027-03-31", issues: 4 });
    for (const date of ["2026-04-01", "2026-07-01", "2026-10-01"]) {
      today = date;
      const c = repo.createChallan({ businessId: "b1", customerId: "c1", invoiceId: inv.id, challanDate: date, lines: [{ invoiceLineId: inv.lineId, copies: 1 }] }, "dhruv");
      repo.finalizeChallan(c.id, "dhruv");
    }
    today = "2027-04-05";
    const rows = tied("2027-04-05");
    expect(rows[0]).toMatchObject({ ordered: 4, delivered: 3, stillToCome: 0, short: 1 });
    expect(subscriptionReconciliation(repo.db, { asOf: "2027-04-05", status: "OPEN" })).toHaveLength(1);
    expect(subscriptionReconciliation(repo.db, { asOf: "2027-04-05", status: "SETTLED" })).toHaveLength(0);
  });
});
