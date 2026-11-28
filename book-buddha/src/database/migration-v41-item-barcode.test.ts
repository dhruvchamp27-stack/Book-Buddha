import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrations, runMigrations } from "./migrations.js";
import { applyItemBarcodeSchema } from "./item-barcode-schema.js";

/** v41 (S23-2): a nullable barcode on items, plus a lookup index. Additive: nothing else touched. */
const at = (version: number) => migrations.filter((m) => m.version <= version);

let db: Database.Database;
beforeEach(() => { db = new Database(":memory:"); });
afterEach(() => db.close());

const columns = (): Array<{ name: string; notnull: number; type: string }> =>
  db.prepare("PRAGMA table_info(items)").all() as Array<{ name: string; notnull: number; type: string }>;
const indexSql = (): string | undefined =>
  (db.prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND name = 'idx_items_company_barcode'").get() as { sql: string } | undefined)?.sql;

describe("v41 item barcode", () => {
  it("is absent at v40 and adds a nullable TEXT column at v41", () => {
    runMigrations(db, at(40));
    expect(columns().some((c) => c.name === "barcode")).toBe(false);
    expect(runMigrations(db, at(41))).toEqual([41]);
    expect(columns().find((c) => c.name === "barcode")).toMatchObject({ type: "TEXT", notnull: 0 });
  });

  it("creates the company + barcode index", () => {
    runMigrations(db, at(41));
    expect(indexSql()).toContain("items");
    expect(indexSql()).toContain("company_id");
    expect(indexSql()).toContain("barcode");
  });

  it("re-running is a no-op", () => {
    runMigrations(db, at(41));
    const before = db.prepare("SELECT type, name, sql FROM sqlite_master ORDER BY type, name").all();
    applyItemBarcodeSchema(db);
    expect(db.prepare("SELECT type, name, sql FROM sqlite_master ORDER BY type, name").all()).toEqual(before);
    expect(runMigrations(db, at(41))).toEqual([]);
  });

  it("reads barcode as null for items that existed before", () => {
    runMigrations(db, at(40));
    db.prepare("INSERT INTO companies (id, name, created_at) VALUES ('c1', 'Co', '2026-01-01')").run();
    db.prepare("INSERT INTO items (id, company_id, name, unit, track_stock, created_at) VALUES ('i1', 'c1', 'Atlas', 'each', 0, '2026-01-01')").run();
    runMigrations(db, at(41));
    expect((db.prepare("SELECT barcode FROM items WHERE id = 'i1'").get() as { barcode: string | null }).barcode).toBeNull();
  });
});
