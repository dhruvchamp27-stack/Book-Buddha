import type Database from "better-sqlite3";

/**
 * v38 - opening CREDIT balances (FIX-3c; owner rulings S21-2(5), S21-3). Additive only: four new
 * tables, no existing table is rebuilt or altered.
 *
 * The v14 opening tables can only hold money a customer OWES us and money WE owe a supplier. These
 * hold the opposite directions, as QuickBooks Online allows:
 *   - opening_customer_credits: a customer IN CREDIT at the opening date (we owe them).
 *       Dr OPENING_BALANCE_EQUITY / Cr CUSTOMER_CREDITS, dated as-at.
 *   - opening_supplier_credits: a supplier IN DEBIT at the opening date (they owe us).
 *       Dr SUPPLIER_CREDITS / Cr OPENING_BALANCE_EQUITY, dated as-at.
 * Paying a customer credit back, or receiving a supplier credit back, is its own row in a child
 * table with the money account the user picked (a CASH- or BANK-role chart account), a payment mode
 * and a reference, exactly like credit_note_refunds. Corrections are by reversal (`reversed_at`).
 *
 * The same last-line-of-defence triggers as v24 guard `money_account` / `payment_mode`.
 *
 * Idempotent (CREATE ... IF NOT EXISTS). NOT registered here; `migrations.ts` owns version numbers.
 */
export function applyOpeningCreditsSchema(db: Database.Database): void {
  db.transaction(() => {
    const moneyChecks = `
      SELECT RAISE(ABORT, 'money_account must be a cash or bank account')
       WHERE NOT EXISTS (SELECT 1 FROM chart_accounts WHERE code = NEW.money_account AND role IN ('CASH', 'BANK'));
      SELECT RAISE(ABORT, 'payment_mode is not a known payment mode')
       WHERE NEW.payment_mode IS NOT NULL AND NOT EXISTS (SELECT 1 FROM payment_modes WHERE code = NEW.payment_mode);`;
    db.exec(`
      CREATE TABLE IF NOT EXISTS opening_customer_credits (
        id TEXT PRIMARY KEY,
        business_id TEXT NOT NULL REFERENCES businesses(id),
        customer_id TEXT NOT NULL REFERENCES customers(id),
        as_at TEXT NOT NULL,
        amount_paise INTEGER NOT NULL CHECK(amount_paise > 0),
        journal_entry_id TEXT NOT NULL REFERENCES journal_entries(id),
        reversed_at TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_opening_customer_credits_business ON opening_customer_credits(business_id);
      CREATE INDEX IF NOT EXISTS idx_opening_customer_credits_customer ON opening_customer_credits(customer_id);
      CREATE INDEX IF NOT EXISTS idx_opening_customer_credits_entry ON opening_customer_credits(journal_entry_id);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_opening_customer_credits_one_live
        ON opening_customer_credits(business_id, customer_id) WHERE reversed_at IS NULL;

      CREATE TABLE IF NOT EXISTS opening_customer_credit_refunds (
        id TEXT PRIMARY KEY,
        opening_customer_credit_id TEXT NOT NULL REFERENCES opening_customer_credits(id),
        amount_paise INTEGER NOT NULL CHECK(amount_paise > 0),
        refunded_on TEXT NOT NULL,
        money_account TEXT NOT NULL,
        payment_mode TEXT,
        payment_reference TEXT,
        journal_entry_id TEXT NOT NULL REFERENCES journal_entries(id),
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_opening_customer_credit_refunds_credit ON opening_customer_credit_refunds(opening_customer_credit_id);
      CREATE TRIGGER IF NOT EXISTS trg_opening_customer_credit_refunds_money_account_insert
        BEFORE INSERT ON opening_customer_credit_refunds BEGIN ${moneyChecks} END;

      CREATE TABLE IF NOT EXISTS opening_supplier_credits (
        id TEXT PRIMARY KEY,
        business_id TEXT NOT NULL REFERENCES businesses(id),
        supplier_id TEXT NOT NULL REFERENCES suppliers(id),
        as_at TEXT NOT NULL,
        amount_paise INTEGER NOT NULL CHECK(amount_paise > 0),
        journal_entry_id TEXT NOT NULL REFERENCES journal_entries(id),
        reversed_at TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_opening_supplier_credits_business ON opening_supplier_credits(business_id);
      CREATE INDEX IF NOT EXISTS idx_opening_supplier_credits_supplier ON opening_supplier_credits(supplier_id);
      CREATE INDEX IF NOT EXISTS idx_opening_supplier_credits_entry ON opening_supplier_credits(journal_entry_id);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_opening_supplier_credits_one_live
        ON opening_supplier_credits(business_id, supplier_id) WHERE reversed_at IS NULL;

      CREATE TABLE IF NOT EXISTS opening_supplier_credit_receipts (
        id TEXT PRIMARY KEY,
        opening_supplier_credit_id TEXT NOT NULL REFERENCES opening_supplier_credits(id),
        amount_paise INTEGER NOT NULL CHECK(amount_paise > 0),
        received_on TEXT NOT NULL,
        money_account TEXT NOT NULL,
        payment_mode TEXT,
        payment_reference TEXT,
        journal_entry_id TEXT NOT NULL REFERENCES journal_entries(id),
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_opening_supplier_credit_receipts_credit ON opening_supplier_credit_receipts(opening_supplier_credit_id);
      CREATE TRIGGER IF NOT EXISTS trg_opening_supplier_credit_receipts_money_account_insert
        BEFORE INSERT ON opening_supplier_credit_receipts BEGIN ${moneyChecks} END;
    `);
  })();
}
