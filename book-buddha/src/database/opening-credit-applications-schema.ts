import type Database from "better-sqlite3";

/**
 * v39 - an opening customer credit USED on a later invoice (owner ruling S22-3, "the QuickBooks way").
 * Additive only: one new table, nothing existing is rebuilt or altered.
 *
 * A customer in credit at the opening date (v38 `opening_customer_credits`) can be paid back
 * (`opening_customer_credit_refunds`) or, from v39, set against an invoice raised later. Each use is
 * one row here and one posting dated `applied_on`:
 *   Dr CUSTOMER_CREDITS / Cr RECEIVABLES  (split through INTER_FAIR_CLEARING when the invoice is a
 *   fair's, since the opening credit belongs to no fair - the same S5-11 rule a credit note follows).
 * For the invoice it is a settlement exactly like a receipt. Undo is by REVERSAL: `reversed_on` and
 * `reversal_entry_id` are set and the original row and entry stay, so a reported month never moves.
 *
 * Idempotent (CREATE ... IF NOT EXISTS). NOT registered here; `migrations.ts` owns version numbers.
 */
export function applyOpeningCreditApplicationsSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS opening_customer_credit_applications (
      id TEXT PRIMARY KEY,
      opening_customer_credit_id TEXT NOT NULL REFERENCES opening_customer_credits(id),
      invoice_id TEXT NOT NULL REFERENCES invoices(id),
      amount_paise INTEGER NOT NULL CHECK(amount_paise > 0),
      applied_on TEXT NOT NULL,
      journal_entry_id TEXT NOT NULL REFERENCES journal_entries(id),
      reversed_on TEXT,
      reversal_entry_id TEXT REFERENCES journal_entries(id),
      created_at TEXT NOT NULL,
      CHECK ((reversed_on IS NULL) = (reversal_entry_id IS NULL))
    );
    CREATE INDEX IF NOT EXISTS idx_opening_credit_applications_credit ON opening_customer_credit_applications(opening_customer_credit_id);
    CREATE INDEX IF NOT EXISTS idx_opening_credit_applications_invoice ON opening_customer_credit_applications(invoice_id);
  `);
}
