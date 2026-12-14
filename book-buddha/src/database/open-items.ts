import type Database from "better-sqlite3";

/**
 * THE SHARED OPEN-ITEMS QUERY — the single definition of "what a customer still owes".
 *
 * Moved out of `repository.ts` in session 12, UNCHANGED, for one reason: the customer statement,
 * balance detail and collections reports live in a `reports-*.ts` module that takes the database
 * handle first, and they must read THIS query rather than re-deriving settlement from `payments`.
 * A report that re-derives it is a report that can disagree with the ledger. `repository.ts` now
 * delegates here, so `getReceivables`, `getReceivablesAgeing` and `getOpenCustomerItems` still
 * read exactly what they always did.
 */

/** One open item of a customer: an invoice or an opening balance. See getOpenCustomerItems. */
export interface OpenCustomerItem {
  readonly documentId: string;
  readonly kind: "INVOICE" | "OPENING";
  readonly date: string;
  /** Payments, applied credit and credit notes (invoice), or receipts (opening balance). */
  readonly settledPaise: number;
  readonly totalPaise: number;
  readonly outstandingPaise: number;
  readonly customerId: string;
  readonly businessId: string;
}

export interface OpenItemFilter {
  readonly businessId?: string;
  readonly customerId?: string;
  /**
   * Project-wise A/R. Design Document line 366 names A/R as viewable project by project. The filter is
   * on `invoices.project_id`, which is on the invoice itself, so no journal join is needed.
   *
   * OPENING BALANCES ARE EXCLUDED under a project filter, and that is the right answer, not a
   * gap: `opening_customer_balances` has no `project_id` and should not have one, because an
   * opening balance is what the customer owed before the books began and cannot belong to a
   * project that happened afterwards. A project-wise total is therefore SMALLER than the
   * consolidated total by those openings, so every project-filtered report must show
   * `excludedOpeningBalancesPaise` (see `excludedOpeningBalances` below) rather than let a
   * real receivable vanish quietly.
   */
  readonly projectId?: string;
  /**
   * Keep documents that are fully settled. The default (false) is an OPEN-ITEM list, which is
   * right for receivables and ageing and wrong for a statement: a statement that dropped the
   * invoice a customer has paid would not show the payment either, and would not add up.
   */
  readonly includeSettled?: boolean;
}

/** The internal row: everything above plus the detail only the reports and getReceivables need. */
export type OpenCustomerItemRow = OpenCustomerItem & {
  readonly number: string;
  readonly paidPaise: number;
  readonly creditedPaise: number;
  /** The project this invoice was tagged to, or null. Always null for an opening balance. */
  readonly projectId: string | null;
  /** The invoice's agreed due date, or null when none was set. Null for an opening balance. */
  readonly dueDate: string | null;
};

export function openCustomerItemRows(
  db: Database.Database,
  filter: OpenItemFilter,
): OpenCustomerItemRow[] {
  const where = (alias: string): { sql: string; params: string[] } => ({
    sql: (filter.businessId === undefined ? "" : ` AND ${alias}.business_id = ?`) + (filter.customerId === undefined ? "" : ` AND ${alias}.customer_id = ?`),
    params: [...(filter.businessId === undefined ? [] : [filter.businessId]), ...(filter.customerId === undefined ? [] : [filter.customerId])],
  });
  const base = where("i");
  const invoiceWhere = {
    sql: base.sql + (filter.projectId === undefined ? "" : " AND i.project_id = ?"),
    params: [...base.params, ...(filter.projectId === undefined ? [] : [filter.projectId])],
  };
  const rows = db
    .prepare(
      `SELECT i.id, i.number, i.business_id, i.customer_id, i.project_id, i.due_date,
              -- The date this document bears. Session 12 replaced a fallback to i.created_at
              -- with a fallback to the POSTED entry's own date. created_at is a UTC TIMESTAMP,
              -- so for an invoice with no invoice_date it dated the document by the UTC
              -- calendar (a day early for anything posted between 00:00 and 05:29 IST) and
              -- disagreed with the ledger whenever a draft was finalized later than it was
              -- written. The posted date is invoice_date or else today in IST at finalisation
              -- (repository.invoiceEntryDate), which is what the journal, the P&L and the
              -- General Ledger all show. The third fallback cannot normally be reached and
              -- only guarantees this column is never a timestamp.
              COALESCE(i.invoice_date, je.entry_date, date(i.created_at, '+330 minutes'))
                AS invoice_date,
              i.tax_rate_basis_points,
              -- I-2: tax is rounded per rate group and the invoice carries a stored rupee round-off, so
              -- the total is read off the invoice's own POSTED entry (what the customer was billed).
              -- The old single-rate formula plus the stored round-off is only the fallback for an
              -- invoice with no entry.
              COALESCE(
                (SELECT SUM(jl.debit_paise) FROM journal_lines jl
                  WHERE jl.journal_entry_id = 'je-' || i.id AND jl.account = i.payment_account),
                (SUM(il.quantity * il.unit_price_paise) - i.discount_paise + i.extra_charge_paise)
                  + ROUND((SUM(il.quantity * il.unit_price_paise) - i.discount_paise + i.extra_charge_paise) * i.tax_rate_basis_points / 10000.0)
                  + i.round_off_paise) AS total_paise,
              COALESCE((SELECT SUM(p.amount_paise) FROM payments p WHERE p.invoice_id = i.id AND p.cancelled_at IS NULL AND p.before_opening = 0), 0)
                -- S21-2: a live receipt's settlement discount (Dr DISCOUNT_ALLOWED on its entry) settles the invoice too.
                + COALESCE((SELECT SUM(jl.debit_paise) FROM payments p
                              JOIN journal_lines jl ON jl.journal_entry_id = 'je-payment-' || p.id AND jl.account = 'DISCOUNT_ALLOWED'
                             WHERE p.invoice_id = i.id AND p.cancelled_at IS NULL AND p.before_opening = 0), 0)
                + COALESCE((SELECT SUM(a.amount_paise) FROM credit_note_applications a WHERE a.invoice_id = i.id AND a.reversed_on IS NULL), 0)
                -- S22-3: an opening credit used on the invoice settles it like a receipt (an undone use does not).
                + COALESCE((SELECT SUM(oa.amount_paise) FROM opening_customer_credit_applications oa
                             WHERE oa.invoice_id = i.id AND oa.reversed_on IS NULL), 0) AS paid_paise
         FROM invoices i
         -- LEFT: a settlement-only invoice has no item lines and must still be owed (its total comes from the entry).
         LEFT JOIN invoice_lines il ON il.invoice_id = i.id
         -- Every FINALIZED invoice has this entry; LEFT so a missing one cannot silently
         -- drop the invoice from what the customer owes.
         LEFT JOIN journal_entries je ON je.id = 'je-' || i.id
         -- before_opening is always 0 since S21-3 (everything posts; the v33 column is never
         -- written), so this filter keeps every invoice. Kept as a guard.
         WHERE i.status = 'FINALIZED' AND i.payment_account = 'RECEIVABLES' AND i.before_opening = 0${invoiceWhere.sql}
         GROUP BY i.id
         ORDER BY i.created_at`,
    )
    .all(...invoiceWhere.params) as Array<{
      id: string; number: string; business_id: string; customer_id: string; invoice_date: string;
      project_id: string | null; due_date: string | null;
      tax_rate_basis_points: number; total_paise: number; paid_paise: number;
    }>;
  // Credit notes, read from the POSTED journal exactly as invoiceCreditedPaise does, so the
  // list and the payment cap can never disagree. Recomputing from the note lines would drift
  // the moment a note's tax is clamped. SAME DEFECT as recordPayment's cap: without this, an
  // invoice that has been fully credited still appeared on the receivables list as owed.
  const creditedByInvoice = new Map<string, number>();
  for (
    const note of db
      .prepare(
        `SELECT je.source_id AS invoice_id,
                COALESCE(SUM(jl.credit_paise), 0) - COALESCE(SUM(jl.debit_paise), 0) AS credited
           FROM journal_lines jl
           JOIN journal_entries je ON je.id = jl.journal_entry_id
           JOIN invoices i ON i.id = je.source_id
          WHERE je.id LIKE 'je-credit-note-%' AND jl.account = i.payment_account
          GROUP BY je.source_id`,
      )
      .all() as Array<{ invoice_id: string; credited: number }>
  ) {
    creditedByInvoice.set(note.invoice_id, note.credited);
  }
  const items: OpenCustomerItemRow[] = [];
  for (const row of rows) {
    const creditedPaise = creditedByInvoice.get(row.id) ?? 0;
    items.push({
      documentId: row.id, kind: "INVOICE", date: row.invoice_date, totalPaise: row.total_paise,
      settledPaise: row.paid_paise + creditedPaise, outstandingPaise: row.total_paise - creditedPaise - row.paid_paise,
      customerId: row.customer_id, businessId: row.business_id,
      number: row.number, paidPaise: row.paid_paise, creditedPaise,
      projectId: row.project_id, dueDate: row.due_date,
    });
  }
  // Under a project filter there are no opening balances to report: see OpenItemFilter.projectId.
  const openingWhere = where("b");
  for (
    const b of filter.projectId !== undefined ? [] : db
      .prepare(
        `SELECT b.id, b.business_id, b.customer_id, b.as_at, b.amount_paise,
                COALESCE((SELECT SUM(r.amount_paise) FROM opening_balance_receipts r WHERE r.opening_customer_balance_id = b.id), 0) AS received_paise
           FROM opening_customer_balances b
          WHERE b.reversed_at IS NULL${openingWhere.sql}
          ORDER BY b.created_at, b.rowid`,
      )
      .all(...openingWhere.params) as Array<{
      id: string; business_id: string; customer_id: string; as_at: string; amount_paise: number; received_paise: number;
    }>
  ) {
    items.push({
      documentId: b.id, kind: "OPENING", date: b.as_at, totalPaise: b.amount_paise, settledPaise: b.received_paise,
      outstandingPaise: b.amount_paise - b.received_paise, customerId: b.customer_id, businessId: b.business_id,
      number: "Opening balance", paidPaise: b.received_paise, creditedPaise: 0,
      projectId: null, dueDate: null,
    });
  }
  return filter.includeSettled === true ? items : items.filter((item) => item.outstandingPaise > 0);
}

/**
 * Documents that existed on the as-at date. With no date, `rows` is returned unchanged.
 *
 * THE ESTABLISHED AS-AT MEANING, and the only one this codebase has: "what is outstanding NOW,
 * excluding documents that did not yet exist on that date." It is NOT the balance as it stood
 * that day -- settlements, cancellations and reversals made after the date are NOT rolled back.
 *
 * This is deliberately the same comparison `buildAgeingReport` and `getReceivables` make in
 * `repository.ts` (`date.slice(0, 10) > asAtDate` drops the row, and only when the caller asked
 * for a date), which is why it is shared: two reports that each wrote their own filter would
 * drift apart, and then disagree about who owes what.
 */
export function existingOn<T extends { readonly date: string }>(
  rows: readonly T[],
  asAtDate?: string,
): readonly T[] {
  if (asAtDate === undefined) return rows;
  return rows.filter((row) => row.date.slice(0, 10) <= asAtDate);
}

/**
 * What a project-filtered A/R figure leaves out: the opening balances still outstanding for the
 * same business and customer. Not a receivable that went missing -- one that belongs to no
 * project. Every project-filtered report shows this so the difference from the consolidated total is
 * visible and nobody reads it as a shortfall.
 *
 * Returns 0 when no project was asked for, because then nothing was excluded.
 */
export function excludedOpeningBalances(db: Database.Database, filter: OpenItemFilter): number {
  if (filter.projectId === undefined) return 0;
  return openCustomerItemRows(db, {
    ...(filter.businessId === undefined ? {} : { businessId: filter.businessId }),
    ...(filter.customerId === undefined ? {} : { customerId: filter.customerId }),
  })
    .filter((item) => item.kind === "OPENING")
    .reduce((sum, item) => sum + item.outstandingPaise, 0);
}
