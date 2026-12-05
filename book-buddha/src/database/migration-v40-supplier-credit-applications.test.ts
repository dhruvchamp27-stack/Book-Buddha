import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrations, runMigrations } from "./migrations.js";
import { applyOpeningSupplierCreditApplicationsSchema } from "./opening-supplier-credit-applications-schema.js";

/** v40 (S23-1): an opening supplier credit used on a later purchase bill. Additive: one table, nothing else touched. */
const at = (version: number) => migrations.filter((m) => m.version <= version);

let db: Database.Database;
beforeEach(() => { db = new Database(":memory:"); });
afterEach(() => db.close());

const tables = (): string[] =>
  (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as Array<{ name: string }>).map((r) => r.name);
const sql = (name: string): string =>
  (db.prepare("SELECT sql FROM sqlite_master WHERE name = ?").get(name) as { sql: string }).sql;

describe("v40 opening supplier credit applications", () => {
  it("is absent at v39 and creates the table at v40", () => {
    runMigrations(db, at(39));
    expect(tables()).not.toContain("opening_supplier_credit_applications");
    expect(runMigrations(db, at(40))).toEqual([40]);
    expect(tables()).toContain("opening_supplier_credit_applications");
  });

  it("re-running is a no-op", () => {
    runMigrations(db, at(40));
    const before = db.prepare("SELECT type, name, sql FROM sqlite_master ORDER BY type, name").all();
    applyOpeningSupplierCreditApplicationsSchema(db);
    expect(db.prepare("SELECT type, name, sql FROM sqlite_master ORDER BY type, name").all()).toEqual(before);
    expect(runMigrations(db, at(40))).toEqual([]);
  });

  it("leaves the existing opening-credit and purchasing tables untouched", () => {
    runMigrations(db, at(39));
    const existing = ["opening_supplier_credits", "opening_supplier_credit_receipts", "opening_customer_credit_applications", "purchase_bills", "journal_entries"];
    const before = existing.map(sql);
    runMigrations(db, at(40));
    expect(existing.map(sql)).toEqual(before);
  });

  it("enforces a positive amount and the reversed_on / reversal_entry_id pairing", () => {
    runMigrations(db, at(40));
    const ddl = sql("opening_supplier_credit_applications");
    expect(ddl).toContain("CHECK(amount_paise > 0)");
    expect(ddl).toContain("CHECK ((reversed_on IS NULL) = (reversal_entry_id IS NULL))");
  });
});
