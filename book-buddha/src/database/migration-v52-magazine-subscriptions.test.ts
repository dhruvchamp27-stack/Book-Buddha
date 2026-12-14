import Database from "better-sqlite3";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrations, runMigrations } from "./migrations.js";
import { AccountingRepository } from "./repository.js";

/** v52 (magazine subscriptions): proved on a fresh DB and on a populated v51 FILE database reopened by the app. */
const NOW = "2026-01-01T00:00:00.000Z";
let dir: string;
let file: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "bb-v52-"));
  file = path.join(dir, "books.db");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const cols = (db: Database.Database, t: string): string[] =>
  (db.prepare(`PRAGMA table_info(${t})`).all() as Array<{ name: string }>).map((c) => c.name);

function seed(db: Database.Database): void {
  db.exec(`
    INSERT INTO companies (id, name, created_at) VALUES ('co', 'Co', '${NOW}');
    INSERT INTO businesses (id, company_id, name, created_at) VALUES ('b1', 'co', 'B', '${NOW}');
    INSERT INTO customers (id, company_id, name, created_at) VALUES ('c1', 'co', 'Cust', '${NOW}');
    INSERT INTO items (id, company_id, name, unit, created_at) VALUES ('i1', 'co', 'Mag', 'copy', '${NOW}');
    INSERT INTO invoices (id, business_id, customer_id, number, payment_account, status, created_at)
      VALUES ('inv1', 'b1', 'c1', 'INV-1', 'RECEIVABLES', 'FINALIZED', '${NOW}');
    INSERT INTO invoice_lines (invoice_id, item_id, description, quantity, unit_price_paise) VALUES ('inv1', 'i1', 'Mag', 2, 10000);
  `);
}

describe("v52 magazine subscriptions", () => {
  it("a fresh database has every new table and column", () => {
    const db = new Database(":memory:");
    runMigrations(db);
    expect(cols(db, "items")).toContain("issue_frequency");
    expect(cols(db, "item_prices")).toEqual(["id", "item_id", "price_paise", "effective_from", "created_at"]);
    expect(cols(db, "invoices")).toEqual(expect.arrayContaining(["subscription_from", "subscription_to"]));
    expect(cols(db, "invoice_lines")).toEqual(expect.arrayContaining(["copies_per_issue", "issues", "frequency_snapshot"]));
    expect(cols(db, "challans")).toEqual(
      expect.arrayContaining(["id", "company_id", "business_id", "customer_id", "invoice_id", "number", "challan_date", "status", "notes", "cancel_reason", "cancelled_on", "created_at"]),
    );
    expect(cols(db, "challan_lines")).toEqual(["id", "challan_id", "invoice_line_id", "item_id", "copies", "rate_paise", "amount_paise"]);
    expect(cols(db, "subscription_settlements")).toEqual(["id", "document_type", "document_id", "invoice_line_id", "amount_paise", "created_at"]);
    expect(db.prepare("SELECT MAX(version) AS v FROM schema_migrations").get()).toEqual({ v: 52 });
    db.close();
  });

  it("upgrades a populated v51 file database with rows intact", () => {
    const db = new Database(file);
    db.pragma("foreign_keys = ON");
    runMigrations(db, migrations.filter((m) => m.version <= 51));
    seed(db);
    expect(cols(db, "challans")).toEqual([]);
    db.close();

    const repo = new AccountingRepository(file);
    try {
      expect(repo.db.prepare("SELECT MAX(version) AS v FROM schema_migrations").get()).toEqual({ v: 52 });
      expect(repo.db.prepare("SELECT number FROM invoices").all()).toEqual([{ number: "INV-1" }]);
      expect(repo.db.prepare("SELECT quantity, unit_price_paise, copies_per_issue, issues, frequency_snapshot FROM invoice_lines").all()).toEqual([
        { quantity: 2, unit_price_paise: 10000, copies_per_issue: null, issues: null, frequency_snapshot: null },
      ]);
      expect(repo.db.prepare("SELECT issue_frequency FROM items").all()).toEqual([{ issue_frequency: null }]);
      expect(repo.db.pragma("foreign_key_check")).toEqual([]);
    } finally {
      repo.close();
    }
  });

  it("CHECKs and unique keys reject bad rows", () => {
    const db = new Database(":memory:");
    db.pragma("foreign_keys = ON");
    runMigrations(db);
    seed(db);
    const lineId = (db.prepare("SELECT id FROM invoice_lines").get() as { id: number }).id;
    expect(() => db.exec("UPDATE items SET issue_frequency = 'DAILY'")).toThrow(/CHECK/);
    db.exec("UPDATE items SET issue_frequency = 'MONTHLY'");
    db.exec(`INSERT INTO item_prices VALUES ('p1', 'i1', 5000, '2026-04-01', '${NOW}')`);
    expect(() => db.exec(`INSERT INTO item_prices VALUES ('p2', 'i1', 6000, '2026-04-01', '${NOW}')`)).toThrow(/UNIQUE/);
    expect(() => db.exec(`INSERT INTO item_prices VALUES ('p3', 'i1', -1, '2026-05-01', '${NOW}')`)).toThrow(/CHECK/);
    db.exec(`INSERT INTO challans (id, company_id, business_id, customer_id, invoice_id, number, challan_date, status, created_at)
      VALUES ('ch1', 'co', 'b1', 'c1', 'inv1', 'CH-001/26-27', '2026-05-01', 'DRAFT', '${NOW}')`);
    expect(() =>
      db.exec(`INSERT INTO challans (id, company_id, business_id, customer_id, invoice_id, number, challan_date, status, created_at)
        VALUES ('ch2', 'co', 'b1', 'c1', 'inv1', 'CH-001/26-27', '2026-05-02', 'DRAFT', '${NOW}')`),
    ).toThrow(/UNIQUE/);
    expect(() => db.exec(`INSERT INTO challan_lines VALUES ('cl0', 'ch1', ${lineId}, 'i1', 0, 100, 0)`)).toThrow(/CHECK/);
    db.exec(`INSERT INTO challan_lines VALUES ('cl1', 'ch1', ${lineId}, 'i1', 1, 100, 100)`);
    expect(() => db.exec(`INSERT INTO subscription_settlements VALUES ('s0', 'INVOICE', 'inv1', ${lineId}, 0, '${NOW}')`)).toThrow(/CHECK/);
    expect(() => db.exec(`INSERT INTO subscription_settlements VALUES ('s1', 'REFUND', 'inv1', ${lineId}, 5, '${NOW}')`)).toThrow(/CHECK/);
    db.exec(`INSERT INTO subscription_settlements VALUES ('s2', 'CREDIT_NOTE', 'cn1', ${lineId}, -500, '${NOW}')`);
    db.close();
  });

  it("is idempotent when already applied", () => {
    const db = new Database(":memory:");
    runMigrations(db);
    db.exec("DELETE FROM schema_migrations WHERE version = 52");
    expect(runMigrations(db)).toEqual([52]);
    db.close();
  });
});
