import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { AccountingRepository, RepositoryValidationError } from "../database/repository.js";
import { createEntryDocumentResolver } from "../database/journal-document.js";
import { addItemPrice, removeItemPrice } from "./item-prices.js";

const NOW = "2026-04-01T00:00:00.000Z";
let today = "2026-04-01";
let repo: AccountingRepository;
let magA: string;

beforeEach(() => {
  today = "2026-04-01";
  repo = new AccountingRepository(":memory:", { today: () => today });
  repo.db.exec(`
    INSERT INTO companies (id, name, created_at) VALUES ('co', 'Sunrise', '${NOW}');
    INSERT INTO businesses (id, company_id, name, created_at) VALUES ('b1', 'co', 'Sunrise Books', '${NOW}');
    INSERT INTO customers (id, company_id, name, created_at) VALUES ('c1', 'co', 'Sunrise School', '${NOW}');
    INSERT INTO customers (id, company_id, name, created_at) VALUES ('c2', 'co', 'Other School', '${NOW}');
  `);
  magA = repo.createItem({ companyId: "co", name: "Magazine A", unit: "copy", sellingPricePaise: 10000, issueFrequency: "MONTHLY" });
  addItemPrice(repo.db, "dhruv", { itemId: magA, pricePaise: 10000, effectiveFrom: "2026-04-01" });
  addItemPrice(repo.db, "dhruv", { itemId: magA, pricePaise: 12000, effectiveFrom: "2026-10-01" });
});

/** A finalised subscription invoice for one magazine, 1 copy, Apr 2026 - Mar 2027, at the 1 April price. */
function subscription(itemId = magA, customerId = "c1"): { id: string; lineId: number } {
  const id = randomUUID();
  repo.saveDraft({
    id, businessId: "b1", customerId, invoiceDate: "2026-04-01", paymentAccount: "RECEIVABLES", status: "DRAFT",
    subscriptionFrom: "2026-04-01", subscriptionTo: "2027-03-31",
    lines: [{ itemId, description: "Magazine", quantity: 1, unitPricePaise: 10000, copiesPerIssue: 1 }],
  } as never);
  repo.finalizeInvoice(id);
  const line = repo.db.prepare("SELECT id FROM invoice_lines WHERE invoice_id = ?").get(id) as { id: number };
  return { id, lineId: line.id };
}

function net(account: string): number {
  const row = repo.db.prepare("SELECT COALESCE(SUM(credit_paise - debit_paise), 0) AS n FROM journal_lines WHERE account = ?").get(account) as { n: number };
  return row.n;
}
const journalCount = (): number => (repo.db.prepare("SELECT COUNT(*) AS n FROM journal_entries").get() as { n: number }).n;

function challan(inv: { id: string }, date: string, over: { customerId?: string; copies?: number; lineId?: number } = {}) {
  return repo.createChallan({
    businessId: "b1", customerId: over.customerId ?? "c1", invoiceId: inv.id, challanDate: date,
    ...(over.copies === undefined ? {} : { lines: [{ invoiceLineId: over.lineId as number, copies: over.copies }] }),
  }, "dhruv");
}

function deliverMonth(inv: { id: string }, month: number): string {
  const date = `${month >= 4 ? 2026 : 2027}-${String(month).padStart(2, "0")}-01`;
  today = date;
  const c = challan(inv, date);
  repo.finalizeChallan(c.id, "dhruv");
  return c.id;
}

describe("challans", () => {
  it("twelve monthly challans move 132000 to Sales and leave 12000 in Unearned Revenue", () => {
    const inv = subscription();
    expect(net("UNEARNED_REVENUE")).toBe(120000);
    for (const m of [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]) deliverMonth(inv, m);
    expect(net("SALES")).toBe(132000);
    expect(net("UNEARNED_REVENUE")).toBe(-12000);
    const october = repo.listChallans({ invoiceId: inv.id }).find((c) => c.challanDate === "2026-10-01");
    expect(october?.lines[0]).toMatchObject({ ratePaise: 12000, amountPaise: 12000, copies: 1 });
    expect(repo.listChallans({ invoiceId: inv.id }).every((c) => c.status === "FINALIZED")).toBe(true);
  });

  it("numbers CH-001/26-27, CH-002/26-27 at create and defaults copies to the line's copies per issue", () => {
    const inv = subscription();
    const a = challan(inv, "2026-04-01");
    const b = challan(inv, "2026-05-01");
    expect([a.number, b.number]).toEqual(["CH-001/26-27", "CH-002/26-27"]);
    expect(a.status).toBe("DRAFT");
    expect(a.lines[0]).toMatchObject({ copies: 1, invoiceLineId: inv.lineId });
    expect(journalCount()).toBe(1);
  });

  it("refuses a 13th copy, naming the magazine", () => {
    const inv = subscription();
    for (const m of [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]) deliverMonth(inv, m);
    const extra = challan(inv, "2027-03-31");
    expect(() => repo.finalizeChallan(extra.id, "dhruv")).toThrow(/Magazine A/);
    expect(repo.getChallan(extra.id).status).toBe("DRAFT");
    expect(net("SALES")).toBe(132000);
  });

  it("refuses a challan for another customer or a draft invoice", () => {
    const inv = subscription();
    expect(() => challan(inv, "2026-04-01", { customerId: "c2" })).toThrow(RepositoryValidationError);
    const draft = randomUUID();
    repo.saveDraft({
      id: draft, businessId: "b1", customerId: "c1", invoiceDate: "2026-04-01", paymentAccount: "RECEIVABLES", status: "DRAFT",
      subscriptionFrom: "2026-04-01", subscriptionTo: "2027-03-31",
      lines: [{ itemId: magA, description: "Magazine", quantity: 1, unitPricePaise: 10000, copiesPerIssue: 1 }],
    } as never);
    expect(() => challan({ id: draft }, "2026-04-01")).toThrow(/finalised invoice/);
  });

  it("edits a draft; a finalised challan cannot be edited", () => {
    const inv = subscription();
    const c = challan(inv, "2026-04-01");
    const edited = repo.updateChallan(c.id, { challanDate: "2026-04-15", notes: "hand delivered", lines: [{ invoiceLineId: inv.lineId, copies: 2 }] }, "dhruv");
    expect(edited).toMatchObject({ challanDate: "2026-04-15", notes: "hand delivered", number: "CH-001/26-27" });
    expect(edited.lines[0]?.copies).toBe(2);
    repo.finalizeChallan(c.id, "dhruv");
    expect(() => repo.updateChallan(c.id, { notes: "x" }, "dhruv")).toThrow(/draft/);
  });

  it("refuses a challan in a locked financial year and posts nothing", () => {
    const inv = subscription();
    const yearId = repo.createFinancialYear({ businessId: "b1", startsOn: "2026-04-01", endsOn: "2027-03-31" });
    repo.setFinancialYearLocked(yearId, true);
    const c = challan(inv, "2026-04-01");
    const before = journalCount();
    expect(() => repo.finalizeChallan(c.id, "dhruv")).toThrow(RepositoryValidationError);
    expect(journalCount()).toBe(before);
    expect(repo.getChallan(c.id).status).toBe("DRAFT");
  });

  it("asks to confirm a back-dated month, then posts", () => {
    const inv = subscription();
    const c = challan(inv, "2026-04-01");
    today = "2026-06-10";
    expect(() => repo.finalizeChallan(c.id, "dhruv")).toThrow(/month that has already passed/);
    repo.finalizeChallan(c.id, "dhruv", { confirmBackdatedMonth: true });
    expect(net("SALES")).toBe(10000);
  });

  it("I4: a challan dated on or before the opening date asks for the same confirm as other documents, then posts once", () => {
    const inv = subscription();
    const c = challan(inv, "2026-04-01");
    repo.saveOpeningBalances({
      id: "ob-1", businessId: "b1", asAt: "2026-04-01", confirmOpeningOverlap: true,
      lines: [{ account: "CASH", debitPaise: 1000, creditPaise: 0 }, { account: "CAPITAL", debitPaise: 0, creditPaise: 1000 }],
    });
    const before = journalCount();
    expect(() => repo.finalizeChallan(c.id, "dhruv")).toThrow(/on or before your opening date/);
    expect(journalCount()).toBe(before);
    expect(repo.getChallan(c.id).status).toBe("DRAFT");
    repo.finalizeChallan(c.id, "dhruv", { confirmBeforeOpening: true });
    expect(net("SALES")).toBe(10000);
  });

  it("a stock-tracked magazine takes copies out FIFO and posts COGS / INVENTORY with the revenue", () => {
    const tracked = repo.createItem({ companyId: "co", name: "Tracked Mag", unit: "copy", sellingPricePaise: 10000, issueFrequency: "MONTHLY", trackStock: true });
    repo.addStockMovement({ itemId: tracked, movementType: "OPENING", quantity: 2, unitCostPaise: 3000, businessId: "b1", occurredOn: "2026-04-01" });
    const inv = subscription(tracked);
    const c = challan(inv, "2026-04-01");
    repo.finalizeChallan(c.id, "dhruv");
    expect(net("SALES")).toBe(10000);
    expect(net("COGS")).toBe(-3000);
    expect(repo.db.prepare("SELECT account, debit_paise, credit_paise FROM journal_lines WHERE journal_entry_id = ? ORDER BY id").all(`je-challan-inventory-${c.id}`))
      .toEqual([{ account: "COGS", debit_paise: 3000, credit_paise: 0 }, { account: "INVENTORY", debit_paise: 0, credit_paise: 3000 }]);
    const moves = repo.db.prepare("SELECT movement_type, quantity_delta, source_id FROM stock_movements WHERE source_id = ?").all(c.id);
    expect(moves).toEqual([{ movement_type: "SALE", quantity_delta: -1, source_id: c.id }]);
    expect(repo.getStockMovementReport({ itemId: tracked }).some((r) => r.sourceId === c.id)).toBe(true);
  });

  it("out of stock refuses and nothing is posted", () => {
    const tracked = repo.createItem({ companyId: "co", name: "Tracked Mag", unit: "copy", sellingPricePaise: 10000, issueFrequency: "MONTHLY", trackStock: true });
    const inv = subscription(tracked);
    const c = challan(inv, "2026-04-01");
    const before = journalCount();
    expect(() => repo.finalizeChallan(c.id, "dhruv")).toThrow(/Insufficient stock/);
    expect(journalCount()).toBe(before);
    expect(repo.db.prepare("SELECT COUNT(*) AS n FROM stock_movements WHERE source_id = ?").get(c.id)).toEqual({ n: 0 });
    expect(repo.getChallan(c.id).status).toBe("DRAFT");
  });

  it("cancel reverses the revenue and the stock, dated today, with a reason", () => {
    const tracked = repo.createItem({ companyId: "co", name: "Tracked Mag", unit: "copy", sellingPricePaise: 10000, issueFrequency: "MONTHLY", trackStock: true });
    repo.addStockMovement({ itemId: tracked, movementType: "OPENING", quantity: 2, unitCostPaise: 3000, businessId: "b1", occurredOn: "2026-04-01" });
    const inv = subscription(tracked);
    const c = challan(inv, "2026-04-01");
    repo.finalizeChallan(c.id, "dhruv");
    today = "2026-05-20";
    expect(() => repo.cancelChallan(c.id, "  ", "dhruv")).toThrow(/reason/i);
    const cancelled = repo.cancelChallan(c.id, "Sent to the wrong school", "dhruv");
    expect(cancelled).toMatchObject({ status: "CANCELLED", cancelReason: "Sent to the wrong school", cancelledOn: "2026-05-20" });
    expect(net("SALES")).toBe(0);
    expect(net("UNEARNED_REVENUE")).toBe(120000);
    expect(net("COGS")).toBe(0);
    const reversal = repo.db.prepare("SELECT entry_date, source_type FROM journal_entries WHERE id = ?").get(`je-challan-${c.id}-reversal`);
    expect(reversal).toEqual({ entry_date: "2026-05-20", source_type: "CHALLAN" });
    expect(repo.db.prepare("SELECT COALESCE(SUM(quantity_delta), 0) AS n FROM stock_movements WHERE source_id = ?").get(c.id)).toEqual({ n: 0 });
    expect(() => repo.cancelChallan(c.id, "again", "dhruv")).toThrow(/finalised/);
    // the freed copy can be delivered again
    const again = challan(inv, "2026-05-20");
    repo.finalizeChallan(again.id, "dhruv");
    expect(net("SALES")).toBe(10000);
  });

  it("a ledger row of a challan opens the challan", () => {
    const inv = subscription();
    const id = deliverMonth(inv, 4);
    const resolve = createEntryDocumentResolver(repo.db);
    const doc = resolve(`je-challan-${id}`, "CHALLAN", id);
    expect(doc).toMatchObject({ documentType: "CHALLAN", documentId: id, documentNumber: "CH-001/26-27", openType: "CHALLAN", openId: id });
  });

  it("writes plain audit events for create, finalise and cancel", () => {
    const inv = subscription();
    const c = challan(inv, "2026-04-01");
    repo.finalizeChallan(c.id, "dhruv");
    repo.cancelChallan(c.id, "Mistake", "dhruv");
    const actions = (repo.db.prepare("SELECT action FROM audit_events WHERE entity_id = ? ORDER BY id").all(c.id) as Array<{ action: string }>).map((r) => r.action);
    expect(actions).toEqual(["challan.created", "challan.finalized", "challan.cancelled"]);
  });
});

describe("tests deferred from earlier tasks", () => {
  it("removeItemPrice is refused after a real finalised challan", () => {
    const inv = subscription();
    deliverMonth(inv, 10);
    const row = repo.db.prepare("SELECT id FROM item_prices WHERE item_id = ? AND effective_from = '2026-10-01'").get(magA) as { id: string };
    expect(() => removeItemPrice(repo.db, "dhruv", row.id)).toThrow(/already final/);
  });

  it("cancelInvoice of a subscription invoice is refused while a challan is final, allowed after it is cancelled", () => {
    const inv = subscription();
    const c = challan(inv, "2026-04-01");
    repo.finalizeChallan(c.id, "dhruv");
    const number = repo.getChallan(c.id).number;
    expect(() => repo.cancelInvoice(inv.id)).toThrow(new RegExp(number.replace("/", "\\/")));
    repo.cancelChallan(c.id, "Mistake", "dhruv");
    repo.cancelInvoice(inv.id);
    expect(repo.getInvoice(inv.id).status).toBe("CANCELLED");
    expect(net("UNEARNED_REVENUE")).toBe(0);
  });
});
