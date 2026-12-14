import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrations, runMigrations } from "./migrations.js";
import { applyProjectRenameSchema } from "./project-rename-schema.js";
import { appendAuditEvent, verifyAuditChain } from "./audit-log.js";

/**
 * v48 (slice 8.R1, S46-3 / S46-4): "fair" becomes "project" in the database. Table, columns, the FAIR
 * attachment type and the INTER_FAIR_CLEARING account. Raw SQL is used to seed the v47 database on
 * purpose: the repository now speaks the new names, and a v47 database still has the old ones.
 *
 * The SQL below deliberately contains the old words: it IS the old database.
 */
const at = (version: number) => migrations.filter((m) => m.version <= version);
const NOW = "2026-01-01T00:00:00.000Z";
const TAGGED = [
  "invoices", "recurring_invoice_templates", "journal_entries", "purchase_bills", "expenses",
  "stock_movements", "internal_transfers", "vouchers", "bank_statement_lines", "bank_rules",
];

let db: Database.Database;
beforeEach(() => {
  db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
});
afterEach(() => db.close());

const columns = (table: string): string[] => (db.pragma(`table_info("${table}")`) as Array<{ name: string }>).map((c) => c.name);
const tables = (): string[] => (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as Array<{ name: string }>).map((r) => r.name);
const trialBalance = (): unknown[] =>
  db.prepare("SELECT account, SUM(debit_paise) AS dr, SUM(credit_paise) AS cr FROM journal_lines GROUP BY account ORDER BY account").all();
const guardTriggers = (): unknown[] =>
  db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND name IN ('journal_lines_no_update', 'chart_accounts_no_delete') ORDER BY name").all();

describe("v48 on a fresh database", () => {
  it("leaves no table, column, index, trigger, CHECK or account that mentions fair", () => {
    runMigrations(db);
    expect(db.prepare("SELECT type, name FROM sqlite_master WHERE (sql LIKE '%fair%' OR name LIKE '%fair%') COLLATE NOCASE").all()).toEqual([]);
    for (const table of tables()) {
      expect(columns(table).filter((c) => /fair/i.test(c)), table).toEqual([]);
    }
    expect(tables()).toContain("projects");
    expect(columns("projects")).toContain("customer_id");
    expect(columns("projects")).not.toContain("host_customer_id");
    for (const table of TAGGED) expect(columns(table), table).toContain("project_id");
    expect(db.prepare("SELECT code, name, type, role FROM chart_accounts WHERE code LIKE 'INTER_%'").all()).toEqual([
      { code: "INTER_PROJECT_CLEARING", name: "Inter-project Clearing", type: "ASSET", role: null },
    ]);
    expect(db.pragma("foreign_key_check")).toEqual([]);
    // The two history guards that v48 lifts for its account step are back, verbatim.
    expect(guardTriggers()).toHaveLength(2);
  });

  it("accepts PROJECT as an attachment type and refuses FAIR", () => {
    runMigrations(db);
    const insert = (id: string, type: string): unknown =>
      db.prepare(
        `INSERT INTO attachments (id, entity_type, entity_id, original_filename, stored_filename, mime_type, size_bytes, sha256, created_by, created_at)
         VALUES (?, ?, 'e1', 'a.pdf', ?, 'application/pdf', 1, 'x', NULL, '${NOW}')`,
      ).run(id, type, `${id}.pdf`);
    expect(() => insert("a1", "PROJECT")).not.toThrow();
    expect(() => insert("a2", "FAIR")).toThrow(/CHECK/);
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name = 'idx_attachments_entity'").get()).toEqual({ name: "idx_attachments_entity" });
  });
});

describe("v48 over a populated v47 database", () => {
  const seedV47 = (): void => {
    runMigrations(db, at(47));
    db.exec(`
      INSERT INTO companies (id, name, created_at) VALUES ('co', 'Co', '${NOW}');
      INSERT INTO businesses (id, company_id, name, created_at) VALUES ('bu', 'co', 'Biz', '${NOW}');
      INSERT INTO customers (id, company_id, name, created_at) VALUES ('cu', 'co', 'Host School', '${NOW}');
      INSERT INTO fairs (id, company_id, host_customer_id, name, created_at) VALUES ('f1', 'co', 'cu', 'Pune Book Fair', '${NOW}');
      INSERT INTO invoices (id, number, business_id, customer_id, fair_id, invoice_date, status, payment_account, created_at)
        VALUES ('inv', 'INV-1', 'bu', 'cu', 'f1', '2026-01-05', 'FINALIZED', 'RECEIVABLES', '${NOW}');
      INSERT INTO attachments (id, entity_type, entity_id, original_filename, stored_filename, mime_type, size_bytes, sha256, created_by, created_at)
        VALUES ('at1', 'FAIR', 'f1', 'rules.pdf', 'at1.pdf', 'application/pdf', 5, 'abc', NULL, '${NOW}'),
               ('at2', 'INVOICE', 'inv', 'scan.pdf', 'at2.pdf', 'application/pdf', 7, 'def', NULL, '${NOW}');
      INSERT INTO journal_entries (id, source_id, description, is_reversal, created_at, source_type, business_id, entry_date, fair_id)
        VALUES ('je1', 'inv', 'clearing', 0, '${NOW}', 'INVOICE', 'bu', '2026-01-06', 'f1');
      INSERT INTO journal_lines (journal_entry_id, account, debit_paise, credit_paise) VALUES
        ('je1', 'INTER_FAIR_CLEARING', 4000, 0), ('je1', 'CASH', 0, 4000);
      INSERT INTO bank_rules (id, company_id, name, priority, active, direction, match_mode, action, target_account, fair_id, created_at, updated_at)
        VALUES ('br1', 'co', 'Rule', 1, 1, 'ANY', 'ALL', 'ADD', 'INTER_FAIR_CLEARING', 'f1', '${NOW}', '${NOW}');
    `);
    appendAuditEvent(db, { action: "FAIR_CREATED", entityId: "f1", occurredAt: NOW, entityType: "fair" });
  };

  it("carries every row over under the new names; balances, links, audit chain and guards are intact", () => {
    seedV47();
    const before = trialBalance();
    const guardsBefore = guardTriggers();
    const chartBefore = db.prepare("SELECT COUNT(*) AS n FROM chart_accounts").get() as { n: number };
    const accountRow = db.prepare("SELECT * FROM chart_accounts WHERE code = 'INTER_FAIR_CLEARING'").get() as Record<string, unknown>;
    const auditBefore = db.prepare("SELECT * FROM audit_events ORDER BY id").all();

    expect(runMigrations(db)).toEqual([48, 49, 50, 51, 52]);

    expect(db.prepare("SELECT id, company_id, customer_id, name, active FROM projects").all()).toEqual([
      { id: "f1", company_id: "co", customer_id: "cu", name: "Pune Book Fair", active: 1 },
    ]);
    expect(db.prepare("SELECT project_id FROM invoices WHERE id = 'inv'").get()).toEqual({ project_id: "f1" });
    expect(db.prepare("SELECT project_id FROM journal_entries WHERE id = 'je1'").get()).toEqual({ project_id: "f1" });
    expect(db.prepare("SELECT project_id, target_account FROM bank_rules WHERE id = 'br1'").get()).toEqual({
      project_id: "f1", target_account: "INTER_PROJECT_CLEARING",
    });
    expect(db.prepare("SELECT id, entity_type, entity_id, original_filename, size_bytes FROM attachments ORDER BY id").all()).toEqual([
      { id: "at1", entity_type: "PROJECT", entity_id: "f1", original_filename: "rules.pdf", size_bytes: 5 },
      { id: "at2", entity_type: "INVOICE", entity_id: "inv", original_filename: "scan.pdf", size_bytes: 7 },
    ]);

    // The account moved, in full: a copy of the old row under the new code and name; the old row is gone.
    expect(db.prepare("SELECT * FROM chart_accounts WHERE code = 'INTER_FAIR_CLEARING'").get()).toBeUndefined();
    expect(db.prepare("SELECT * FROM chart_accounts WHERE code = 'INTER_PROJECT_CLEARING'").get()).toEqual({
      ...accountRow, code: "INTER_PROJECT_CLEARING", name: "Inter-project Clearing",
    });
    expect((db.prepare("SELECT COUNT(*) AS n FROM chart_accounts").get() as { n: number }).n).toBe(chartBefore.n);

    // Not one paisa moved; only the label on the clearing line did.
    expect(trialBalance()).toEqual(before.map((r) => ((r as { account: string }).account === "INTER_FAIR_CLEARING" ? { ...(r as object), account: "INTER_PROJECT_CLEARING" } : r)).sort((a, b) =>
      String((a as { account: string }).account).localeCompare(String((b as { account: string }).account))));
    expect(db.prepare("SELECT account, debit_paise, credit_paise FROM journal_lines WHERE journal_entry_id = 'je1' ORDER BY account").all()).toEqual([
      { account: "CASH", debit_paise: 0, credit_paise: 4000 },
      { account: "INTER_PROJECT_CLEARING", debit_paise: 4000, credit_paise: 0 },
    ]);

    expect(db.pragma("foreign_key_check")).toEqual([]);
    // The sealed audit chain is untouched: same rows, still verifies.
    expect(db.prepare("SELECT * FROM audit_events ORDER BY id").all()).toEqual(auditBefore);
    expect(verifyAuditChain(db).ok).toBe(true);
    // The history guards came back byte-for-byte and still fire.
    expect(guardTriggers()).toEqual(guardsBefore);
    expect(() => db.exec("UPDATE journal_lines SET account = 'CASH' WHERE journal_entry_id = 'je1'")).toThrow(/immutable/);
    expect(() => db.exec("DELETE FROM chart_accounts WHERE code = 'INTER_PROJECT_CLEARING'")).toThrow(/permanent/);
  });

  it("running the migrations again, or the v48 body again, is a no-op", () => {
    seedV47();
    runMigrations(db);
    const snapshot = {
      schema: db.prepare("SELECT type, name, sql FROM sqlite_master ORDER BY type, name").all(),
      chart: db.prepare("SELECT * FROM chart_accounts ORDER BY code").all(),
      lines: db.prepare("SELECT * FROM journal_lines ORDER BY id").all(),
      attachments: db.prepare("SELECT * FROM attachments ORDER BY id").all(),
    };
    expect(runMigrations(db)).toEqual([]);
    expect(() => applyProjectRenameSchema(db)).not.toThrow();
    expect({
      schema: db.prepare("SELECT type, name, sql FROM sqlite_master ORDER BY type, name").all(),
      chart: db.prepare("SELECT * FROM chart_accounts ORDER BY code").all(),
      lines: db.prepare("SELECT * FROM journal_lines ORDER BY id").all(),
      attachments: db.prepare("SELECT * FROM attachments ORDER BY id").all(),
    }).toEqual(snapshot);
  });

  it("keeps an account name the owner already changed", () => {
    runMigrations(db, at(47));
    db.exec("UPDATE chart_accounts SET name = 'Our own clearing' WHERE code = 'INTER_FAIR_CLEARING'");
    runMigrations(db);
    expect(db.prepare("SELECT name FROM chart_accounts WHERE code = 'INTER_PROJECT_CLEARING'").get()).toEqual({ name: "Our own clearing" });
  });
});
