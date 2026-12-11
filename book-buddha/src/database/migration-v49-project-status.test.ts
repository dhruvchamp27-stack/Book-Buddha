import Database from "better-sqlite3";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrations, runMigrations } from "./migrations.js";
import { applyProjectStatusSchema } from "./project-status-schema.js";
import { AccountingRepository } from "./repository.js";
import { verifyAuditChain } from "./audit-log.js";

/**
 * v49 (slice 8.0b, P8-Q2): projects get `status` and `notes`. An inactive project becomes COMPLETED, an active one
 * IN_PROGRESS, and `active` stays in step. Proved on a populated v48 FILE database that is then reopened by the app.
 */
const NOW = "2026-01-01T00:00:00.000Z";
let dir: string;
let file: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "bb-v49-"));
  file = path.join(dir, "books.db");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function seedV48File(): void {
  const db = new Database(file);
  db.pragma("foreign_keys = ON");
  runMigrations(db, migrations.filter((m) => m.version <= 48));
  db.exec(`
    INSERT INTO companies (id, name, created_at) VALUES ('co', 'Co', '${NOW}');
    INSERT INTO customers (id, company_id, name, created_at) VALUES ('cu', 'co', 'Host School', '${NOW}');
    INSERT INTO projects (id, company_id, customer_id, name, ends_at, created_at, active) VALUES
      ('p-open', 'co', 'cu', 'Open one', NULL, '${NOW}', 1),
      ('p-shut', 'co', 'cu', 'Shut one', '2025-12-31', '${NOW}', 0);
  `);
  db.close();
}

describe("v49 project status and notes", () => {
  it("upgrades a populated v48 file database: inactive -> COMPLETED, active -> IN_PROGRESS, nothing else moves", () => {
    seedV48File();
    const repo = new AccountingRepository(file);
    try {
      expect(repo.db.prepare("SELECT MAX(version) AS v FROM schema_migrations").get()).toEqual({ v: 50 });
      expect(repo.db.prepare("SELECT id, status, active, notes, name FROM projects ORDER BY id").all()).toEqual([
        { id: "p-open", status: "IN_PROGRESS", active: 1, notes: null, name: "Open one" },
        { id: "p-shut", status: "COMPLETED", active: 0, notes: null, name: "Shut one" },
      ]);
      expect(repo.db.pragma("foreign_key_check")).toEqual([]);
      expect(verifyAuditChain(repo.db).ok).toBe(true);
      expect(repo.listProjects("co", { activeOnly: true }).map((p) => p.id)).toEqual(["p-open"]);
      // Reopen works on the migrated row, and `active` follows.
      repo.setProjectStatus("p-shut", "NOT_STARTED");
      expect(repo.getProject("p-shut")).toMatchObject({ status: "NOT_STARTED", active: true });
      expect(repo.listProjects("co", { activeOnly: true }).map((p) => p.id)).toEqual(["p-open", "p-shut"]);
    } finally {
      repo.close();
    }
    // A second open of the same file is a no-op and keeps the reopened state.
    const again = new AccountingRepository(file);
    try {
      expect(again.getProject("p-shut")).toMatchObject({ status: "NOT_STARTED", active: true });
      expect(again.db.pragma("foreign_key_check")).toEqual([]);
    } finally {
      again.close();
    }
  });

  it("refuses a status outside the four values, and running the v49 body twice changes nothing", () => {
    seedV48File();
    const repo = new AccountingRepository(file);
    try {
      expect(() => repo.db.prepare("UPDATE projects SET status = 'DONE' WHERE id = 'p-open'").run()).toThrow(/CHECK/);
      applyProjectStatusSchema(repo.db);
      expect(repo.getProject("p-shut")).toMatchObject({ status: "COMPLETED", active: false });
    } finally {
      repo.close();
    }
  });

  it("a fresh database has the columns, defaulting a new project to IN_PROGRESS", () => {
    const repo = new AccountingRepository(":memory:");
    try {
      const companyId = repo.createCompany({ name: "Co" });
      const customerId = repo.createCustomer({ companyId, name: "Host" });
      const id = repo.createProject({ companyId, customerId, name: "P" });
      expect(repo.getProject(id)).toMatchObject({ status: "IN_PROGRESS", active: true, notes: null });
    } finally {
      repo.close();
    }
  });
});
