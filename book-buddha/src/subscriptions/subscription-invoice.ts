import type Database from "better-sqlite3";
import { isValidIsoDate } from "../accounting/recurrence.js";
import { RepositoryValidationError } from "../database/errors.js";
import { issueDates, type IssueFrequency } from "./issue-calendar.js";
import { priceOn } from "./item-prices.js";

/** A document is a subscription invoice (or quotation) exactly when it carries a subscription period. */
export function isSubscriptionInvoice(row: { readonly subscriptionFrom?: string | null | undefined }): boolean {
  return row.subscriptionFrom !== undefined && row.subscriptionFrom !== null;
}

/** What the editor fills in for a subscription line: the item's frequency, how many issues the period holds, the rate on the start date. */
export function subscriptionLineDefaults(
  db: Database.Database,
  itemId: string,
  from: string,
  to: string,
): { frequency: IssueFrequency | null; issues: number | null; ratePaise: number } {
  assertPeriod(from, to);
  const frequency = itemFrequency(db, itemId);
  return {
    frequency,
    issues: frequency === null ? null : issueDates(from, to, frequency).length,
    ratePaise: priceOn(db, itemId, from),
  };
}

function itemFrequency(db: Database.Database, itemId: string): IssueFrequency | null {
  const row = db.prepare("SELECT issue_frequency FROM items WHERE id = ?").get(itemId) as
    | { issue_frequency: IssueFrequency | null }
    | undefined;
  if (row === undefined) throw new RepositoryValidationError(`Item ${itemId} was not found.`);
  return row.issue_frequency;
}

function assertPeriod(from: string | undefined, to: string | undefined): void {
  if (from === undefined || to === undefined) {
    throw new RepositoryValidationError("A subscription needs both a start date and an end date.");
  }
  if (!isValidIsoDate(from) || !isValidIsoDate(to)) {
    throw new RepositoryValidationError("The subscription dates must be real dates (YYYY-MM-DD).");
  }
  if (to < from) {
    throw new RepositoryValidationError("The subscription end date is before its start date.");
  }
}

interface SubscriptionLineInput {
  readonly itemId?: string | undefined;
  readonly description: string;
  readonly quantity?: number | undefined;
  readonly unitPricePaise?: number | undefined;
  readonly taxRateBasisPoints?: number | null | undefined;
  readonly copiesPerIssue?: number | undefined;
  readonly issues?: number | undefined;
}

interface SubscriptionDocumentInput {
  readonly subscriptionFrom?: string | undefined;
  readonly subscriptionTo?: string | undefined;
  readonly discountPaise?: number | undefined;
  readonly extraChargePaise?: number | undefined;
  readonly taxType?: string | undefined;
  readonly taxRateBasisPoints?: number | undefined;
  readonly lines: ReadonlyArray<SubscriptionLineInput>;
}

/**
 * Checks a subscription invoice/quotation and fills in what the app works out, so the browser never
 * computes money: issues (from the item's frequency when omitted), quantity = copies x issues, the
 * rate (the dated price on the start date when omitted) and the frequency snapshot. A document with
 * no subscription period comes back untouched (the very same object), and may not carry copies or issues.
 */
export function prepareSubscriptionDocument<T extends SubscriptionDocumentInput>(db: Database.Database, doc: T): T {
  const hasPeriod = doc.subscriptionFrom !== undefined || doc.subscriptionTo !== undefined;
  if (!hasPeriod) {
    if (doc.lines.some((line) => line.copiesPerIssue !== undefined || line.issues !== undefined)) {
      throw new RepositoryValidationError("Copies per issue and issues belong to a subscription: give it a start and an end date.");
    }
    return doc;
  }
  assertPeriod(doc.subscriptionFrom, doc.subscriptionTo);
  const from = doc.subscriptionFrom as string;
  const to = doc.subscriptionTo as string;
  if ((doc.discountPaise ?? 0) !== 0) throw new RepositoryValidationError("A subscription invoice cannot carry a discount.");
  if ((doc.extraChargePaise ?? 0) !== 0) throw new RepositoryValidationError("A subscription invoice cannot carry an extra charge.");
  if ((doc.taxType ?? "NONE") !== "NONE" || (doc.taxRateBasisPoints ?? 0) !== 0) {
    throw new RepositoryValidationError("A subscription invoice carries no tax.");
  }
  if (doc.lines.length === 0) throw new RepositoryValidationError("A subscription invoice needs at least one line.");

  const lines = doc.lines.map((line) => {
    if (line.itemId === undefined) throw new RepositoryValidationError("Every subscription line needs an item.");
    if (line.taxRateBasisPoints !== undefined && line.taxRateBasisPoints !== null && line.taxRateBasisPoints !== 0) {
      throw new RepositoryValidationError("A subscription invoice carries no tax.");
    }
    const copies = line.copiesPerIssue;
    if (copies === undefined || !Number.isInteger(copies) || copies < 1) {
      throw new RepositoryValidationError("Copies per issue must be a whole number, at least 1.");
    }
    const frequency = itemFrequency(db, line.itemId);
    let issues = line.issues;
    if (issues === undefined) {
      if (frequency === null) {
        throw new RepositoryValidationError(`${line.description}: this item has no issue frequency, so enter how many issues the subscription covers (Issues).`);
      }
      issues = issueDates(from, to, frequency).length;
    }
    if (!Number.isInteger(issues) || issues < 1) {
      throw new RepositoryValidationError("Issues must be a whole number, at least 1.");
    }
    const rate = line.unitPricePaise ?? priceOn(db, line.itemId, from);
    if (!Number.isInteger(rate) || rate < 0) {
      throw new RepositoryValidationError("The rate must be a non-negative whole number of paise.");
    }
    return {
      ...line,
      copiesPerIssue: copies,
      issues,
      quantity: copies * issues,
      unitPricePaise: rate,
      ...(frequency === null ? {} : { frequencySnapshot: frequency }),
    };
  });
  return { ...doc, lines };
}

/**
 * Cancel is refused while a finalised challan, or a settlement carried by a live (finalised) invoice
 * or credit note, points at any of the invoice's lines. The message names the document.
 */
export function assertSubscriptionInvoiceCancellable(db: Database.Database, invoiceId: string): void {
  const challan = db.prepare(
    `SELECT c.number FROM challans c WHERE c.invoice_id = ? AND c.status = 'FINALIZED' ORDER BY c.created_at, c.rowid LIMIT 1`,
  ).get(invoiceId) as { number: string } | undefined;
  if (challan !== undefined) {
    throw new RepositoryValidationError(
      `This subscription invoice cannot be cancelled: challan ${challan.number} delivers against it. Cancel the challan first.`,
    );
  }
  const settlement = db.prepare(
    `SELECT s.document_type AS type,
            CASE s.document_type WHEN 'INVOICE' THEN i.number ELSE cn.number END AS number
       FROM subscription_settlements s
       JOIN invoice_lines l ON l.id = s.invoice_line_id
       LEFT JOIN invoices i ON s.document_type = 'INVOICE' AND i.id = s.document_id AND i.status = 'FINALIZED'
       LEFT JOIN credit_notes cn ON s.document_type = 'CREDIT_NOTE' AND cn.id = s.document_id AND cn.status = 'FINALIZED'
      WHERE l.invoice_id = ? AND (i.id IS NOT NULL OR cn.id IS NOT NULL)
      ORDER BY s.created_at, s.rowid LIMIT 1`,
  ).get(invoiceId) as { type: string; number: string } | undefined;
  if (settlement !== undefined) {
    const noun = settlement.type === "INVOICE" ? "invoice" : "credit note";
    throw new RepositoryValidationError(
      `This subscription invoice cannot be cancelled: ${noun} ${settlement.number} settles against it. Cancel that ${noun} first.`,
    );
  }
}
