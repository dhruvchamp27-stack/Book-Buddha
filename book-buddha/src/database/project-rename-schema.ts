import type Database from "better-sqlite3";

/**
 * v48 (slice 8.R1, rulings S46-3 / S46-4): the "fair" feature becomes "project" everywhere.
 *
 *   1. `fairs` -> `projects`, `fairs.host_customer_id` -> `projects.customer_id`, and `fair_id` ->
 *      `project_id` on the ten tables that carry the tag. SQLite rewrites every foreign key that
 *      pointed at `fairs`, so nothing else needs touching. No table is rebuilt.
 *   2. `attachments` is rebuilt (the allowed entity types are a CHECK) so 'FAIR' becomes 'PROJECT';
 *      existing rows are copied with the type translated.
 *   3. The account INTER_FAIR_CLEARING becomes INTER_PROJECT_CLEARING: the new row is a copy of the old
 *      one (same class, role, parent, active flag, timestamps), every reference to the old code is
 *      moved over, and the old row is deleted. Amounts are never touched - only the label on a line.
 *      Posted journal lines and chart accounts are protected by triggers (no update of a line's
 *      account, no delete of an account). They are dropped for the length of this step and put back
 *      VERBATIM (their stored SQL) before it ends; the runner's transaction makes it all-or-nothing.
 *   4. `audit_events` is never updated: it is sealed in a hash chain. Old events keep saying "fair".
 *
 * Every step is guarded on its own end state, so a second run - or a run on a database that was
 * half-renamed by hand - changes nothing. The historical migrations v1-v47 are NOT edited: a new
 * database still replays them with the old names, and this migration then renames the result.
 */

const OLD_ACCOUNT = "INTER_FAIR_CLEARING";
const NEW_ACCOUNT = "INTER_PROJECT_CLEARING";
const OLD_ACCOUNT_NAME = "Inter-fair Clearing";
const NEW_ACCOUNT_NAME = "Inter-project Clearing";

/** The tables whose `fair_id` becomes `project_id`. */
const TAGGED_TABLES = [
  "invoices",
  "recurring_invoice_templates",
  "journal_entries",
  "purchase_bills",
  "expenses",
  "stock_movements",
  "internal_transfers",
  "vouchers",
  "bank_statement_lines",
  "bank_rules",
] as const;

/** Triggers that guard history; the account step needs them out of the way, then puts them back. */
const GUARD_TRIGGERS = ["journal_lines_no_update", "chart_accounts_no_delete"] as const;

/** Tables whose rows are never rewritten here: the sealed audit chain and the migration ledger. */
const NEVER_REWRITE = new Set(["audit_events", "schema_migrations"]);

interface ColumnInfo {
  readonly name: string;
  readonly type: string;
}

const quote = (identifier: string): string => `"${identifier.replace(/"/g, '""')}"`;

function tableExists(db: Database.Database, name: string): boolean {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name) !== undefined;
}

function columnsOf(db: Database.Database, table: string): ColumnInfo[] {
  return (db.pragma(`table_info(${quote(table)})`) as Array<{ name: string; type: string }>).map((c) => ({
    name: c.name,
    type: c.type,
  }));
}

function hasColumn(db: Database.Database, table: string, column: string): boolean {
  return columnsOf(db, table).some((c) => c.name === column);
}

function renameColumn(db: Database.Database, table: string, from: string, to: string): void {
  if (!tableExists(db, table)) return;
  if (!hasColumn(db, table, from) || hasColumn(db, table, to)) return;
  db.exec(`ALTER TABLE ${quote(table)} RENAME COLUMN ${quote(from)} TO ${quote(to)}`);
}

function renameTableAndColumns(db: Database.Database): void {
  if (tableExists(db, "fairs") && !tableExists(db, "projects")) {
    db.exec("ALTER TABLE fairs RENAME TO projects");
  }
  renameColumn(db, "projects", "host_customer_id", "customer_id");
  for (const table of TAGGED_TABLES) renameColumn(db, table, "fair_id", "project_id");
}

function rebuildAttachments(db: Database.Database): void {
  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'attachments'").get() as
    | { sql: string }
    | undefined;
  if (row === undefined || !row.sql.includes("'FAIR'")) return;
  db.exec(`
    CREATE TABLE attachments_v48 (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL CHECK(entity_type IN (
        'INVOICE', 'CREDIT_NOTE', 'PURCHASE_BILL', 'EXPENSE', 'CUSTOMER', 'SUPPLIER', 'PROJECT',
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
    INSERT INTO attachments_v48 (id, entity_type, entity_id, original_filename, stored_filename, mime_type, size_bytes, sha256, created_by, created_at)
      SELECT id, CASE entity_type WHEN 'FAIR' THEN 'PROJECT' ELSE entity_type END, entity_id, original_filename, stored_filename, mime_type, size_bytes, sha256, created_by, created_at FROM attachments;
    DROP TABLE attachments;
    ALTER TABLE attachments_v48 RENAME TO attachments;
    CREATE INDEX IF NOT EXISTS idx_attachments_entity ON attachments(entity_type, entity_id);
  `);
}

function renameClearingAccount(db: Database.Database): void {
  const old = db.prepare("SELECT code FROM chart_accounts WHERE code = ?").get(OLD_ACCOUNT);
  if (old === undefined) return;

  // The guard triggers: remember their exact SQL, drop them, and put them back at the end.
  const saved = GUARD_TRIGGERS.map((name) => ({
    name,
    sql: (db.prepare("SELECT sql FROM sqlite_master WHERE type = 'trigger' AND name = ?").get(name) as { sql: string } | undefined)?.sql,
  }));
  for (const t of saved) if (t.sql !== undefined) db.exec(`DROP TRIGGER ${quote(t.name)}`);

  // 1. The new account: a copy of the old row in every column, with the new code (and the new
  //    name, unless the owner already gave the account a name of their own).
  if (db.prepare("SELECT 1 FROM chart_accounts WHERE code = ?").get(NEW_ACCOUNT) === undefined) {
    const columns = columnsOf(db, "chart_accounts").map((c) => c.name);
    const list = columns.map(quote).join(", ");
    const values = columns
      .map((c) => {
        if (c === "code") return "?";
        if (c === "name") return "CASE WHEN name = ? THEN ? ELSE name END";
        return quote(c);
      })
      .join(", ");
    db.prepare(`INSERT INTO chart_accounts (${list}) SELECT ${values} FROM chart_accounts WHERE code = ?`).run(
      NEW_ACCOUNT,
      OLD_ACCOUNT_NAME,
      NEW_ACCOUNT_NAME,
      OLD_ACCOUNT,
    );
  }

  // 2. Every column that holds the old code. Foreign keys to chart_accounts, and any other text
  //    column (opening balances, bank rules, settings...) found by an exact match - never a
  //    pattern - so nothing but the code itself changes. The audit chain stays as it was sealed.
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all() as Array<{ name: string }>;
  for (const { name: table } of tables) {
    if (NEVER_REWRITE.has(table)) continue;
    for (const column of columnsOf(db, table)) {
      if (table === "chart_accounts" && column.name === "code") continue;
      if (/INT|REAL|NUM|FLOA|DOUB|DEC|BOOL|BLOB/i.test(column.type)) continue; // text-affinity columns only
      const hit = db.prepare(`SELECT COUNT(*) AS n FROM ${quote(table)} WHERE ${quote(column.name)} = ?`).get(OLD_ACCOUNT) as { n: number };
      if (hit.n === 0) continue;
      db.prepare(`UPDATE ${quote(table)} SET ${quote(column.name)} = ? WHERE ${quote(column.name)} = ?`).run(NEW_ACCOUNT, OLD_ACCOUNT);
    }
  }

  // 3. The old account goes, then the guards return exactly as they were stored.
  db.prepare("DELETE FROM chart_accounts WHERE code = ?").run(OLD_ACCOUNT);
  for (const t of saved) if (t.sql !== undefined) db.exec(t.sql);
}

export function applyProjectRenameSchema(db: Database.Database): void {
  renameTableAndColumns(db);
  rebuildAttachments(db);
  renameClearingAccount(db);
}
