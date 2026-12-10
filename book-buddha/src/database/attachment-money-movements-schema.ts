import type Database from "better-sqlite3";

/**
 * v47 (Phase 7 slice 7.8, S45): files may also be attached to Receipt/Payment vouchers (VOUCHER) and
 * internal transfers (INTERNAL_TRANSFER). The allowed types are a CHECK on `attachments.entity_type`,
 * which SQLite cannot alter, so the table is rebuilt: new table, copy every row, swap, re-create the
 * index. Nothing references `attachments` by foreign key, so foreign_keys need not be switched off,
 * and the runner's transaction covers the whole rebuild.
 *
 * Guarded on what it ADDS (the table's SQL already names INTERNAL_TRANSFER), never on the old CHECK
 * being absent. The v-original `applyAttachmentsSchema` is not edited, so earlier versions replay as before.
 */
export function applyAttachmentMoneyMovementsSchema(db: Database.Database): void {
  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'attachments'").get() as
    | { sql: string }
    | undefined;
  if (row === undefined || row.sql.includes("'INTERNAL_TRANSFER'")) return;
  db.exec(`
    CREATE TABLE attachments_v47 (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL CHECK(entity_type IN (
        'INVOICE', 'CREDIT_NOTE', 'PURCHASE_BILL', 'EXPENSE', 'CUSTOMER', 'SUPPLIER', 'FAIR',
        'VOUCHER', 'INTERNAL_TRANSFER'
      )),
      entity_id TEXT NOT NULL,
      original_filename TEXT NOT NULL,
      stored_filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL CHECK(size_bytes >= 0),
      sha256 TEXT NOT NULL,
      created_by TEXT,
      created_at TEXT NOT NULL
    );
    INSERT INTO attachments_v47 (id, entity_type, entity_id, original_filename, stored_filename, mime_type, size_bytes, sha256, created_by, created_at)
      SELECT id, entity_type, entity_id, original_filename, stored_filename, mime_type, size_bytes, sha256, created_by, created_at FROM attachments;
    DROP TABLE attachments;
    ALTER TABLE attachments_v47 RENAME TO attachments;
    CREATE INDEX IF NOT EXISTS idx_attachments_entity ON attachments(entity_type, entity_id);
  `);
}
