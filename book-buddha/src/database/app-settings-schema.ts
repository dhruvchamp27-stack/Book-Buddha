import type Database from "better-sqlite3";

/**
 * Migration v36 body (S19-3 N2, N4).
 *
 * - N2: `app_settings`, a small key/value table for app-wide settings. Its first key is the stored
 *   settable "today" (`today_override`, an ISO YYYY-MM-DD date, or no row = the real IST date), so the
 *   G clock survives a restart instead of living only in the server's options.
 * - N4: an optional `cancellation_reason` on purchase bills and expenses, as payments already have.
 *   NULL on every existing row; a cancel without a reason stays valid.
 *
 * ADDITIVE ONLY and IDEMPOTENT. NOT registered here: `migrations.ts` owns version numbers.
 */
export function applyAppSettingsSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY CHECK (length(key) BETWEEN 1 AND 64),
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  for (const table of ["purchase_bills", "expenses"] as const) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === "cancellation_reason")) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN cancellation_reason TEXT CHECK (cancellation_reason IS NULL OR length(cancellation_reason) <= 500)`);
    }
  }
}
