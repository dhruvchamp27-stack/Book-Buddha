import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import { isValidIsoDate } from "../accounting/recurrence.js";
import { appendAuditEvent } from "../database/audit-log.js";
import { RepositoryValidationError } from "../database/errors.js";
import type { IssueFrequency } from "./issue-calendar.js";

export const ISSUE_FREQUENCIES: readonly IssueFrequency[] = ["WEEKLY", "FORTNIGHTLY", "MONTHLY", "QUARTERLY"];

export interface ItemPriceRow {
  readonly id: string;
  readonly pricePaise: number;
  readonly effectiveFrom: string;
}

/** Throws unless `value` is null/undefined or one of the four issue frequencies. */
export function assertIssueFrequency(value: unknown): void {
  if (value === undefined || value === null) return;
  if (!ISSUE_FREQUENCIES.includes(value as IssueFrequency)) {
    throw new RepositoryValidationError("Issue frequency must be weekly, fortnightly, monthly or quarterly.");
  }
}

function requireItem(db: Database.Database, itemId: string): void {
  if (db.prepare("SELECT 1 FROM items WHERE id = ?").get(itemId) === undefined) {
    throw new RepositoryValidationError(`Item ${itemId} was not found.`);
  }
}

/** Finalised (not draft, not cancelled) challans of this item dated on or after `from`. */
function countFinalisedChallansFrom(db: Database.Database, itemId: string, from: string): number {
  const row = db.prepare(
    `SELECT COUNT(DISTINCT c.id) AS n
       FROM challans c JOIN challan_lines l ON l.challan_id = c.id
      WHERE l.item_id = ? AND c.status = 'FINALIZED' AND c.challan_date >= ?`,
  ).get(itemId, from) as { n: number };
  return row.n;
}

/** Price on a date: the latest dated row on or before it, else the item's plain selling price, else 0. */
export function priceOn(db: Database.Database, itemId: string, date: string): number {
  const dated = db.prepare(
    "SELECT price_paise FROM item_prices WHERE item_id = ? AND effective_from <= ? ORDER BY effective_from DESC LIMIT 1",
  ).get(itemId, date) as { price_paise: number } | undefined;
  if (dated !== undefined) return dated.price_paise;
  const item = db.prepare("SELECT selling_price_paise FROM items WHERE id = ?").get(itemId) as
    | { selling_price_paise: number | null }
    | undefined;
  return item?.selling_price_paise ?? 0;
}

/** Every dated price of an item, newest first. */
export function listItemPrices(db: Database.Database, itemId: string): ItemPriceRow[] {
  const rows = db.prepare(
    "SELECT id, price_paise, effective_from FROM item_prices WHERE item_id = ? ORDER BY effective_from DESC",
  ).all(itemId) as Array<{ id: string; price_paise: number; effective_from: string }>;
  return rows.map((r) => ({ id: r.id, pricePaise: r.price_paise, effectiveFrom: r.effective_from }));
}

/**
 * Adds a dated price. `frozenChallans` = finalised challans of this item dated on or after the new date: they keep
 * their frozen rate, so the caller can say so in the save message.
 */
export function addItemPrice(
  db: Database.Database,
  actor: string,
  input: { readonly itemId: string; readonly pricePaise: number; readonly effectiveFrom: string },
): { id: string; frozenChallans: number } {
  requireItem(db, input.itemId);
  if (!Number.isSafeInteger(input.pricePaise) || input.pricePaise < 0) {
    throw new RepositoryValidationError("Price must be a whole number of paise, zero or more.");
  }
  if (typeof input.effectiveFrom !== "string" || !isValidIsoDate(input.effectiveFrom)) {
    throw new RepositoryValidationError("Effective date is not a valid date (use YYYY-MM-DD).");
  }
  const id = randomUUID();
  return db.transaction(() => {
    const clash = db.prepare("SELECT 1 FROM item_prices WHERE item_id = ? AND effective_from = ?").get(input.itemId, input.effectiveFrom);
    if (clash !== undefined) {
      throw new RepositoryValidationError(`This item already has a price from ${input.effectiveFrom}.`);
    }
    const now = new Date().toISOString();
    db.prepare("INSERT INTO item_prices (id, item_id, price_paise, effective_from, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(id, input.itemId, input.pricePaise, input.effectiveFrom, now);
    appendAuditEvent(db, {
      action: "item.price_added", entityId: id, entityType: "item_price", actorId: actor, occurredAt: now,
      afterValues: { itemId: input.itemId, pricePaise: input.pricePaise, effectiveFrom: input.effectiveFrom },
    });
    return { id, frozenChallans: countFinalisedChallansFrom(db, input.itemId, input.effectiveFrom) };
  })();
}

/** Removes a dated price, unless a finalised challan dated on or after it was priced under it. */
export function removeItemPrice(db: Database.Database, actor: string, id: string): void {
  const row = db.prepare("SELECT item_id, price_paise, effective_from FROM item_prices WHERE id = ?").get(id) as
    | { item_id: string; price_paise: number; effective_from: string }
    | undefined;
  if (row === undefined) throw new RepositoryValidationError(`Price ${id} was not found.`);
  db.transaction(() => {
    if (countFinalisedChallansFrom(db, row.item_id, row.effective_from) > 0) {
      throw new RepositoryValidationError(
        `A challan dated ${row.effective_from} or later is already final for this item, so this price cannot be removed.`,
      );
    }
    db.prepare("DELETE FROM item_prices WHERE id = ?").run(id);
    appendAuditEvent(db, {
      action: "item.price_removed", entityId: id, entityType: "item_price", actorId: actor, occurredAt: new Date().toISOString(),
      beforeValues: { itemId: row.item_id, pricePaise: row.price_paise, effectiveFrom: row.effective_from },
    });
  })();
}
