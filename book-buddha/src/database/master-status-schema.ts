import type Database from "better-sqlite3";

/**
 * Migration v35 body (R14, rulings S18-2, S19-3 R14-Q1..Q7): Active / Inactive on every master.
 *
 * Customers, suppliers, items and chart accounts already carry `active` (NOT NULL DEFAULT 1, 0/1).
 * Fairs had none, so this adds the same column there. Two states only (S18-2(b)): no "archived"
 * status column. Making `active` MEAN something (hidden + frozen, refused while anything is open) is
 * code, not schema.
 *
 * ADDITIVE ONLY and IDEMPOTENT: the ALTER is guarded by PRAGMA table_info. Every existing fair reads
 * Active. NOT registered here: `migrations.ts` owns version numbers.
 */
export function applyMasterStatusSchema(db: Database.Database): void {
  const cols = db.prepare("PRAGMA table_info(fairs)").all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === "active")) {
    db.exec("ALTER TABLE fairs ADD COLUMN active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))");
  }
}
