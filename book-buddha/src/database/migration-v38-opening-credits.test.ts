import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrations, runMigrations } from "./migrations.js";
import { applyOpeningCreditsSchema } from "./opening-credits-schema.js";

/** v38 (FIX-3c, S21-2(5)): opening customer / supplier CREDIT balances and their refunds / receipts. */
const at = (version: number) => migrations.filter((m) => m.version <= version);
const NEW_TABLES = [
  "opening_customer_credits",
  "opening_customer_credit_refunds",
  "opening_supplier_credits",
  "opening_supplier_credit_receipts",
];

let db: Database.Database;
beforeEach(() => { db = new Database(":memory:"); });
afterEach(() => db.close());

const tables = (): string[] =>
  (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as Array<{ name: string }>).map((r) => r.name);
const sql = (name: string): string =>
  (db.prepare("SELECT sql FROM sqlite_master WHERE name = ?").get(name) as { sql: string }).sql;

describe("v38 opening credits", () => {
  it("is absent at v37 and creates the four tables at v38", () => {
    runMigrations(db, at(37));
    for (const t of NEW_TABLES) expect(tables()).not.toContain(t);
    expect(runMigrations(db, at(38))).toEqual([38]);
    for (const t of NEW_TABLES) expect(tables()).toContain(t);
  });

  it("re-running is a no-op", () => {
    runMigrations(db, at(38));
    const before = db.prepare("SELECT type, name, sql FROM sqlite_master ORDER BY type, name").all();
    applyOpeningCreditsSchema(db);
    expect(db.prepare("SELECT type, name, sql FROM sqlite_master ORDER BY type, name").all()).toEqual(before);
    expect(runMigrations(db, at(38))).toEqual([]);
  });

  it("leaves the existing opening tables untouched", () => {
    runMigrations(db, at(37));
    const existing = ["opening_customer_balances", "opening_supplier_balances", "opening_balance_receipts", "opening_balance_settlements"];
    const before = existing.map(sql);
    runMigrations(db, at(38));
    expect(existing.map(sql)).toEqual(before);
  });

  it("refuses a zero or negative amount on every table (CHECK amount_paise > 0)", () => {
    runMigrations(db, at(38));
    for (const t of NEW_TABLES) expect(sql(t)).toContain("CHECK(amount_paise > 0)");
  });
});
