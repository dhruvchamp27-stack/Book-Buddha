import type Database from "better-sqlite3";
import { V34_ADDED_ACCOUNTS } from "./chart-accounts-schema.js";

/**
 * Migration v34 body (I, rulings Q24, Q23, S19-3 I-Q1..I-Q10): GST rate PER LINE + rupee round-off.
 *
 * - `tax_rate_basis_points` on every document line table (NULL = the line states no rate, so the
 *   document rate is the fallback, I-Q1). EXISTING lines are backfilled with their document's rate, so
 *   every posted figure reads back exactly as before (I-Q10: old documents are never re-rounded).
 * - `credit_note_lines.invoice_line_id`: the invoice line a credit-note line reverses (nullable; old
 *   rows stay NULL).
 * - `items.default_tax_rate_basis_points`: pre-fills a new line only (I-Q2); NULL = none.
 * - `round_off_paise` on invoices (rupee round-off, I-Q5), credit_notes (only the note that completes
 *   an invoice reverses it, I-Q8), purchase_bills and expenses (optional typed amount under Rs 1,
 *   I-Q6). SIGNED, default 0, |value| < 100. Old rows stay 0.
 * - `journal_lines.tax_rate_basis_points`: a rate tag on tax and sales lines so GST-by-rate reports
 *   stay ledger-based. journal_lines is append-only (no-update trigger), so old rows stay NULL.
 * - Seeds the global ROUND_OFF income account (I-Q7) from the FROZEN v34 list. ROUNDING stays the
 *   cash-view-only account and nothing posts to it.
 *
 * ADDITIVE ONLY and IDEMPOTENT: each ALTER is guarded by PRAGMA table_info; backfills only touch NULLs.
 * NOT registered here: `migrations.ts` owns version numbers.
 */
const RATE_CHECK = "CHECK (tax_rate_basis_points IS NULL OR (tax_rate_basis_points >= 0 AND tax_rate_basis_points <= 10000))";
const ROUND_OFF_CHECK = "CHECK (round_off_paise > -100 AND round_off_paise < 100)";

export const LINE_RATE_TABLES = [
  "invoice_lines",
  "credit_note_lines",
  "purchase_bill_lines",
  "purchase_return_lines",
  "recurring_invoice_template_lines",
] as const;

export const ROUND_OFF_TABLES = ["invoices", "credit_notes", "purchase_bills", "expenses"] as const;

function hasColumn(db: Database.Database, table: string, column: string): boolean {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).some((c) => c.name === column);
}

function addColumn(db: Database.Database, table: string, column: string, ddl: string): void {
  if (!hasColumn(db, table, column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
}

export function applyLineTaxSchema(db: Database.Database): void {
  for (const table of LINE_RATE_TABLES) addColumn(db, table, "tax_rate_basis_points", `INTEGER ${RATE_CHECK}`);
  addColumn(db, "credit_note_lines", "invoice_line_id", "INTEGER REFERENCES invoice_lines(id)");
  addColumn(db, "items", "default_tax_rate_basis_points",
    "INTEGER CHECK (default_tax_rate_basis_points IS NULL OR (default_tax_rate_basis_points >= 0 AND default_tax_rate_basis_points <= 10000))");
  for (const table of ROUND_OFF_TABLES) addColumn(db, table, "round_off_paise", `INTEGER NOT NULL DEFAULT 0 ${ROUND_OFF_CHECK}`);
  addColumn(db, "journal_lines", "tax_rate_basis_points", `INTEGER ${RATE_CHECK}`);

  // Backfill: every existing line takes its document's rate (credit notes and returns inherit the
  // rate of the invoice / bill they are raised against).
  db.exec(`
    UPDATE invoice_lines SET tax_rate_basis_points =
      (SELECT i.tax_rate_basis_points FROM invoices i WHERE i.id = invoice_lines.invoice_id)
      WHERE tax_rate_basis_points IS NULL;
    UPDATE credit_note_lines SET tax_rate_basis_points =
      (SELECT i.tax_rate_basis_points FROM credit_notes c JOIN invoices i ON i.id = c.invoice_id
        WHERE c.id = credit_note_lines.credit_note_id)
      WHERE tax_rate_basis_points IS NULL;
    UPDATE purchase_bill_lines SET tax_rate_basis_points =
      (SELECT b.tax_rate_basis_points FROM purchase_bills b WHERE b.id = purchase_bill_lines.bill_id)
      WHERE tax_rate_basis_points IS NULL;
    UPDATE purchase_return_lines SET tax_rate_basis_points =
      (SELECT b.tax_rate_basis_points FROM purchase_returns r JOIN purchase_bills b ON b.id = r.bill_id
        WHERE r.id = purchase_return_lines.purchase_return_id)
      WHERE tax_rate_basis_points IS NULL;
    UPDATE recurring_invoice_template_lines SET tax_rate_basis_points =
      (SELECT t.tax_rate_basis_points FROM recurring_invoice_templates t WHERE t.id = recurring_invoice_template_lines.template_id)
      WHERE tax_rate_basis_points IS NULL;
  `);

  const now = new Date().toISOString();
  const find = db.prepare("SELECT type, role FROM chart_accounts WHERE code = ?");
  const insert = db.prepare(
    "INSERT INTO chart_accounts (code, company_id, name, type, role, parent_code, active, created_at, updated_at) VALUES (?, NULL, ?, ?, ?, NULL, 1, ?, ?)",
  );
  for (const account of V34_ADDED_ACCOUNTS) {
    const row = find.get(account.code) as { type: string; role: string | null } | undefined;
    if (row === undefined) {
      insert.run(account.code, account.name, account.type, account.role ?? null, now, now);
      continue;
    }
    if (row.type !== account.type || (row.role ?? null) !== (account.role ?? null)) {
      throw new Error(
        `Migration v34 found account ${account.code} as ${row.type}/${String(row.role)} but expected ${account.type}/${String(account.role ?? null)}; rolled back.`,
      );
    }
  }
}
