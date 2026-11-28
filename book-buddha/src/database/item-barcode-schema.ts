import type Database from "better-sqlite3";

/**
 * Migration v41 body (owner ruling S23-2): a barcode on every item, for scanning with a barcode gun.
 *
 * `items.barcode` is nullable TEXT holding the NORMALISED code (spaces and hyphens removed; a valid
 * ISBN-10 stored as its ISBN-13 / EAN-13 form, which is what a book's barcode prints). It is NOT
 * unique: the DD §6.6 duplicate-check key is warn-and-allow, so two editions may share a code and a
 * scan then returns both. The index is (company_id, barcode) because every lookup is per company.
 *
 * ADDITIVE ONLY and IDEMPOTENT: the ALTER is guarded by PRAGMA table_info. Every existing item reads
 * "no barcode". NOT registered here: `migrations.ts` owns version numbers.
 */
export function applyItemBarcodeSchema(db: Database.Database): void {
  const cols = db.prepare("PRAGMA table_info(items)").all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === "barcode")) {
    db.exec("ALTER TABLE items ADD COLUMN barcode TEXT");
  }
  db.exec("CREATE INDEX IF NOT EXISTS idx_items_company_barcode ON items(company_id, barcode)");
}
