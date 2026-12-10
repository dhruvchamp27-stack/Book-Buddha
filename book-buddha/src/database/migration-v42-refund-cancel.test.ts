import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrations, runMigrations } from "./migrations.js";
import { applyRefundCancelSchema } from "./refund-cancel-schema.js";

/** v42 (A2-A3 slice 1): nullable cancel/reversal columns on the refund and application tables. */
const at = (version: number) => migrations.filter((m) => m.version <= version);

let db: Database.Database;
beforeEach(() => { db = new Database(":memory:"); });
afterEach(() => db.close());

const names = (table: string): string[] =>
  (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((c) => c.name);

const CANCEL = ["cancelled_on", "cancellation_reason", "reversal_entry_id"];
const REFUND_TABLES = ["credit_note_refunds", "supplier_refunds", "opening_customer_credit_refunds", "opening_supplier_credit_receipts"];

describe("v42 refund cancel schema", () => {
  it("adds the columns to all five tables", () => {
    runMigrations(db, at(41));
    for (const t of [...REFUND_TABLES, "credit_note_applications"]) {
      for (const c of ["cancelled_on", "reversed_on"]) expect(names(t)).not.toContain(c);
    }
    applyRefundCancelSchema(db);
    for (const t of REFUND_TABLES) expect(names(t)).toEqual(expect.arrayContaining(CANCEL));
    expect(names("credit_note_applications")).toEqual(expect.arrayContaining(["reversed_on", "reversal_entry_id"]));
    const info = db.prepare("PRAGMA table_info(credit_note_refunds)").all() as Array<{ name: string; notnull: number; type: string }>;
    for (const c of CANCEL) expect(info.find((x) => x.name === c)).toMatchObject({ type: "TEXT", notnull: 0 });
  });

  it("is idempotent", () => {
    runMigrations(db, at(41));
    applyRefundCancelSchema(db);
    expect(() => applyRefundCancelSchema(db)).not.toThrow();
    expect(names("credit_note_applications").filter((n) => n === "reversal_entry_id")).toHaveLength(1);
  });

  it("keeps existing rows", () => {
    runMigrations(db, at(41));
    db.pragma("foreign_keys = OFF"); // parent rows are not the point of this test
    db.prepare("INSERT INTO credit_note_refunds (id, credit_note_id, amount_paise, refunded_on, payment_account, created_at) VALUES ('r1', 'cn1', 500, '2026-01-02', 'CASH', '2026-01-02')").run();
    db.prepare("INSERT INTO credit_note_applications (id, credit_note_id, invoice_id, amount_paise, applied_on, created_at) VALUES ('a1', 'cn1', 'inv1', 300, '2026-01-03', '2026-01-03')").run();
    db.prepare("INSERT INTO supplier_refunds (id, purchase_return_id, amount_paise, refunded_on, payment_account, created_at) VALUES ('s1', 'pr1', 700, '2026-01-04', 'BANK', '2026-01-04')").run();
    applyRefundCancelSchema(db);
    expect(db.prepare("SELECT amount_paise, cancelled_on, cancellation_reason, reversal_entry_id FROM credit_note_refunds WHERE id = 'r1'").get())
      .toEqual({ amount_paise: 500, cancelled_on: null, cancellation_reason: null, reversal_entry_id: null });
    expect(db.prepare("SELECT amount_paise, reversed_on, reversal_entry_id FROM credit_note_applications WHERE id = 'a1'").get())
      .toEqual({ amount_paise: 300, reversed_on: null, reversal_entry_id: null });
    expect(db.prepare("SELECT amount_paise, cancelled_on FROM supplier_refunds WHERE id = 's1'").get())
      .toEqual({ amount_paise: 700, cancelled_on: null });
  });

  it("v42 is applied on a fresh repository (the latest version is pinned in the newest migration test)", () => {
    runMigrations(db);
    expect(db.prepare("SELECT version FROM schema_migrations WHERE version = 42").get()).toEqual({ version: 42 });
  });
});
