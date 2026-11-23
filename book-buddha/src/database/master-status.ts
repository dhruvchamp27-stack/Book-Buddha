import type Database from "better-sqlite3";
import { RepositoryValidationError } from "./errors.js";

/**
 * R14: Active / Inactive on every master (rulings S18-2, S19-3).
 *
 * INACTIVE means hidden AND frozen: the record stays in the database, but no work of any kind can
 * name it until it is reactivated. This module holds the pieces that need only the database handle,
 * so the banking modules (free functions) and the repository share ONE guard and ONE wording:
 *
 *  - `assertMasterActive`   the door check used wherever work names a master;
 *  - `withInactiveAllowed`  the single, explicit bypass (import of pre-opening history rows);
 *  - `fairInactivationReasons` / `accountInactivationReasons`  the open-item checks that need no repository.
 *
 * The open-item checks that need the repository's own reports (balances, credits, stock) live in
 * `AccountingRepository.setMasterActive`, the one guarded path every way of switching `active` uses.
 */

export type MasterKind = "customer" | "supplier" | "item" | "fair" | "account";

export const MASTER_LABEL: Readonly<Record<MasterKind, string>> = {
  customer: "Customer",
  supplier: "Supplier",
  item: "Item",
  fair: "Fair",
  account: "Account",
};

const TABLE: Readonly<Record<MasterKind, { table: string; key: string }>> = {
  customer: { table: "customers", key: "id" },
  supplier: { table: "suppliers", key: "id" },
  item: { table: "items", key: "id" },
  fair: { table: "fairs", key: "id" },
  account: { table: "chart_accounts", key: "code" },
};

export interface MasterRow {
  readonly name: string;
  readonly active: boolean;
}

/** The master's name and state, or undefined when it does not exist. */
export function readMaster(db: Database.Database, kind: MasterKind, id: string): MasterRow | undefined {
  const { table, key } = TABLE[kind];
  const row = db.prepare(`SELECT name, active FROM ${table} WHERE ${key} = ?`).get(id) as
    | { name: string; active: number }
    | undefined;
  return row === undefined ? undefined : { name: row.name, active: row.active === 1 };
}

// The bypass is keyed on the handle so one repository's import cannot loosen another's rules.
const inactiveAllowed = new WeakMap<Database.Database, number>();

/** Runs `fn` with the inactive-master door switched off. ONLY the import of pre-opening history rows uses it. */
export function withInactiveAllowed<T>(db: Database.Database, fn: () => T): T {
  inactiveAllowed.set(db, (inactiveAllowed.get(db) ?? 0) + 1);
  try {
    return fn();
  } finally {
    const left = (inactiveAllowed.get(db) ?? 1) - 1;
    if (left <= 0) inactiveAllowed.delete(db);
    else inactiveAllowed.set(db, left);
  }
}

/** The refusal sentence, defined once so every door and every test sees the same words. */
export function inactiveMessage(kind: MasterKind, name: string, doing: string): string {
  return `${MASTER_LABEL[kind]} '${name}' is inactive. Reactivate it first to ${doing}.`;
}

/**
 * The door check. A missing record is left to the caller's own "was not found" (this returns
 * quietly), so adding the guard never changes an existing not-found message.
 */
export function assertMasterActive(db: Database.Database, kind: MasterKind, id: string, doing: string): void {
  if ((inactiveAllowed.get(db) ?? 0) > 0) return;
  const master = readMaster(db, kind, id);
  if (master !== undefined && !master.active) {
    throw new RepositoryValidationError(inactiveMessage(kind, master.name, doing));
  }
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** The datetime or date a fair ends on, as a plain YYYY-MM-DD, or null. */
const datePart = (value: string | null): string | null => (value === null || value.trim() === "" ? null : value.trim().slice(0, 10));

/** Fair only: its end date must exist and have passed (Q5). `today` is the app's own clock. */
export function fairEndDateReason(endsAt: string | null, today: string): string | undefined {
  const end = datePart(endsAt);
  if (end === null) return "it has no end date: set an end date first";
  if (end >= today) return `it has not ended yet (it ends on ${end}); it can be made inactive after that date`;
  return undefined;
}

/** Draft or quotation documents and active recurring templates that name a fair. */
export function fairOpenReasons(db: Database.Database, fairId: string): string[] {
  const reasons: string[] = [];
  const count = (sql: string): number => (db.prepare(sql).get(fairId) as { n: number }).n;
  const invoices = count("SELECT COUNT(*) AS n FROM invoices WHERE fair_id = ? AND status IN ('DRAFT', 'QUOTATION')");
  const bills = count("SELECT COUNT(*) AS n FROM purchase_bills WHERE fair_id = ? AND status = 'DRAFT'");
  const expenses = count("SELECT COUNT(*) AS n FROM expenses WHERE fair_id = ? AND status = 'DRAFT'");
  const drafts = invoices + bills + expenses;
  if (drafts > 0) reasons.push(`${plural(drafts, "draft or quotation names it", "drafts or quotations name it")}`);
  const recurring = count("SELECT COUNT(*) AS n FROM recurring_invoice_templates WHERE fair_id = ? AND active = 1");
  if (recurring > 0) reasons.push(`${plural(recurring, "active recurring template names it", "active recurring templates name it")}`);
  return reasons;
}

/** One plain-English refusal that names every open thing at once. */
export function inactivationRefusal(kind: MasterKind, name: string, reasons: readonly string[]): RepositoryValidationError {
  return new RepositoryValidationError(
    `${MASTER_LABEL[kind]} '${name}' cannot be made inactive yet. ${reasons.length === 1 ? "Open item" : "Open items"}: ${reasons.join("; ")}. Clear ${reasons.length === 1 ? "it" : "them"} first, then try again.`,
  );
}
