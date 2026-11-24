import type Database from "better-sqlite3";
import { V37_ADDED_ACCOUNTS } from "./chart-accounts-schema.js";

/**
 * v37 (S20-1(4), S21-2..4): the "Discount Allowed" EXPENSE account that a customer settlement
 * discount posts to. No table changes; the discount is read off the receipt's own journal entry.
 * Seeds ONLY the frozen V37 list, never the live chart. Idempotent (INSERT OR IGNORE).
 */
export function applyDiscountAllowedSchema(db: Database.Database): void {
  const now = new Date().toISOString();
  const insert = db.prepare(
    "INSERT OR IGNORE INTO chart_accounts (code, company_id, name, type, role, parent_code, active, created_at, updated_at) VALUES (?, NULL, ?, ?, ?, NULL, 1, ?, ?)",
  );
  for (const account of V37_ADDED_ACCOUNTS) {
    insert.run(account.code, account.name, account.type, account.role ?? null, now, now);
  }
}
