import Database from "better-sqlite3";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrations, runMigrations } from "./migrations.js";
import { AccountingRepository } from "./repository.js";
import { verifyAuditChain } from "./audit-log.js";

/** v50 (slice 10.0b, P10-Q3): businesses.address, nullable. Proved on a populated v49 FILE database reopened by the app. */
const NOW = "2026-01-01T00:00:00.000Z";
let dir: string;
let file: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "bb-v50-"));
  file = path.join(dir, "books.db");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("v50 business address", () => {
  it("upgrades a populated v49 file database: existing businesses keep a NULL address and can then be edited", () => {
    const db = new Database(file);
    db.pragma("foreign_keys = ON");
    runMigrations(db, migrations.filter((m) => m.version <= 49));
    db.exec(`
      INSERT INTO companies (id, name, created_at) VALUES ('co', 'Co', '${NOW}');
      INSERT INTO businesses (id, company_id, name, created_at) VALUES ('b1', 'co', 'Books', '${NOW}');
    `);
    expect((db.prepare("PRAGMA table_info(businesses)").all() as Array<{ name: string }>).some((c) => c.name === "address")).toBe(false);
    db.close();

    const repo = new AccountingRepository(file);
    try {
      expect(repo.db.prepare("SELECT MAX(version) AS v FROM schema_migrations").get()).toEqual({ v: 50 });
      expect(repo.listBusinesses("co")).toEqual([{ id: "b1", companyId: "co", name: "Books", address: null }]);
      repo.updateBusiness("b1", { address: "1 High Street" });
      expect(repo.listBusinesses("co")[0]).toMatchObject({ address: "1 High Street" });
      expect(repo.db.pragma("foreign_key_check")).toEqual([]);
      expect(verifyAuditChain(repo.db).ok).toBe(true);
    } finally {
      repo.close();
    }
    // A second open is a no-op and keeps the address.
    const again = new AccountingRepository(file);
    try {
      expect(again.listBusinesses("co")[0]).toMatchObject({ address: "1 High Street" });
    } finally {
      again.close();
    }
  });

  it("is idempotent when the column is already there", () => {
    const db = new Database(file);
    runMigrations(db);
    db.exec("DELETE FROM schema_migrations WHERE version = 50");
    expect(runMigrations(db)).toEqual([50]);
    db.close();
  });
});
