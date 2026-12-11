import type Database from "better-sqlite3";
import { isValidIsoDate } from "../accounting/recurrence.js";
import { RepositoryValidationError } from "./errors.js";
import { todayOf } from "./ist-date.js";
import { assertReportProjectExists } from "./report-filters-sql.js";
import {
  excludedOpeningBalances, existingOn, openCustomerItemRows,
  type OpenCustomerItemRow,
} from "./open-items.js";

/**
 * Session 12, reports 1, 2 and 3: the customer statement, Customer Balance Detail and Collections.
 *
 * Every function takes the `better-sqlite3` handle first. All are ACCRUAL ONLY and read-only.
 *
 * THE ONE DEFINITION. What a customer owes is whatever `openCustomerItemRows` says -- the shared
 * open-items query. Nothing here writes a second "what is owed" query, so these reports cannot
 * disagree with `getReceivables`. The statement adds only the per-document settlement events, read
 * from each document's own settlements, so that the rows under a document always sum to what the
 * shared query says that document has settled.
 *
 * AS-AT. Where a report offers `asAtDate` it carries the codebase's established meaning, shared
 * through `existingOn`: "what is outstanding NOW, excluding documents that did not yet exist on
 * that date." It is NOT the balance as it stood that day. A payment, credit or cancellation made
 * after the date is NOT rolled back.
 *
 * PROJECT FILTER. Opening balances belong to no project, so under a `projectId` they are left out and each
 * report carries `excludedOpeningBalancesPaise`, a disclosure of why the figure is smaller than the
 * consolidated one. An unknown project raises; it never returns an empty report.
 *
 * Figures are integer paise throughout. There are no percentages and no rounding.
 */

// ---------------------------------------------------------------- 1. statement

export type CustomerStatementRowType =
  | "OPENING" | "INVOICE" | "CREDIT_NOTE" | "CREDIT_APPLIED" | "PAYMENT" | "OPENING_RECEIPT"
  // FIX-3c: a customer in credit at the opening date (negative) and a refund of it (positive).
  | "OPENING_CREDIT" | "OPENING_CREDIT_REFUND"
  // S22-3: an opening credit used on an invoice - negative under the invoice it settles, and
  // positive under the opening credit it uses up. The two net to nil, so the closing balance holds.
  | "OPENING_CREDIT_APPLIED" | "OPENING_CREDIT_USED"
  // Option (a), S26-1: a refund of a credit note's credit (positive) and a note's credit used on another
  // invoice (positive, under the note's invoice; its partner CREDIT_APPLIED is negative under the target).
  | "CREDIT_NOTE_REFUND" | "CREDIT_USED";

export interface CustomerStatementRow {
  readonly date: string;
  readonly type: CustomerStatementRowType;
  /** The invoice or opening balance this row belongs to (the document, not the note or payment). */
  readonly documentId: string;
  /** The invoice number, credit note number or "Opening balance" the reader recognises. */
  readonly reference: string;
  /** Signed: a charge is positive, a settlement negative. */
  readonly amountPaise: number;
  readonly balancePaise: number;
  /** True for the entry that reverses a cancelled credit note. Both rows are shown; they net to nil. */
  readonly isReversal: boolean;
}

export interface CustomerStatementDocument {
  readonly documentId: string;
  readonly kind: "INVOICE" | "OPENING";
  readonly number: string;
  readonly date: string;
  readonly totalPaise: number;
  readonly settledPaise: number;
  readonly outstandingPaise: number;
}

export interface CustomerStatementFilter {
  readonly customerId: string;
  readonly businessId?: string;
  readonly projectId?: string;
}

export interface CustomerStatement {
  readonly customerId: string;
  readonly customerName: string;
  readonly rows: readonly CustomerStatementRow[];
  /** Every document on the statement, with the figures the shared open-items query gives it. */
  readonly documents: readonly CustomerStatementDocument[];
  /**
   * Option (a), S26-1: Receivables less Customer Credits for this customer (the sum of the rows). It is
   * negative when we owe them, for example a note whose credit has not been refunded or used.
   */
  readonly closingBalancePaise: number;
  /**
   * Credit notes' refundable part that is neither refunded nor applied: money the BUSINESS owes
   * the customer. Information only: the closing balance already includes it (the note row is the full note).
   */
  readonly unappliedCreditPaise: number;
  /** Opening balances a project filter leaves out (a disclosure). 0 when no project was asked for. */
  readonly excludedOpeningBalancesPaise: number;
}

interface PendingRow extends Omit<CustomerStatementRow, "balancePaise"> {
  /** 0 for a document, 1 for a settlement, so a same-day invoice and receipt read in that order. */
  readonly order: number;
}

/**
 * One customer's account: every invoice, credit note, receipt and refund in date order with a running
 * balance. Option (a), S26-1: one running balance, note and refund as separate rows. A note is a minus
 * row for its full amount (receivable part plus Customer Credits part); a refund of it, or its use on
 * another invoice, is a plus row. A cancelled credit note shows as two rows netting to nil. A cancelled
 * payment, a cancelled refund and an undone use never happened and are not shown.
 */
export function buildCustomerStatement(db: Database.Database, filter: CustomerStatementFilter): CustomerStatement {
  assertReportProjectExists(db, filter.projectId);
  const customer = db.prepare("SELECT name FROM customers WHERE id = ?").get(filter.customerId) as { name: string } | undefined;
  if (customer === undefined) throw new RepositoryValidationError(`Customer ${filter.customerId} was not found.`);

  const documents = openCustomerItemRows(db, { ...filter, includeSettled: true });

  const payments = db.prepare(
    // S21-2: the row settles amount + settlement discount (as the supplier statement does), so the
    // running balance reaches nil when the remainder was given as discount.
    `SELECT p.id, p.amount_paise + COALESCE((SELECT SUM(jl.debit_paise) FROM journal_lines jl
                                              WHERE jl.journal_entry_id = 'je-payment-' || p.id AND jl.account = 'DISCOUNT_ALLOWED'), 0) AS amount_paise,
            date(p.paid_at, '+330 minutes') AS on_date
       FROM payments p WHERE p.invoice_id = ? AND p.cancelled_at IS NULL AND p.before_opening = 0 ORDER BY p.rowid`,
  );
  const applications = db.prepare(
    `SELECT a.id, a.amount_paise, a.applied_on, cn.number
       FROM credit_note_applications a JOIN credit_notes cn ON cn.id = a.credit_note_id
      WHERE a.invoice_id = ? AND a.reversed_on IS NULL ORDER BY a.rowid`,
  );
  // One row per posted entry that moves THIS invoice's receivable or the customer's credit. The amount is
  // the credit to the receivable plus the credit to CUSTOMER_CREDITS: the full note. The account filter is what keeps `je-credit-note-inventory-%` out (it touches INVENTORY and COGS, never the
  // receivable); the note's reversal shares the prefix and is deliberately kept.
  // `accountsSql` is the account list the note's credit is read from: the invoice's own receivable account for a
  // credit invoice; for a paid-at-once (CASH) invoice only CUSTOMER_CREDITS, because a note on one never touches Cash/Bank (A2 slice 2).
  const creditNotesFor = (accountsSql: string) => db.prepare(
    `SELECT je.id AS entry_id, je.entry_date, je.is_reversal, cn.number,
            SUM(jl.credit_paise) - SUM(jl.debit_paise) AS credited
       FROM journal_entries je
       JOIN invoices i ON i.id = je.source_id
       JOIN journal_lines jl ON jl.journal_entry_id = je.id AND jl.account IN (${accountsSql})
       LEFT JOIN credit_notes cn
         ON je.id = 'je-credit-note-' || cn.id OR je.id = 'je-credit-note-cancel-' || cn.id
      WHERE je.source_id = ? AND je.id LIKE 'je-credit-note-%'
      GROUP BY je.id
      ORDER BY MIN(jl.id)`,
  );
  const creditNotes = creditNotesFor("i.payment_account, 'CUSTOMER_CREDITS'");
  const cashCreditNotes = creditNotesFor("'CUSTOMER_CREDITS'");
  // Option (a): live refunds and live uses of a note on this invoice (cancelled / undone ones have no row, S13-1).
  const noteRefunds = db.prepare(
    `SELECT r.id, r.amount_paise, r.refunded_on, cn.number
       FROM credit_note_refunds r JOIN credit_notes cn ON cn.id = r.credit_note_id
      WHERE cn.invoice_id = ? AND cn.before_opening = 0 AND r.cancelled_on IS NULL ORDER BY r.rowid`,
  );
  const noteUses = db.prepare(
    `SELECT a.id, a.amount_paise, a.applied_on, ti.number
       FROM credit_note_applications a
       JOIN credit_notes cn ON cn.id = a.credit_note_id
       JOIN invoices ti ON ti.id = a.invoice_id
      WHERE cn.invoice_id = ? AND cn.before_opening = 0 AND a.reversed_on IS NULL ORDER BY a.rowid`,
  );
  const receipts = db.prepare(
    "SELECT id, amount_paise, received_on FROM opening_balance_receipts WHERE opening_customer_balance_id = ? ORDER BY rowid",
  );
  // S22-3: live uses of an opening credit only; an undone use is not shown (as a cancelled receipt is not).
  const openingCreditUses = db.prepare(
    "SELECT id, amount_paise, applied_on FROM opening_customer_credit_applications WHERE invoice_id = ? AND reversed_on IS NULL ORDER BY rowid",
  );

  const pending: PendingRow[] = [];
  /** The note, refund and credit-use rows hanging off one invoice; `documentId` is that invoice (credit or paid-at-once). */
  const addNoteRows = (id: string, noteStmt: ReturnType<typeof creditNotesFor>): void => {
    for (
      const n of noteStmt.all(id) as Array<{
        entry_id: string; entry_date: string; is_reversal: number; number: string | null; credited: number;
      }>
    ) {
      pending.push({
        date: n.entry_date, type: "CREDIT_NOTE", documentId: id, reference: n.number ?? n.entry_id,
        amountPaise: -n.credited, isReversal: n.is_reversal === 1, order: 1,
      });
    }
    for (const r of noteRefunds.all(id) as Array<{ id: string; amount_paise: number; refunded_on: string; number: string }>) {
      pending.push({ date: r.refunded_on, type: "CREDIT_NOTE_REFUND", documentId: id, reference: r.number, amountPaise: r.amount_paise, isReversal: false, order: 1 });
    }
    for (const u of noteUses.all(id) as Array<{ id: string; amount_paise: number; applied_on: string; number: string }>) {
      pending.push({ date: u.applied_on, type: "CREDIT_USED", documentId: id, reference: u.number, amountPaise: u.amount_paise, isReversal: false, order: 1 });
    }
  };
  // A3 slice 2: a paid-at-once (CASH) invoice has no row of its own, but a note on it sits in Customer Credits
  // until refunded or used, so its note, refund and use rows belong on the statement (closing = Receivables - Customer Credits).
  // Read first, so on a tied date a note sorts before its use.
  const cashWhere = ["i.status = 'FINALIZED'", "i.payment_account <> 'RECEIVABLES'", "i.before_opening = 0", "i.customer_id = ?"];
  const cashParams: string[] = [filter.customerId];
  if (filter.businessId !== undefined) { cashWhere.push("i.business_id = ?"); cashParams.push(filter.businessId); }
  if (filter.projectId !== undefined) { cashWhere.push("i.project_id = ?"); cashParams.push(filter.projectId); }
  const cashInvoices = db.prepare(`SELECT i.id FROM invoices i WHERE ${cashWhere.join(" AND ")} ORDER BY i.created_at`).all(...cashParams) as Array<{ id: string }>;
  for (const c of cashInvoices) addNoteRows(c.id, cashCreditNotes);
  for (const doc of documents) {
    const id = doc.documentId;
    pending.push({
      date: doc.date, type: doc.kind === "INVOICE" ? "INVOICE" : "OPENING", documentId: id,
      reference: doc.number, amountPaise: doc.totalPaise, isReversal: false, order: 0,
    });
    if (doc.kind === "INVOICE") {
      for (const p of payments.all(id) as Array<{ id: string; amount_paise: number; on_date: string }>) {
        pending.push({ date: p.on_date, type: "PAYMENT", documentId: id, reference: doc.number, amountPaise: -p.amount_paise, isReversal: false, order: 1 });
      }
      for (const a of applications.all(id) as Array<{ id: string; amount_paise: number; applied_on: string; number: string }>) {
        pending.push({ date: a.applied_on, type: "CREDIT_APPLIED", documentId: id, reference: a.number, amountPaise: -a.amount_paise, isReversal: false, order: 1 });
      }
      for (const u of openingCreditUses.all(id) as Array<{ id: string; amount_paise: number; applied_on: string }>) {
        pending.push({ date: u.applied_on, type: "OPENING_CREDIT_APPLIED", documentId: id, reference: "Opening credit", amountPaise: -u.amount_paise, isReversal: false, order: 1 });
      }
      addNoteRows(id, creditNotes);
    } else {
      for (const r of receipts.all(id) as Array<{ id: string; amount_paise: number; received_on: string }>) {
        pending.push({ date: r.received_on, type: "OPENING_RECEIPT", documentId: id, reference: doc.number, amountPaise: -r.amount_paise, isReversal: false, order: 1 });
      }
    }
  }
  // FIX-3c: a customer IN CREDIT at the opening date (we owe them) is a negative opening row, and each
  // refund brings it back towards nil. Opening credits belong to no project, so a project filter leaves them
  // out, like opening balances. They are not open items, so `documents` and the receivables lists
  // never carry them; the running balance (and so `closingBalancePaise`) does.
  if (filter.projectId === undefined) {
    const credits = db.prepare(
      `SELECT id, as_at, amount_paise FROM opening_customer_credits
        WHERE customer_id = ? AND reversed_at IS NULL${filter.businessId === undefined ? "" : " AND business_id = ?"}
        ORDER BY created_at, rowid`,
    ).all(...(filter.businessId === undefined ? [filter.customerId] : [filter.customerId, filter.businessId])) as Array<{ id: string; as_at: string; amount_paise: number }>;
    const refunds = db.prepare(
      "SELECT id, amount_paise, refunded_on FROM opening_customer_credit_refunds WHERE opening_customer_credit_id = ? AND cancelled_on IS NULL ORDER BY rowid",
    );
    const uses = db.prepare(
      `SELECT a.amount_paise, a.applied_on, i.number FROM opening_customer_credit_applications a JOIN invoices i ON i.id = a.invoice_id
        WHERE a.opening_customer_credit_id = ? AND a.reversed_on IS NULL ORDER BY a.rowid`,
    );
    for (const c of credits) {
      pending.push({ date: c.as_at, type: "OPENING_CREDIT", documentId: c.id, reference: "Opening credit", amountPaise: -c.amount_paise, isReversal: false, order: 0 });
      for (const r of refunds.all(c.id) as Array<{ id: string; amount_paise: number; refunded_on: string }>) {
        pending.push({ date: r.refunded_on, type: "OPENING_CREDIT_REFUND", documentId: c.id, reference: "Opening credit", amountPaise: r.amount_paise, isReversal: false, order: 1 });
      }
      // S22-3: the credit used up on an invoice. Its partner OPENING_CREDIT_APPLIED row sits under that invoice.
      for (const u of uses.all(c.id) as Array<{ amount_paise: number; applied_on: string; number: string }>) {
        pending.push({ date: u.applied_on, type: "OPENING_CREDIT_USED", documentId: c.id, reference: u.number, amountPaise: u.amount_paise, isReversal: false, order: 1 });
      }
    }
  }
  // Array.prototype.sort is stable, so rows that tie on (date, order) keep the order they were
  // read in: a credit note before its own reversal.
  const sorted = [...pending].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.order - b.order));
  let balance = 0;
  const rows: CustomerStatementRow[] = sorted.map(({ order: _order, ...row }) => {
    balance += row.amountPaise;
    return { ...row, balancePaise: balance };
  });

  return {
    customerId: filter.customerId,
    customerName: customer.name,
    rows,
    documents: documents.map((d) => ({
      documentId: d.documentId, kind: d.kind, number: d.number, date: d.date,
      totalPaise: d.totalPaise, settledPaise: d.settledPaise, outstandingPaise: d.outstandingPaise,
    })),
    closingBalancePaise: balance,
    unappliedCreditPaise: unappliedCredit(db, filter),
    excludedOpeningBalancesPaise: excludedOpeningBalances(db, filter),
  };
}

/**
 * Refundable less refunded less applied, over this customer's FINALIZED credit notes: the same
 * arithmetic as `getCreditNoteBalance`. Scoped by the same business and project as the statement,
 * through the note's own invoice. A cancelled note owes nothing (its entries are reversed).
 */
function unappliedCredit(db: Database.Database, filter: CustomerStatementFilter): number {
  const conditions: string[] = ["cn.status = 'FINALIZED'", "cn.before_opening = 0", "i.customer_id = ?"];
  const params: string[] = [filter.customerId];
  if (filter.businessId !== undefined) { conditions.push("i.business_id = ?"); params.push(filter.businessId); }
  if (filter.projectId !== undefined) { conditions.push("i.project_id = ?"); params.push(filter.projectId); }
  const row = db.prepare(
    `SELECT COALESCE(SUM(cn.refundable_paise
              - COALESCE((SELECT SUM(r.amount_paise) FROM credit_note_refunds r WHERE r.credit_note_id = cn.id AND r.cancelled_on IS NULL), 0)
              - COALESCE((SELECT SUM(a.amount_paise) FROM credit_note_applications a WHERE a.credit_note_id = cn.id AND a.reversed_on IS NULL), 0)), 0) AS total
       FROM credit_notes cn JOIN invoices i ON i.id = cn.invoice_id
      WHERE ${conditions.join(" AND ")}`,
  ).get(...params) as { total: number };
  return row.total;
}

// ---------------------------------------------------------------- 2. balance detail

export interface CustomerBalanceFilter {
  readonly businessId?: string;
  readonly customerId?: string;
  readonly projectId?: string;
  readonly asAtDate?: string;
}

export interface CustomerBalanceItem {
  readonly documentId: string;
  /**
   * S22-3: OPENING_CREDIT is a customer in credit at the opening date (we owe them), shown the
   * QuickBooks way as a MINUS line: total, settled and outstanding are negative, and outstanding is
   * what is still unused and unrefunded. It nets into the customer's subtotal.
   * DEF-5 (S31-4): CREDIT_NOTE is the same minus line for a finalized credit note whose value is not
   * yet refunded or used on another invoice (number = the note's number, project = its invoice's project).
   */
  readonly kind: "INVOICE" | "OPENING" | "OPENING_CREDIT" | "CREDIT_NOTE";
  readonly number: string;
  readonly date: string;
  readonly dueDate: string | null;
  readonly projectId: string | null;
  readonly totalPaise: number;
  readonly settledPaise: number;
  readonly outstandingPaise: number;
}

export interface CustomerBalanceGroup {
  readonly customerId: string;
  readonly customerName: string;
  readonly items: readonly CustomerBalanceItem[];
  /** The sum of this customer's own items. Unapplied credit is NOT netted in. */
  readonly subtotalPaise: number;
}

export interface CustomerBalanceDetail {
  /** The as-at the caller asked for, or null for "now". See the module header for what it means. */
  readonly asAtDate: string | null;
  readonly groups: readonly CustomerBalanceGroup[];
  /**
   * The net of every line: `getReceivables` for the same business, customer and as-at, LESS the
   * unused opening credits (S22-3) and unused credit-note credits (DEF-5). Equals `getReceivables`
   * exactly when neither is open.
   */
  readonly totalPaise: number;
  /** S22-3: the opening-credit minus lines in `totalPaise`, as a negative figure (0 when none). */
  readonly openingCreditsPaise: number;
  /** DEF-5: the credit-note minus lines in `totalPaise`, as a negative figure (0 when none). */
  readonly creditNoteCreditsPaise: number;
  readonly excludedOpeningBalancesPaise: number;
}

function assertAsAt(asAtDate: string | undefined): void {
  if (asAtDate !== undefined && !isValidIsoDate(asAtDate)) {
    throw new RepositoryValidationError("As-at date must be a real date written as YYYY-MM-DD.");
  }
}

/** The open items the two list reports share, in one place so they cannot filter differently. */
function openItemsFor(db: Database.Database, filter: CustomerBalanceFilter): readonly OpenCustomerItemRow[] {
  const items = openCustomerItemRows(db, {
    ...(filter.businessId === undefined ? {} : { businessId: filter.businessId }),
    ...(filter.customerId === undefined ? {} : { customerId: filter.customerId }),
    ...(filter.projectId === undefined ? {} : { projectId: filter.projectId }),
  });
  return existingOn(items, filter.asAtDate);
}

function customerNames(db: Database.Database, ids: Iterable<string>): Map<string, string> {
  const lookup = db.prepare("SELECT name FROM customers WHERE id = ?");
  const names = new Map<string, string>();
  for (const id of ids) names.set(id, (lookup.get(id) as { name: string } | undefined)?.name ?? "(unknown)");
  return names;
}

/**
 * Every customer, and under each one every document still unpaid with what is left on it: the
 * detail behind the A/R total. `asAtDate` means "outstanding now, excluding documents that did not
 * yet exist then", not a historical balance.
 */
export function buildCustomerBalanceDetail(db: Database.Database, filter: CustomerBalanceFilter = {}): CustomerBalanceDetail {
  assertReportProjectExists(db, filter.projectId);
  assertAsAt(filter.asAtDate);
  const items = openItemsFor(db, filter);
  const byCustomer = new Map<string, CustomerBalanceItem[]>();
  for (const item of items) {
    const list = byCustomer.get(item.customerId) ?? [];
    list.push({
      documentId: item.documentId, kind: item.kind, number: item.number, date: item.date,
      dueDate: item.dueDate, projectId: item.projectId, totalPaise: item.totalPaise,
      settledPaise: item.settledPaise, outstandingPaise: item.outstandingPaise,
    });
    byCustomer.set(item.customerId, list);
  }
  const creditLines = openingCreditLines(db, filter);
  for (const { customerId, item } of creditLines) {
    const list = byCustomer.get(customerId) ?? [];
    list.push(item);
    byCustomer.set(customerId, list);
  }
  const noteLines = creditNoteCreditLines(db, filter);
  for (const { customerId, item } of noteLines) {
    const list = byCustomer.get(customerId) ?? [];
    list.push(item);
    byCustomer.set(customerId, list);
  }
  const names = customerNames(db, byCustomer.keys());
  const groups: CustomerBalanceGroup[] = [...byCustomer.entries()]
    .map(([customerId, list]) => ({
      customerId,
      customerName: names.get(customerId) ?? "(unknown)",
      items: [...list].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.documentId.localeCompare(b.documentId))),
      subtotalPaise: list.reduce((sum, item) => sum + item.outstandingPaise, 0),
    }))
    .sort((a, b) => a.customerName.localeCompare(b.customerName) || a.customerId.localeCompare(b.customerId));
  return {
    asAtDate: filter.asAtDate ?? null,
    groups,
    totalPaise: groups.reduce((sum, group) => sum + group.subtotalPaise, 0),
    openingCreditsPaise: creditLines.reduce((sum, line) => sum + line.item.outstandingPaise, 0),
    creditNoteCreditsPaise: noteLines.reduce((sum, line) => sum + line.item.outstandingPaise, 0),
    excludedOpeningBalancesPaise: excludedOpeningBalances(db, filter),
  };
}

/**
 * S22-3: each live opening customer credit with something still unused and unrefunded, as a minus
 * line. Same scoping as the open items: business and customer filters apply; a project filter leaves
 * them out (an opening credit belongs to no project); an as-at leaves out a credit dated after it and,
 * like the open items, reads what is left NOW (a later refund or use is not rolled back).
 */
function openingCreditLines(
  db: Database.Database, filter: CustomerBalanceFilter,
): Array<{ customerId: string; item: CustomerBalanceItem }> {
  if (filter.projectId !== undefined) return [];
  const conditions = ["c.reversed_at IS NULL"];
  const params: string[] = [];
  if (filter.businessId !== undefined) { conditions.push("c.business_id = ?"); params.push(filter.businessId); }
  if (filter.customerId !== undefined) { conditions.push("c.customer_id = ?"); params.push(filter.customerId); }
  if (filter.asAtDate !== undefined) { conditions.push("c.as_at <= ?"); params.push(filter.asAtDate); }
  const rows = db.prepare(
    `SELECT c.id, c.customer_id, c.as_at, c.amount_paise,
            COALESCE((SELECT SUM(r.amount_paise) FROM opening_customer_credit_refunds r WHERE r.opening_customer_credit_id = c.id AND r.cancelled_on IS NULL), 0)
          + COALESCE((SELECT SUM(a.amount_paise) FROM opening_customer_credit_applications a
                       WHERE a.opening_customer_credit_id = c.id AND a.reversed_on IS NULL), 0) AS used_paise
       FROM opening_customer_credits c
      WHERE ${conditions.join(" AND ")}
      ORDER BY c.created_at, c.rowid`,
  ).all(...params) as Array<{ id: string; customer_id: string; as_at: string; amount_paise: number; used_paise: number }>;
  return rows
    .filter((r) => r.amount_paise - r.used_paise > 0)
    .map((r) => ({
      customerId: r.customer_id,
      item: {
        documentId: r.id, kind: "OPENING_CREDIT" as const, number: "Opening credit", date: r.as_at, dueDate: null, projectId: null,
        totalPaise: -r.amount_paise, settledPaise: -r.used_paise, outstandingPaise: -(r.amount_paise - r.used_paise),
      },
    }));
}

/**
 * DEF-5 (S31-4): each FINALIZED credit note with value still unused, as a minus line, so the report
 * agrees with Receivables less Customer Credits. Unused = refundable less live refunds less live
 * applications (the arithmetic of `unappliedCredit` and `getCreditNoteBalance`). Scoped like
 * `unappliedCredit`: business and project through the note's invoice, plus the customer filter. An as-at
 * leaves out a note dated after it and, like the open items, reads what is left NOW.
 */
function creditNoteCreditLines(
  db: Database.Database, filter: CustomerBalanceFilter,
): Array<{ customerId: string; item: CustomerBalanceItem }> {
  const conditions = ["cn.status = 'FINALIZED'", "cn.before_opening = 0"];
  const params: string[] = [];
  if (filter.businessId !== undefined) { conditions.push("i.business_id = ?"); params.push(filter.businessId); }
  if (filter.customerId !== undefined) { conditions.push("i.customer_id = ?"); params.push(filter.customerId); }
  if (filter.projectId !== undefined) { conditions.push("i.project_id = ?"); params.push(filter.projectId); }
  if (filter.asAtDate !== undefined) { conditions.push("cn.note_date <= ?"); params.push(filter.asAtDate); }
  const rows = db.prepare(
    `SELECT cn.id, cn.number, cn.note_date, cn.refundable_paise, i.customer_id, i.project_id,
            COALESCE((SELECT SUM(r.amount_paise) FROM credit_note_refunds r WHERE r.credit_note_id = cn.id AND r.cancelled_on IS NULL), 0)
          + COALESCE((SELECT SUM(a.amount_paise) FROM credit_note_applications a WHERE a.credit_note_id = cn.id AND a.reversed_on IS NULL), 0) AS used_paise
       FROM credit_notes cn JOIN invoices i ON i.id = cn.invoice_id
      WHERE ${conditions.join(" AND ")}
      ORDER BY cn.note_date, cn.rowid`,
  ).all(...params) as Array<{
    id: string; number: string; note_date: string; refundable_paise: number; customer_id: string; project_id: string | null; used_paise: number;
  }>;
  return rows
    .filter((r) => r.refundable_paise - r.used_paise > 0)
    .map((r) => ({
      customerId: r.customer_id,
      item: {
        documentId: r.id, kind: "CREDIT_NOTE" as const, number: r.number, date: r.note_date, dueDate: null, projectId: r.project_id,
        totalPaise: -r.refundable_paise, settledPaise: -r.used_paise, outstandingPaise: -(r.refundable_paise - r.used_paise),
      },
    }));
}

// ---------------------------------------------------------------- 3. collections

export interface CollectionsRow {
  readonly documentId: string;
  readonly kind: "INVOICE" | "OPENING";
  readonly number: string;
  readonly customerId: string;
  readonly customerName: string;
  /** Contact details as held on the customer; null when none was recorded. */
  readonly email: string | null;
  readonly phone: string | null;
  readonly phone2: string | null;
  readonly date: string;
  /** The due date, or else the document's own date (see `dueDateBasis`). */
  readonly dueOn: string;
  /**
   * Which date `dueOn` is. INVOICE_DATE means no due date was set and the document's own date was
   * used (for an opening balance, its as-at date), so it reads as overdue the day after.
   */
  readonly dueDateBasis: "DUE_DATE" | "INVOICE_DATE";
  /** Whole days from `dueOn` to the as-at date; always at least 1 on this report. */
  readonly daysOverdue: number;
  readonly totalPaise: number;
  readonly outstandingPaise: number;
  readonly projectId: string | null;
}

export interface CollectionsReport {
  /** The date overdue was measured against: the caller's, or today in IST. */
  readonly asAtDate: string;
  /** Oldest overdue first: the order the calls are made in. */
  readonly rows: readonly CollectionsRow[];
  readonly totalOverduePaise: number;
  readonly excludedOpeningBalancesPaise: number;
}

/**
 * The chasing list: Customer Balance Detail restricted to documents whose due date is before the
 * as-at date, with the customer's contact details attached.
 *
 * `asAtDate` carries the codebase's established meaning, NOT a historical one: it is "what is
 * outstanding now, excluding documents that did not yet exist on the as-at date, aged to that
 * date". Settlements made after the date are not rolled back. It defaults to today in IST.
 */
export function buildCollectionsReport(db: Database.Database, filter: CustomerBalanceFilter = {}): CollectionsReport {
  assertReportProjectExists(db, filter.projectId);
  assertAsAt(filter.asAtDate);
  const asAtDate = filter.asAtDate ?? todayOf(db);
  const asAtMs = Date.parse(`${asAtDate}T00:00:00.000Z`);
  const contact = db.prepare("SELECT name, email, phone, phone2 FROM customers WHERE id = ?");
  const contacts = new Map<string, { name: string; email: string | null; phone: string | null; phone2: string | null }>();

  const rows: CollectionsRow[] = [];
  // Passed the caller's own date (not the defaulted one), so it filters exactly as Balance Detail does.
  for (const item of openItemsFor(db, filter)) {
    const dueDateBasis = item.dueDate === null ? "INVOICE_DATE" : "DUE_DATE";
    const dueOn = (item.dueDate ?? item.date).slice(0, 10);
    if (!(dueOn < asAtDate)) continue;
    let c = contacts.get(item.customerId);
    if (c === undefined) {
      c = (contact.get(item.customerId) as typeof c) ?? { name: "(unknown)", email: null, phone: null, phone2: null };
      contacts.set(item.customerId, c);
    }
    rows.push({
      documentId: item.documentId, kind: item.kind, number: item.number,
      customerId: item.customerId, customerName: c.name, email: c.email, phone: c.phone, phone2: c.phone2,
      date: item.date, dueOn, dueDateBasis,
      daysOverdue: Math.floor((asAtMs - Date.parse(`${dueOn}T00:00:00.000Z`)) / 86400000),
      totalPaise: item.totalPaise, outstandingPaise: item.outstandingPaise, projectId: item.projectId,
    });
  }
  rows.sort((a, b) => b.daysOverdue - a.daysOverdue || a.customerName.localeCompare(b.customerName) || a.documentId.localeCompare(b.documentId));
  return {
    asAtDate,
    rows,
    totalOverduePaise: rows.reduce((sum, row) => sum + row.outstandingPaise, 0),
    excludedOpeningBalancesPaise: excludedOpeningBalances(db, filter),
  };
}
