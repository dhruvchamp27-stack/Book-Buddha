import Database from "better-sqlite3";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { verifyAuditChain } from "./audit-log.js";
import { migrations, runMigrations } from "./migrations.js";
import { AccountingRepository } from "./repository.js";
import { createSavedReport, listSavedReports } from "./saved-reports.js";

/** v51 (slice 9.8c): saved_reports. Proved on a populated v50 FILE database reopened by the app. */
const NOW = "2026-01-01T00:00:00.000Z";
let dir: string;
let file: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "bb-v51-"));
  file = path.join(dir, "books.db");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("v51 saved reports", () => {
  it("upgrades a populated v50 file database: the table appears empty, then holds a saved report across a reopen", () => {
    const db = new Database(file);
    db.pragma("foreign_keys = ON");
    runMigrations(db, migrations.filter((m) => m.version <= 50));
    db.exec(`INSERT INTO companies (id, name, created_at) VALUES ('co', 'Co', '${NOW}');`);
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name = 'saved_reports'").get()).toBeUndefined();
    db.close();

    const repo = new AccountingRepository(file);
    try {
      expect(repo.db.prepare("SELECT MAX(version) AS v FROM schema_migrations").get()).toEqual({ v: 52 });
      expect(listSavedReports(repo, "co")).toEqual([]);
      createSavedReport(repo, { companyId: "co", name: "Monthly P&L", reportKey: "profit-and-loss", choices: { divideBy1000: true } });
      expect(repo.db.pragma("foreign_key_check")).toEqual([]);
      expect(verifyAuditChain(repo.db).ok).toBe(true);
    } finally {
      repo.close();
    }
    const again = new AccountingRepository(file);
    try {
      expect(listSavedReports(again, "co").map((r) => [r.name, r.choices])).toEqual([["Monthly P&L", { divideBy1000: true }]]);
    } finally {
      again.close();
    }
  });

  it("is idempotent when the table is already there", () => {
    const db = new Database(file);
    runMigrations(db);
    db.exec("DELETE FROM schema_migrations WHERE version = 51");
    expect(runMigrations(db)).toEqual([51]);
    db.close();
  });
});
