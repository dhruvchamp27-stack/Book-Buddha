import type Database from "better-sqlite3";
import { dueIssues, type IssueFrequency } from "./issue-calendar.js";
import { priceOn } from "./item-prices.js";

/**
 * Subscription reconciliation (spec 6.5): one row per subscription invoice line, true on any as-of date. READ-ONLY.
 *
 * Sign convention: balancePaise = prepaid - deliveredValue + settled; positive = we still hold the customer's money.
 * toCollectOrPayBackPaise = balance - leftToDeliver; NEGATIVE = to collect, POSITIVE = to pay back.
 * SETTLED = toCollectOrPayBackPaise === 0 && stillToCome === 0 && delivered >= ordered. Settled = invoice settlements (as stored, +/-)
 * minus credit-note settlements (stored > 0).
 *
 * As-of effectiveness (anti-goal 1): a document counts on asOf iff its posting date <= asOf AND NOT (it is
 * cancelled AND its reversal date <= asOf). A cancellation posts its reversal on the day it was cancelled, not on the
 * document's own date, so between the two dates the document still counts - exactly as the ledger does.
 * Posting/reversal dates come from the journal entries themselves (the same dates the ledger sums by); a challan uses
 * challan_date / cancelled_on. DRAFT documents never count.
 */
export interface ReconFilter {
  readonly asOf: string;
  readonly businessId?: string | undefined;
  readonly customerId?: string | undefined;
  readonly itemId?: string | undefined;
  readonly status?: "OPEN" | "SETTLED" | "ALL" | undefined;
}

export interface ReconRow {
  /** null only on the "Not linked to a subscription" row (see UNLINKED_LABEL). */
  invoiceLineId: number | null;
  invoiceId: string | null;
  invoiceNumber: string;
  customerId: string | null;
  customerName: string;
  /** true on the one extra row per business that holds Unearned postings no subscription document made. */
  unlinked: boolean;
  itemId: string | null;
  itemName: string;
  periodFrom: string;
  periodTo: string;
  copiesPerIssue: number;
  issues: number;
  ordered: number;
  due: number;
  delivered: number;
  short: number;
  stillToCome: number;
  prepaidPaise: number;
  deliveredValuePaise: number;
  priceEffectPaise: number;
  settledPaise: number;
  balancePaise: number;
  leftToDeliverPaise: number;
  toCollectOrPayBackPaise: number;
}

interface LineRow {
  line_id: number;
  invoice_id: string;
  number: string;
  customer_id: string;
  customer_name: string;
  item_id: string | null;
  item_name: string | null;
  description: string;
  subscription_from: string;
  subscription_to: string;
  copies_per_issue: number | null;
  issues: number | null;
  frequency_snapshot: IssueFrequency | null;
  quantity: number;
  unit_price_paise: number;
  /** 1 while the invoice itself counts on asOf (posted on or before it, and not yet reversed). */
  invoice_effective: number;
}

/** Unearned Revenue on the ledger on `asOf`: credits minus debits, entries dated on or before it. */
export function unearnedLedgerBalance(db: Database.Database, asOf: string, businessId?: string): number {
  const row = db.prepare(
    `SELECT COALESCE(SUM(jl.credit_paise - jl.debit_paise), 0) AS n
       FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
      WHERE jl.account = 'UNEARNED_REVENUE' AND je.entry_date <= ?${businessId === undefined ? "" : " AND je.business_id = ?"}`,
  ).get(...(businessId === undefined ? [asOf] : [asOf, businessId])) as { n: number };
  return row.n;
}

/** Owner ruling S55-9: Unearned postings made outside a subscription document are shown, never blocked. */
export const UNLINKED_LABEL = "Not linked to a subscription";
/** Journal source types a subscription document posts under (a settlement rides on an invoice or a credit note). */
const SUBSCRIPTION_SOURCES = "'INVOICE', 'CHALLAN', 'CREDIT_NOTE'";

const day = (column: string): string => `substr(${column}, 1, 10)`;

export function subscriptionReconciliation(db: Database.Database, filter: ReconFilter): ReconRow[] {
  const { asOf } = filter;
  const businessSql = filter.businessId === undefined ? "" : " AND i.business_id = ?";
  const businessParams = filter.businessId === undefined ? [] : [filter.businessId];

  // 1. Every line of a finalised/cancelled subscription invoice. A row is shown once ANY effective document of the line
  //    (invoice, challan, settlement carrier) counts on asOf; prepaid counts only while the invoice itself is effective.
  //    (A challan may be dated before its invoice: then the ledger already holds its Dr Unearned and the row must exist.)
  const lines = db.prepare(
    `SELECT l.id AS line_id, i.id AS invoice_id, i.number, i.customer_id, c.name AS customer_name,
            l.item_id, it.name AS item_name, l.description, i.subscription_from, i.subscription_to,
            l.copies_per_issue, l.issues, l.frequency_snapshot, l.quantity, l.unit_price_paise,
            (COALESCE(post.entry_date, ${day("i.invoice_date")}) <= ?
             AND NOT (i.status = 'CANCELLED' AND COALESCE(rev.entry_date, '0000-00-00') <= ?)) AS invoice_effective
       FROM invoice_lines l
       JOIN invoices i ON i.id = l.invoice_id
       JOIN customers c ON c.id = i.customer_id
       LEFT JOIN items it ON it.id = l.item_id
       LEFT JOIN journal_entries post ON post.id = 'je-' || i.id
       LEFT JOIN journal_entries rev ON rev.id = 'je-' || i.id || '-reversal'
      WHERE i.subscription_from IS NOT NULL AND i.status IN ('FINALIZED', 'CANCELLED')
${businessSql}
      ORDER BY i.invoice_date, i.number, l.id`,
  ).all(asOf, asOf, ...businessParams) as LineRow[];

  // 2. Deliveries per line: finalised challans dated <= asOf, plus cancelled ones whose cancel day is after asOf.
  const delivered = new Map<number, { copies: number; value: number; effect: number }>();
  for (const r of db.prepare(
    `SELECT cl.invoice_line_id AS line_id, SUM(cl.copies) AS copies, SUM(cl.amount_paise) AS value,
            SUM(cl.copies * (cl.rate_paise - l.unit_price_paise)) AS effect
       FROM challan_lines cl
       JOIN challans ch ON ch.id = cl.challan_id
       JOIN invoice_lines l ON l.id = cl.invoice_line_id
      WHERE ch.status IN ('FINALIZED', 'CANCELLED') AND ch.challan_date <= ?
        AND NOT (ch.status = 'CANCELLED' AND COALESCE(ch.cancelled_on, '0000-00-00') <= ?)
      GROUP BY cl.invoice_line_id`,
  ).all(asOf, asOf) as Array<{ line_id: number; copies: number; value: number; effect: number }>) {
    delivered.set(r.line_id, { copies: r.copies, value: r.value, effect: r.effect });
  }

  // 3. Settlements per line, signed: invoice +/- as stored, credit note minus (stored > 0). Same effectiveness test.
  const settled = new Map<number, { amount: number; n: number }>();
  for (const r of db.prepare(
    `SELECT line_id, SUM(amount) AS amount, COUNT(*) AS n FROM (
       SELECT s.invoice_line_id AS line_id, s.amount_paise AS amount
         FROM subscription_settlements s
         JOIN invoices i ON i.id = s.document_id
         LEFT JOIN journal_entries post ON post.id = 'je-' || i.id
         LEFT JOIN journal_entries rev ON rev.id = 'je-' || i.id || '-reversal'
        WHERE s.document_type = 'INVOICE' AND i.status IN ('FINALIZED', 'CANCELLED')
          AND COALESCE(post.entry_date, ${day("i.invoice_date")}) <= ?
          AND NOT (i.status = 'CANCELLED' AND COALESCE(rev.entry_date, '0000-00-00') <= ?)
       UNION ALL
       SELECT s.invoice_line_id, -s.amount_paise
         FROM subscription_settlements s
         JOIN credit_notes cn ON cn.id = s.document_id
         LEFT JOIN journal_entries post ON post.id = 'je-credit-note-' || cn.id
         LEFT JOIN journal_entries rev ON rev.id = 'je-credit-note-cancel-' || cn.id
        WHERE s.document_type = 'CREDIT_NOTE' AND cn.status IN ('FINALIZED', 'CANCELLED')
          AND COALESCE(post.entry_date, cn.note_date, '9999-12-31') <= ?
          AND NOT (cn.status = 'CANCELLED' AND COALESCE(rev.entry_date, '0000-00-00') <= ?)
     ) GROUP BY line_id`,
  ).all(asOf, asOf, asOf, asOf) as Array<{ line_id: number; amount: number; n: number }>) {
    settled.set(r.line_id, { amount: r.amount, n: r.n });
  }

  // 4. One price lookup per distinct magazine, not per row.
  const prices = new Map<string, number>();
  const priceOf = (itemId: string | null): number => {
    if (itemId === null) return 0;
    let p = prices.get(itemId);
    if (p === undefined) {
      p = priceOn(db, itemId, asOf);
      prices.set(itemId, p);
    }
    return p;
  };

  const status = filter.status ?? "ALL";
  const rows: ReconRow[] = [];
  for (const l of lines) {
    if (filter.customerId !== undefined && l.customer_id !== filter.customerId) continue;
    if (filter.itemId !== undefined && l.item_id !== filter.itemId) continue;
    const d0 = delivered.get(l.line_id);
    const s0 = settled.get(l.line_id);
    if (l.invoice_effective === 0 && d0 === undefined && s0 === undefined) continue;
    const copiesPerIssue = l.copies_per_issue ?? 1;
    const issues = l.issues ?? Math.floor(l.quantity / copiesPerIssue);
    const ordered = copiesPerIssue * issues;
    const d = delivered.get(l.line_id) ?? { copies: 0, value: 0, effect: 0 };
    // dueIssues counts ISSUES; copies are multiplied in exactly once, here.
    const due = copiesPerIssue * dueIssues(asOf, l.subscription_from, l.subscription_to, l.frequency_snapshot, issues, Math.floor(d.copies / copiesPerIssue));
    const prepaidPaise = l.invoice_effective === 1 ? l.quantity * l.unit_price_paise : 0;
    const settledPaise = s0?.amount ?? 0;
    const balancePaise = prepaidPaise - d.value + settledPaise;
    const leftToDeliverPaise = Math.max(0, ordered - d.copies) * priceOf(l.item_id);
    const stillToCome = ordered - due;
    const toCollectOrPayBackPaise = balancePaise - leftToDeliverPaise;
    // Settled needs the money square AND nothing left to deliver (delivered >= ordered).
    const isSettled = toCollectOrPayBackPaise === 0 && stillToCome === 0 && d.copies >= ordered;
    if (status === "SETTLED" && !isSettled) continue;
    if (status === "OPEN" && isSettled) continue;
    rows.push({
      invoiceLineId: l.line_id, invoiceId: l.invoice_id, invoiceNumber: l.number, customerId: l.customer_id, customerName: l.customer_name,
      unlinked: false,
      itemId: l.item_id, itemName: l.item_name ?? l.description, periodFrom: l.subscription_from, periodTo: l.subscription_to,
      copiesPerIssue, issues, ordered, due, delivered: d.copies, short: Math.max(0, due - d.copies), stillToCome,
      prepaidPaise, deliveredValuePaise: d.value, priceEffectPaise: d.effect, settledPaise, balancePaise, leftToDeliverPaise, toCollectOrPayBackPaise,
    });
  }
  // 5. The extra row: Unearned postings no subscription document made (opening balances, vouchers). One row per business,
  //    shown only while it is not zero, so that the sum of every Balance is the Unearned Revenue ledger. It belongs to no
  //    customer or magazine, so any customer/item filter hides it, and so does a SETTLED-only status filter.
  if (filter.customerId === undefined && filter.itemId === undefined && status !== "SETTLED") {
    for (const u of db.prepare(
      `SELECT je.business_id AS business_id, b.name AS business_name, SUM(jl.credit_paise - jl.debit_paise) AS n
         FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
         LEFT JOIN businesses b ON b.id = je.business_id
        WHERE jl.account = 'UNEARNED_REVENUE' AND je.entry_date <= ? AND je.source_type NOT IN (${SUBSCRIPTION_SOURCES})
          ${filter.businessId === undefined ? "" : "AND je.business_id = ?"}
        GROUP BY je.business_id HAVING n <> 0 ORDER BY b.name`,
    ).all(...(filter.businessId === undefined ? [asOf] : [asOf, filter.businessId])) as Array<{ business_id: string | null; business_name: string | null; n: number }>) {
      rows.push({
        invoiceLineId: null, invoiceId: null, invoiceNumber: "", customerId: null, customerName: UNLINKED_LABEL, unlinked: true,
        itemId: null, itemName: u.business_name ?? "", periodFrom: "", periodTo: "", copiesPerIssue: 0, issues: 0, ordered: 0, due: 0,
        delivered: 0, short: 0, stillToCome: 0, prepaidPaise: 0, deliveredValuePaise: 0, priceEffectPaise: 0, settledPaise: 0,
        balancePaise: u.n, leftToDeliverPaise: 0, toCollectOrPayBackPaise: 0,
      });
    }
  }
  return rows;
}
