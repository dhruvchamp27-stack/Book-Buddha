import type Database from "better-sqlite3";

/**
 * v40 - an opening supplier credit USED on a later purchase bill (owner ruling S23-1, the supplier
 * mirror of S22-3). Additive only: one new table, nothing existing is rebuilt or altered.
 *
 * A supplier in debit at the opening date (v38 `opening_supplier_credits`: they owe US) can pay it
 * back (`opening_supplier_credit_receipts`) or, from v40, have it set against a bill of theirs
 * raised later. Bills only, not expenses on credit (S23-1). Each use is one row here and one
 * posting dated `applied_on`:
 *   Dr PAYABLES / Cr SUPPLIER_CREDITS  (split through INTER_FAIR_CLEARING when the bill is a fair's,
 *   since the opening credit belongs to no fair - the S5-11 rule the customer side follows).
 * For the bill it is a settlement exactly like a supplier payment. Undo is by REVERSAL:
 * `reversed_on` and `reversal_entry_id` are set and the original row and entry stay, so a reported
 * month never moves.
 *
 * Idempotent (CREATE ... IF NOT EXISTS). NOT registered here; `migrations.ts` owns version numbers.
 */
export function applyOpeningSupplierCreditApplicationsSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS opening_supplier_credit_applications (
      id TEXT PRIMARY KEY,
      opening_supplier_credit_id TEXT NOT NULL REFERENCES opening_supplier_credits(id),
      bill_id TEXT NOT NULL REFERENCES purchase_bills(id),
      amount_paise INTEGER NOT NULL CHECK(amount_paise > 0),
      applied_on TEXT NOT NULL,
      journal_entry_id TEXT NOT NULL REFERENCES journal_entries(id),
      reversed_on TEXT,
      reversal_entry_id TEXT REFERENCES journal_entries(id),
      created_at TEXT NOT NULL,
      CHECK ((reversed_on IS NULL) = (reversal_entry_id IS NULL))
    );
    CREATE INDEX IF NOT EXISTS idx_opening_supplier_credit_applications_credit ON opening_supplier_credit_applications(opening_supplier_credit_id);
    CREATE INDEX IF NOT EXISTS idx_opening_supplier_credit_applications_bill ON opening_supplier_credit_applications(bill_id);
  `);
}
