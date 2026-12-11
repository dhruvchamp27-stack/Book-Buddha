import type Database from "better-sqlite3";

/**
 * v50 (slice 10.0b, P10-Q3): a business gets a postal address (free text, nullable) so Settings can edit
 * "Business details". ADDITIVE ONLY and IDEMPOTENT: the ALTER is guarded by PRAGMA table_info and
 * existing rows keep a NULL address. NOT registered here: `migrations.ts` owns version numbers.
 */
export function applyBusinessAddressSchema(db: Database.Database): void {
  const cols = db.prepare("PRAGMA table_info(businesses)").all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === "address")) {
    db.exec("ALTER TABLE businesses ADD COLUMN address TEXT");
  }
}
