import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrations, runMigrations } from "./migrations.js";
import { applyLineTaxSchema, LINE_RATE_TABLES, ROUND_OFF_TABLES } from "./line-tax-schema.js";
import { V34_ADDED_ACCOUNTS } from "./chart-accounts-schema.js";

/**
 * v34 (I, S19-3): rate per line + signed round-off. The suite elsewhere migrates EMPTY databases, so
 * the backfill UPDATEs never meet a row there. These tests build to v33, write posted documents of
 * every kind (raw rows, foreign keys off: only the columns matter here), then run v34 for real.
 */
const at = (version: number) => migrations.filter((m) => m.version <= version);
const NOW = "2025-10-01T00:00:00.000Z";

let db: Database.Database;
beforeEach(() => {
  db = new Database(":memory:");
  db.pragma("foreign_keys = OFF");
});
afterEach(() => db.close());

function seedV33Documents(): void {
  db.pragma("foreign_keys = OFF"); // runMigrations switches them on; these rows have no parents
  const run = (sql: string, ...args: unknown[]) => db.prepare(sql).run(...args);
  run(`INSERT INTO invoices (id, business_id, customer_id, number, payment_account, status, created_at, tax_type, tax_rate_basis_points)
       VALUES ('inv1', 'b1', 'c1', 'INV-001/25-26', 'RECEIVABLES', 'FINALIZED', ?, 'CGST_SGST', 1800)`, NOW);
  run(`INSERT INTO invoice_lines (id, invoice_id, description, quantity, unit_price_paise) VALUES (1, 'inv1', 'Sets', 7, 9900)`);
  run(`INSERT INTO invoice_lines (id, invoice_id, description, quantity, unit_price_paise) VALUES (2, 'inv1', 'Pen', 1, 8629)`);
  run(`INSERT INTO credit_notes (id, invoice_id, number, reason, status, created_at) VALUES ('cn1', 'inv1', 'CN-001/25-26', 'return', 'FINALIZED', ?)`, NOW);
  run(`INSERT INTO credit_note_lines (id, credit_note_id, description, quantity, unit_price_paise) VALUES (1, 'cn1', 'Pen', 1, 8629)`);
  run(`INSERT INTO purchase_bills (id, business_id, supplier_id, number, bill_date, payment_account, status, created_at, tax_type, tax_rate_basis_points)
       VALUES ('bill1', 'b1', 's1', 'S-77', '2025-10-02', 'PAYABLES', 'FINALIZED', ?, 'IGST', 500)`, NOW);
  run(`INSERT INTO purchase_bill_lines (id, bill_id, description, quantity, unit_price_paise) VALUES (1, 'bill1', 'Notebooks', 40, 5000)`);
  run(`INSERT INTO purchase_returns (id, bill_id, number, reason, return_date, status, created_at) VALUES ('pr1', 'bill1', 'PR-001/25-26', 'damaged', '2025-10-03', 'FINALIZED', ?)`, NOW);
  run(`INSERT INTO purchase_return_lines (id, purchase_return_id, description, quantity, unit_price_paise) VALUES (1, 'pr1', 'Notebooks', 2, 5000)`);
  run(`INSERT INTO recurring_invoice_templates (id, business_id, customer_id, payment_account, frequency, start_date, next_run_date, created_at, tax_type, tax_rate_basis_points)
       VALUES ('t1', 'b1', 'c1', 'RECEIVABLES', 'MONTHLY', '2025-10-01', '2025-11-01', ?, 'CGST_SGST', 1200)`, NOW);
  run(`INSERT INTO recurring_invoice_template_lines (id, template_id, description, quantity, unit_price_paise) VALUES (1, 't1', 'Subscription', 1, 10000)`);
  run(`INSERT INTO expenses (id, business_id, number, expense_date, description, amount_paise, payment_account, status, created_at)
       VALUES ('e1', 'b1', 'EXP-9', '2025-10-04', 'Taxi', 25050, 'CASH', 'FINALIZED', ?)`, NOW);
  run(`INSERT INTO items (id, company_id, name, unit, created_at) VALUES ('it1', 'co1', 'Notebook', 'pcs', ?)`, NOW);
}

const rate = (table: string, id: string | number) =>
  (db.prepare(`SELECT tax_rate_basis_points AS r FROM ${table} WHERE id = ?`).get(id) as { r: number | null }).r;
const snapshot = () =>
  Object.fromEntries([...LINE_RATE_TABLES, ...ROUND_OFF_TABLES, "items", "chart_accounts"].map((t) => [t, db.prepare(`SELECT * FROM ${t} ORDER BY 1`).all()]));

describe("v34 over a database with posted documents", () => {
  it("backfills every line with its document's rate, leaves round-off 0, links NULL, and seeds ROUND_OFF", () => {
    runMigrations(db, at(33));
    seedV33Documents();
    expect(runMigrations(db, at(34))).toEqual([34]);

    expect(rate("invoice_lines", 1)).toBe(1800);
    expect(rate("invoice_lines", 2)).toBe(1800);
    expect(rate("credit_note_lines", 1)).toBe(1800); // via the invoice it is raised against
    expect(rate("purchase_bill_lines", 1)).toBe(500);
    expect(rate("purchase_return_lines", 1)).toBe(500); // via the bill
    expect(rate("recurring_invoice_template_lines", 1)).toBe(1200);

    for (const table of ROUND_OFF_TABLES) {
      const rows = db.prepare(`SELECT round_off_paise AS r FROM ${table}`).all() as Array<{ r: number }>;
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((row) => row.r === 0)).toBe(true);
    }
    expect(db.prepare("SELECT invoice_line_id AS l FROM credit_note_lines").get()).toEqual({ l: null });
    expect(db.prepare("SELECT default_tax_rate_basis_points AS d FROM items").get()).toEqual({ d: null });
    expect((db.pragma("table_info(journal_lines)") as Array<{ name: string }>).map((c) => c.name)).toContain("tax_rate_basis_points");

    expect(V34_ADDED_ACCOUNTS).toEqual([{ code: "ROUND_OFF", name: "Round off", type: "INCOME" }]);
    expect(db.prepare("SELECT code, company_id, name, type, role, parent_code, active FROM chart_accounts WHERE code = 'ROUND_OFF'").get())
      .toEqual({ code: "ROUND_OFF", company_id: null, name: "Round off", type: "INCOME", role: null, parent_code: null, active: 1 });
  });

  it("is idempotent: a second run changes nothing and never overwrites a rate a line already states", () => {
    runMigrations(db, at(33));
    seedV33Documents();
    runMigrations(db, at(34));
    db.prepare("UPDATE invoice_lines SET tax_rate_basis_points = 0 WHERE id = 2").run(); // an exempt line, as I-2 may write
    const before = snapshot();
    applyLineTaxSchema(db);
    expect(snapshot()).toEqual(before);
    expect(rate("invoice_lines", 2)).toBe(0);
    expect(runMigrations(db, at(34))).toEqual([]);
  });

  it("rolls back when ROUND_OFF already exists with another type", () => {
    runMigrations(db, at(33));
    seedV33Documents();
    db.prepare(
      "INSERT INTO chart_accounts (code, company_id, name, type, role, parent_code, active, created_at, updated_at) VALUES ('ROUND_OFF', NULL, 'Round off', 'EXPENSE', NULL, NULL, 1, ?, ?)",
    ).run(NOW, NOW);
    expect(() => runMigrations(db, at(34))).toThrow(/found account ROUND_OFF as EXPENSE\/null.*rolled back/);
    expect((db.prepare("SELECT version FROM schema_migrations WHERE version = 34").all())).toEqual([]);
    expect((db.pragma("table_info(invoice_lines)") as Array<{ name: string }>).map((c) => c.name)).not.toContain("tax_rate_basis_points");
  });

  it("enforces the ranges: round-off is under Rs 1 either way, a line rate is 0..100%", () => {
    runMigrations(db, at(33));
    seedV33Documents();
    runMigrations(db, at(34));
    const setRound = (v: number) => db.prepare("UPDATE invoices SET round_off_paise = ? WHERE id = 'inv1'").run(v);
    expect(() => setRound(-99)).not.toThrow();
    expect(() => setRound(99)).not.toThrow();
    expect(() => setRound(100)).toThrow(/CHECK constraint failed/);
    expect(() => setRound(-100)).toThrow(/CHECK constraint failed/);
    const setRate = (v: number | null) => db.prepare("UPDATE purchase_bill_lines SET tax_rate_basis_points = ? WHERE id = 1").run(v);
    expect(() => setRate(null)).not.toThrow();
    expect(() => setRate(10000)).not.toThrow();
    expect(() => setRate(10001)).toThrow(/CHECK constraint failed/);
    expect(() => setRate(-1)).toThrow(/CHECK constraint failed/);
  });
});
