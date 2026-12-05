import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrations, runMigrations } from "./migrations.js";
import { applyMasterStatusSchema } from "./master-status-schema.js";
import { applyAppSettingsSchema } from "./app-settings-schema.js";

/**
 * v35 (R14: fairs.active) and v36 (N2 app_settings, N4 cancellation_reason) over a database that
 * already holds rows, so the defaults are proven on existing data, not only on empty tables.
 */
const at = (version: number) => migrations.filter((m) => m.version <= version);
const NOW = "2025-10-01T00:00:00.000Z";

let db: Database.Database;
beforeEach(() => {
  db = new Database(":memory:");
});
afterEach(() => db.close());

function seedRows(): void {
  db.pragma("foreign_keys = OFF"); // raw rows with no parents; only the columns matter here
  db.prepare("INSERT INTO fairs (id, company_id, host_customer_id, name, created_at) VALUES ('f1', 'co1', 'c1', 'Pune Book Fair', ?)").run(NOW);
  db.prepare(`INSERT INTO purchase_bills (id, business_id, supplier_id, number, bill_date, payment_account, status, created_at)
              VALUES ('b1', 'bz1', 's1', 'S-1', '2025-10-02', 'PAYABLES', 'CANCELLED', ?)`).run(NOW);
  db.prepare(`INSERT INTO expenses (id, business_id, number, expense_date, description, amount_paise, payment_account, status, created_at)
              VALUES ('e1', 'bz1', 'E-1', '2025-10-02', 'Taxi', 1000, 'CASH', 'FINALIZED', ?)`).run(NOW);
}

const columns = (table: string) => (db.pragma(`table_info(${table})`) as Array<{ name: string }>).map((c) => c.name);

describe("v35 master status", () => {
  it("adds fairs.active, every existing fair reads Active, only 0/1 allowed, and a second run is a no-op", () => {
    runMigrations(db, at(34));
    seedRows();
    applyMasterStatusSchema(db);
    expect(db.prepare("SELECT active FROM fairs WHERE id = 'f1'").get()).toEqual({ active: 1 });
    expect(() => db.prepare("UPDATE fairs SET active = 0 WHERE id = 'f1'").run()).not.toThrow();
    expect(() => db.prepare("UPDATE fairs SET active = 2 WHERE id = 'f1'").run()).toThrow(/CHECK constraint failed/);
    const sqlBefore = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'fairs'").get();
    applyMasterStatusSchema(db);
    expect(db.prepare("SELECT sql FROM sqlite_master WHERE name = 'fairs'").get()).toEqual(sqlBefore);
    for (const t of ["customers", "suppliers", "items", "chart_accounts", "fairs"]) expect(columns(t)).toContain("active");
  });
});

describe("v36 app settings and cancel reasons", () => {
  it("creates app_settings, adds a NULL cancellation_reason to bills and expenses, and is idempotent", () => {
    runMigrations(db, at(34));
    seedRows();
    applyAppSettingsSchema(db);
    expect(db.prepare("SELECT cancellation_reason AS r FROM purchase_bills").get()).toEqual({ r: null });
    expect(db.prepare("SELECT cancellation_reason AS r FROM expenses").get()).toEqual({ r: null });
    db.prepare("INSERT INTO app_settings (key, value, updated_at) VALUES ('today_override', '2025-10-15', ?)").run(NOW);
    expect(() => db.prepare("INSERT INTO app_settings (key, value, updated_at) VALUES ('today_override', 'x', ?)").run(NOW)).toThrow(/UNIQUE|PRIMARY KEY/);
    expect(() => db.prepare("UPDATE expenses SET cancellation_reason = ? WHERE id = 'e1'").run("x".repeat(501))).toThrow(/CHECK constraint failed/);
    applyAppSettingsSchema(db);
    expect(db.prepare("SELECT value FROM app_settings WHERE key = 'today_override'").get()).toEqual({ value: "2025-10-15" });
    expect(columns("purchase_bills").filter((c) => c === "cancellation_reason")).toHaveLength(1);
  });
});
