import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrations, runMigrations } from "./migrations.js";
import { applyAttachmentMoneyMovementsSchema } from "./attachment-money-movements-schema.js";

/**
 * v47 (Phase 7 slice 7.8, number chosen by Dhruv 10 Dec 2026, S45): the attachments table also accepts
 * VOUCHER and INTERNAL_TRANSFER. A table rebuild (the type list is a CHECK), every existing row kept.
 * v43-v46 are reserved elsewhere; the runner applies missing versions by set, so the gap is safe.
 */
const at = (version: number) => migrations.filter((m) => m.version <= version);

let db: Database.Database;
beforeEach(() => { db = new Database(":memory:"); });
afterEach(() => db.close());

const insert = (id: string, type: string): void => {
  db.prepare(
    `INSERT INTO attachments (id, entity_type, entity_id, original_filename, stored_filename, mime_type, size_bytes, sha256, created_by, created_at)
     VALUES (?, ?, 'e1', 'scan.pdf', ?, 'application/pdf', 10, 'abc', NULL, '2025-10-01T00:00:00Z')`,
  ).run(id, type, `${id}.pdf`);
};

describe("v47 attachments on vouchers and transfers", () => {
  it("before v47 a VOUCHER row is refused; after it VOUCHER and INTERNAL_TRANSFER are accepted and old rows are kept", () => {
    runMigrations(db, at(42));
    insert("a1", "PURCHASE_BILL");
    expect(() => insert("a2", "VOUCHER")).toThrow(/CHECK/);

    runMigrations(db);
    expect(db.prepare("SELECT id, entity_type, entity_id, original_filename FROM attachments").all()).toEqual([
      { id: "a1", entity_type: "PURCHASE_BILL", entity_id: "e1", original_filename: "scan.pdf" },
    ]);
    insert("a3", "VOUCHER");
    insert("a4", "INTERNAL_TRANSFER");
    expect(() => insert("a5", "NOT_A_TYPE")).toThrow(/CHECK/);
    const index = db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_attachments_entity'").get();
    expect(index).toEqual({ name: "idx_attachments_entity" });
  });

  it("running the schema twice changes nothing", () => {
    runMigrations(db);
    insert("a1", "VOUCHER");
    applyAttachmentMoneyMovementsSchema(db);
    expect(db.prepare("SELECT COUNT(*) AS n FROM attachments").get()).toEqual({ n: 1 });
  });

  it("schema version is 50 (v47 plus the project rename, status and business address) on a fresh repository", () => {
    runMigrations(db);
    expect((db.prepare("SELECT MAX(version) AS v FROM schema_migrations").get() as { v: number }).v).toBe(50);
  });
});
