import { beforeEach, describe, expect, it } from "vitest";
import { AccountingRepository, RepositoryValidationError } from "../database/repository.js";
import { addItemPrice, listItemPrices, priceOn, removeItemPrice } from "./item-prices.js";

const NOW = "2026-01-01T00:00:00.000Z";
let today = "2026-12-14";
let repo: AccountingRepository;
let itemId: string;

beforeEach(() => {
  today = "2026-12-14";
  repo = new AccountingRepository(":memory:", { today: () => today });
  const db = repo.db;
  db.exec(`
    INSERT INTO companies (id, name, created_at) VALUES ('co', 'Co', '${NOW}');
    INSERT INTO businesses (id, company_id, name, created_at) VALUES ('b1', 'co', 'B', '${NOW}');
    INSERT INTO customers (id, company_id, name, created_at) VALUES ('c1', 'co', 'Cust', '${NOW}');
  `);
  itemId = repo.createItem({ companyId: "co", name: "Mag", unit: "copy", sellingPricePaise: 9000 });
});

function finalisedChallan(date: string, status = "FINALIZED"): void {
  const db = repo.db;
  db.exec(`
    INSERT INTO invoices (id, business_id, customer_id, number, payment_account, status, created_at)
      VALUES ('inv1', 'b1', 'c1', 'INV-1', 'RECEIVABLES', 'FINALIZED', '${NOW}');
    INSERT INTO invoice_lines (invoice_id, item_id, description, quantity, unit_price_paise)
      VALUES ('inv1', '${itemId}', 'Mag', 2, 10000);
  `);
  const lineId = (db.prepare("SELECT id FROM invoice_lines LIMIT 1").get() as { id: number }).id;
  db.exec(`
    INSERT INTO challans (id, company_id, business_id, customer_id, invoice_id, number, challan_date, status, created_at)
      VALUES ('ch1', 'co', 'b1', 'c1', 'inv1', 'CH-001/26-27', '${date}', '${status}', '${NOW}');
    INSERT INTO challan_lines (id, challan_id, invoice_line_id, item_id, copies, rate_paise, amount_paise)
      VALUES ('cl1', 'ch1', ${lineId}, '${itemId}', 1, 10000, 10000);
  `);
}

describe("item dated price list", () => {
  it("priceOn picks the latest row on or before the date, else the item's selling price, else 0", () => {
    expect(priceOn(repo.db, itemId, "2026-05-01")).toBe(9000);
    addItemPrice(repo.db, "dhruv", { itemId, pricePaise: 10000, effectiveFrom: "2026-04-01" });
    addItemPrice(repo.db, "dhruv", { itemId, pricePaise: 12000, effectiveFrom: "2026-10-01" });
    expect(priceOn(repo.db, itemId, "2026-03-31")).toBe(9000);
    expect(priceOn(repo.db, itemId, "2026-04-01")).toBe(10000);
    expect(priceOn(repo.db, itemId, "2026-09-30")).toBe(10000);
    expect(priceOn(repo.db, itemId, "2026-10-01")).toBe(12000);
    const bare = repo.createItem({ companyId: "co", name: "Bare", unit: "copy" });
    expect(priceOn(repo.db, bare, "2026-10-01")).toBe(0);
  });

  it("keeps three changes in a year, newest first", () => {
    addItemPrice(repo.db, "dhruv", { itemId, pricePaise: 10000, effectiveFrom: "2026-04-01" });
    addItemPrice(repo.db, "dhruv", { itemId, pricePaise: 12000, effectiveFrom: "2026-10-01" });
    addItemPrice(repo.db, "dhruv", { itemId, pricePaise: 11000, effectiveFrom: "2026-07-01" });
    const rows = listItemPrices(repo.db, itemId);
    expect(rows.map((r) => [r.effectiveFrom, r.pricePaise])).toEqual([
      ["2026-10-01", 12000], ["2026-07-01", 11000], ["2026-04-01", 10000],
    ]);
  });

  it("refuses a duplicate date, a bad date, a negative or fractional price, and an unknown item", () => {
    addItemPrice(repo.db, "dhruv", { itemId, pricePaise: 10000, effectiveFrom: "2026-04-01" });
    expect(() => addItemPrice(repo.db, "dhruv", { itemId, pricePaise: 11000, effectiveFrom: "2026-04-01" })).toThrow(RepositoryValidationError);
    expect(() => addItemPrice(repo.db, "dhruv", { itemId, pricePaise: 11000, effectiveFrom: "2026-13-01" })).toThrow(/date/i);
    expect(() => addItemPrice(repo.db, "dhruv", { itemId, pricePaise: -1, effectiveFrom: "2026-05-01" })).toThrow(/price/i);
    expect(() => addItemPrice(repo.db, "dhruv", { itemId, pricePaise: 10.5, effectiveFrom: "2026-05-01" })).toThrow(/price/i);
    expect(() => addItemPrice(repo.db, "dhruv", { itemId: "nope", pricePaise: 100, effectiveFrom: "2026-05-01" })).toThrow(/not found/i);
  });

  it("addItemPrice reports how many finalised challans the new price date freezes out", () => {
    finalisedChallan("2026-11-15");
    expect(addItemPrice(repo.db, "dhruv", { itemId, pricePaise: 12000, effectiveFrom: "2026-10-01" }).frozenChallans).toBe(1);
    expect(addItemPrice(repo.db, "dhruv", { itemId, pricePaise: 13000, effectiveFrom: "2026-12-01" }).frozenChallans).toBe(0);
  });

  it("a cancelled or draft challan is not counted or blocking", () => {
    finalisedChallan("2026-11-15", "CANCELLED");
    const { id, frozenChallans } = addItemPrice(repo.db, "dhruv", { itemId, pricePaise: 12000, effectiveFrom: "2026-10-01" });
    expect(frozenChallans).toBe(0);
    expect(() => removeItemPrice(repo.db, "dhruv", id)).not.toThrow();
    expect(listItemPrices(repo.db, itemId)).toHaveLength(0);
  });

  it("remove is refused once a finalised challan is dated on or after the row's date; fine otherwise", () => {
    const old = addItemPrice(repo.db, "dhruv", { itemId, pricePaise: 10000, effectiveFrom: "2026-04-01" }).id;
    const later = addItemPrice(repo.db, "dhruv", { itemId, pricePaise: 12000, effectiveFrom: "2026-12-01" }).id;
    finalisedChallan("2026-11-15");
    expect(() => removeItemPrice(repo.db, "dhruv", old)).toThrow(RepositoryValidationError);
    removeItemPrice(repo.db, "dhruv", later);
    expect(listItemPrices(repo.db, itemId).map((r) => r.id)).toEqual([old]);
    expect(() => removeItemPrice(repo.db, "dhruv", "missing")).toThrow(/not found/i);
  });

  it("writes audit rows on the hash chain with the actor", () => {
    const { id } = addItemPrice(repo.db, "dhruv", { itemId, pricePaise: 10000, effectiveFrom: "2026-04-01" });
    removeItemPrice(repo.db, "meera", id);
    const rows = repo.db.prepare("SELECT action, actor_id FROM audit_events WHERE action LIKE 'item.price_%' ORDER BY id").all();
    expect(rows).toEqual([
      { action: "item.price_added", actor_id: "dhruv" },
      { action: "item.price_removed", actor_id: "meera" },
    ]);
    expect(repo.verifyAuditChain().ok).toBe(true);
  });
});

describe("item issue frequency and repository wiring", () => {
  it("round-trips frequency on create, update and clear; refuses an unknown value", () => {
    const a = repo.createItem({ companyId: "co", name: "Weekly", unit: "copy", issueFrequency: "WEEKLY" });
    expect(repo.getItem(a).issueFrequency).toBe("WEEKLY");
    expect(repo.getItem(itemId).issueFrequency).toBeNull();
    repo.updateItem(a, { issueFrequency: "MONTHLY" });
    expect(repo.getItem(a).issueFrequency).toBe("MONTHLY");
    repo.updateItem(a, { issueFrequency: null });
    expect(repo.getItem(a).issueFrequency).toBeNull();
    expect(() => repo.updateItem(a, { issueFrequency: "DAILY" as never })).toThrow(RepositoryValidationError);
    expect(() => repo.createItem({ companyId: "co", name: "X", unit: "copy", issueFrequency: "DAILY" as never })).toThrow(RepositoryValidationError);
  });

  it("item read carries currentPricePaise from the stored today", () => {
    repo.addItemPrice({ itemId, pricePaise: 10000, effectiveFrom: "2026-04-01" }, "dhruv");
    repo.addItemPrice({ itemId, pricePaise: 12000, effectiveFrom: "2026-10-01" }, "dhruv");
    expect(repo.getItem(itemId).currentPricePaise).toBe(12000);
    today = "2026-09-30";
    expect(repo.getItem(itemId).currentPricePaise).toBe(10000);
    today = "2026-03-01";
    expect(repo.getItem(itemId).currentPricePaise).toBe(9000);
    expect(repo.listItemPrices(itemId)).toHaveLength(2);
  });
});
