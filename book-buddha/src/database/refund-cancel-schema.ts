import type Database from "better-sqlite3";

/**
 * v42 - cancel a refund, undo a credit-note use (A2-A3 slice 1).
 * Additive only: nullable columns on existing tables, no rebuild, no CHECK, nothing backfilled.
 *
 * A refund (credit note, supplier, opening customer credit, opening supplier credit) is cancelled by
 * REVERSAL: `cancelled_on`, `cancellation_reason` and `reversal_entry_id` are set and the original
 * row and its entry stay, so a reported month never moves. A credit-note application (a note set
 * against an invoice) is undone the same way with `reversed_on` and `reversal_entry_id`, matching
 * `opening_customer_credit_applications`. Live rows keep every new column NULL.
 *
 * Idempotent: each column is added only if `PRAGMA table_info` does not already list it.
 * NOT registered here; `migrations.ts` owns version numbers.
 */
const CANCEL_COLUMNS: ReadonlyArray<readonly [string, string]> = [
  ["cancelled_on", "TEXT"],
  ["cancellation_reason", "TEXT"],
  ["reversal_entry_id", "TEXT REFERENCES journal_entries(id)"],
];
const REVERSE_COLUMNS: ReadonlyArray<readonly [string, string]> = [
  ["reversed_on", "TEXT"],
  ["reversal_entry_id", "TEXT REFERENCES journal_entries(id)"],
];

function addColumns(db: Database.Database, table: string, columns: ReadonlyArray<readonly [string, string]>): void {
  const have = new Set((db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((c) => c.name));
  for (const [name, definition] of columns) {
    if (!have.has(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
  }
}

export function applyRefundCancelSchema(db: Database.Database): void {
  db.transaction(() => {
    for (const table of [
      "credit_note_refunds",
      "supplier_refunds",
      "opening_customer_credit_refunds",
      "opening_supplier_credit_receipts",
    ]) {
      addColumns(db, table, CANCEL_COLUMNS);
    }
    addColumns(db, "credit_note_applications", REVERSE_COLUMNS);
  })();
}
