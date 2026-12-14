import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import type { SubscriptionSettlement } from "../accounting/types.js";
import { RepositoryValidationError } from "../database/errors.js";

export type { SubscriptionSettlement } from "../accounting/types.js";

export type SettlementDocumentType = "INVOICE" | "CREDIT_NOTE";

/** What an invoice or credit note's "previous subscription balance" lines add up to, in paise (signed as entered). */
export function settlementTotalPaise(settlements: readonly SubscriptionSettlement[] | undefined): number {
  return (settlements ?? []).reduce((sum, s) => sum + s.amountPaise, 0);
}

/** The settlement lines a stored invoice or credit note carries, in the order they were entered. */
export function readSettlements(db: Database.Database, type: SettlementDocumentType, documentId: string): SubscriptionSettlement[] {
  return (db
    .prepare("SELECT invoice_line_id, amount_paise FROM subscription_settlements WHERE document_type = ? AND document_id = ? ORDER BY rowid")
    .all(type, documentId) as Array<{ invoice_line_id: number; amount_paise: number }>)
    .map((row) => ({ invoiceLineId: row.invoice_line_id, amountPaise: row.amount_paise }));
}

/** Replaces a document's settlement lines (a draft is edited in place; a finalised document is never re-saved). */
export function replaceSettlements(
  db: Database.Database,
  type: SettlementDocumentType,
  documentId: string,
  settlements: readonly SubscriptionSettlement[] | undefined,
): void {
  db.prepare("DELETE FROM subscription_settlements WHERE document_type = ? AND document_id = ?").run(type, documentId);
  const insert = db.prepare(
    "INSERT INTO subscription_settlements (id, document_type, document_id, invoice_line_id, amount_paise, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  );
  const createdAt = new Date().toISOString();
  for (const s of settlements ?? []) insert.run(randomUUID(), type, documentId, s.invoiceLineId, s.amountPaise, createdAt);
}

export interface SettlementCheck {
  readonly type: SettlementDocumentType;
  readonly customerId: string;
  readonly businessId: string;
  readonly settlements: readonly SubscriptionSettlement[] | undefined;
  /** An invoice: the carrying invoice's own id. It may settle OTHER subscription invoices' lines, never its own. */
  readonly carrierInvoiceId?: string;
  /** An invoice: true for a quotation (settlements belong on an invoice). */
  readonly carrierIsQuotation?: boolean;
  /** A credit note: the invoice it is raised against; every settled line must belong to it. */
  readonly creditNoteInvoiceId?: string;
}

/**
 * The rules for "Previous subscription balance" lines, checked at save AND again at finalise:
 * each names ONE line of a FINALISED subscription invoice of the same customer (and business); an invoice may
 * collect (+) or give back (-), a credit note takes positive amounts only; no cap; several per line are fine.
 */
export function assertSettlementsValid(db: Database.Database, check: SettlementCheck): void {
  const settlements = check.settlements ?? [];
  if (settlements.length === 0) return;
  if (check.carrierIsQuotation === true) {
    throw new RepositoryValidationError("A previous subscription balance goes on an invoice, not a quotation.");
  }
  for (const s of settlements) {
    if (!Number.isInteger(s.invoiceLineId) || !Number.isInteger(s.amountPaise) || s.amountPaise === 0) {
      throw new RepositoryValidationError("A previous subscription balance needs a subscription line and a non-zero amount in whole paise.");
    }
    if (check.type === "CREDIT_NOTE" && s.amountPaise < 0) {
      throw new RepositoryValidationError("A credit note can only reduce a subscription balance; to collect more, put the balance on an invoice.");
    }
    const target = db.prepare(
      `SELECT i.id AS invoice_id, i.number, i.status, i.customer_id, i.business_id, i.subscription_from
         FROM invoice_lines l JOIN invoices i ON i.id = l.invoice_id WHERE l.id = ?`,
    ).get(s.invoiceLineId) as
      | { invoice_id: string; number: string; status: string; customer_id: string; business_id: string; subscription_from: string | null }
      | undefined;
    if (target === undefined) {
      throw new RepositoryValidationError("That previous subscription balance names a line that does not exist.");
    }
    if (target.subscription_from === null || target.status !== "FINALIZED") {
      throw new RepositoryValidationError(`A previous subscription balance must name a line of a finalised subscription invoice; ${target.number} is not one.`);
    }
    if (target.customer_id !== check.customerId || target.business_id !== check.businessId) {
      throw new RepositoryValidationError(`Invoice ${target.number} belongs to another customer, so its balance cannot be settled here (same customer only).`);
    }
    if (check.carrierInvoiceId !== undefined && target.invoice_id === check.carrierInvoiceId) {
      throw new RepositoryValidationError("An invoice cannot settle its own subscription lines; a previous subscription balance names an earlier invoice.");
    }
    if (check.creditNoteInvoiceId !== undefined && target.invoice_id !== check.creditNoteInvoiceId) {
      throw new RepositoryValidationError(`A credit note settles the subscription invoice it is raised against; this line is on ${target.number}.`);
    }
  }
}
