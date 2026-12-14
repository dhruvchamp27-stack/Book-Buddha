import type Database from "better-sqlite3";

function hasColumn(db: Database.Database, table: string, column: string): boolean {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).some((c) => c.name === column);
}

function addColumn(db: Database.Database, table: string, column: string, ddl: string): void {
  if (!hasColumn(db, table, column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
}

/**
 * v52 (magazine subscriptions): dated item prices, subscription periods on invoices, challans and their lines,
 * and generic settlement lines. ADDITIVE ONLY and IDEMPOTENT. Money is integer paise. No tax columns (GST parked, S44-1).
 * "Both or neither of subscription_from/to; to >= from" is enforced in code, not by CHECK (ALTER cannot add one).
 * Challan numbers (`CH-001/26-27`) already carry the FY, so uniqueness per (business, number) is per business + FY.
 * NOT registered here: `migrations.ts` owns version numbers. Journal tables are not touched (hash-chained).
 */
export function applyMagazineSubscriptionsSchema(db: Database.Database): void {
  addColumn(
    db,
    "items",
    "issue_frequency",
    "TEXT CHECK(issue_frequency IS NULL OR issue_frequency IN ('WEEKLY','FORTNIGHTLY','MONTHLY','QUARTERLY'))",
  );
  addColumn(db, "invoices", "subscription_from", "TEXT");
  addColumn(db, "invoices", "subscription_to", "TEXT");
  addColumn(db, "invoice_lines", "copies_per_issue", "INTEGER");
  addColumn(db, "invoice_lines", "issues", "INTEGER");
  addColumn(db, "invoice_lines", "frequency_snapshot", "TEXT");

  db.exec(`
    CREATE TABLE IF NOT EXISTS item_prices (
      id TEXT PRIMARY KEY,
      item_id TEXT NOT NULL REFERENCES items(id),
      price_paise INTEGER NOT NULL CHECK(price_paise >= 0),
      effective_from TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(item_id, effective_from)
    );

    CREATE TABLE IF NOT EXISTS challans (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id),
      business_id TEXT NOT NULL REFERENCES businesses(id),
      customer_id TEXT NOT NULL REFERENCES customers(id),
      invoice_id TEXT NOT NULL REFERENCES invoices(id),
      number TEXT NOT NULL,
      challan_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('DRAFT', 'FINALIZED', 'CANCELLED')),
      notes TEXT,
      cancel_reason TEXT,
      cancelled_on TEXT,
      created_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS uq_challans_business_number ON challans(business_id, number);
    CREATE INDEX IF NOT EXISTS idx_challans_invoice ON challans(invoice_id);

    CREATE TABLE IF NOT EXISTS challan_lines (
      id TEXT PRIMARY KEY,
      challan_id TEXT NOT NULL REFERENCES challans(id) ON DELETE CASCADE,
      invoice_line_id INTEGER NOT NULL REFERENCES invoice_lines(id),
      item_id TEXT NOT NULL REFERENCES items(id),
      copies INTEGER NOT NULL CHECK(copies > 0),
      rate_paise INTEGER NOT NULL CHECK(rate_paise >= 0),
      amount_paise INTEGER NOT NULL CHECK(amount_paise >= 0)
    );
    CREATE INDEX IF NOT EXISTS idx_challan_lines_challan ON challan_lines(challan_id);
    CREATE INDEX IF NOT EXISTS idx_challan_lines_invoice_line ON challan_lines(invoice_line_id);

    CREATE TABLE IF NOT EXISTS subscription_settlements (
      id TEXT PRIMARY KEY,
      document_type TEXT NOT NULL CHECK(document_type IN ('INVOICE', 'CREDIT_NOTE')),
      document_id TEXT NOT NULL,
      invoice_line_id INTEGER NOT NULL REFERENCES invoice_lines(id),
      amount_paise INTEGER NOT NULL CHECK(amount_paise <> 0),
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_subscription_settlements_doc ON subscription_settlements(document_type, document_id);
    CREATE INDEX IF NOT EXISTS idx_subscription_settlements_line ON subscription_settlements(invoice_line_id);
  `);
}
