import type Database from "better-sqlite3";

/**
 * v51 (slice 9.8c): saved_reports. A person customises a report and saves it by name. The server stores the
 * choices as opaque JSON text and never interprets them. Name is unique per company, case-insensitive.
 * ADDITIVE ONLY and IDEMPOTENT (IF NOT EXISTS). NOT registered here: `migrations.ts` owns version numbers.
 */
export function applySavedReportsSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS saved_reports (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id),
      name TEXT NOT NULL,
      report_key TEXT NOT NULL,
      choices_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS uq_saved_reports_company_name ON saved_reports (company_id, name COLLATE NOCASE);
  `);
}
