/**
 * Read-only views over invoices and credit notes for the Phase 4-5 screens: document totals, list
 * amounts and status, the list summary, customer credits and returnable quantities.
 *
 * NOTHING here writes, and NOTHING here decides a money figure on its own: totals come from the
 * engine (`computeTaxBreakdown`, `invoiceTotalsFor`, `effectiveLineRate`), balances from the
 * repository's own private figures (via `getInvoiceSettlement`, which `recordPayment`'s overpayment
 * check and the credit-note split also use), credit-note balances from `getCreditNoteBalance`.
 * Integer paise everywhere; dates are ISO.
 */
import { computeTaxBreakdown, effectiveLineRate, invoiceTotalsFor } from "../accounting/engine.js";
import { settlementTotalPaise } from "../subscriptions/settlements.js";
import type { SubscriptionSettlement } from "../accounting/types.js";
import type { CreditNoteLine, Invoice, InvoiceTaxType } from "../accounting/types.js";
import type { PurchaseBillInput } from "./purchasing-types.js";
import { RepositoryNotFoundError, RepositoryValidationError } from "./errors.js";
import type { AccountingRepository } from "./repository.js";

// ---------------------------------------------------------------- totals

export interface TotalsGroup {
  readonly rateBasisPoints: number;
  readonly taxablePaise: number;
  readonly taxPaise: number;
  readonly cgstPaise: number;
  readonly sgstPaise: number;
  readonly igstPaise: number;
}

export interface InvoiceTotals {
  readonly subtotalPaise: number;
  readonly discountPaise: number;
  readonly extraChargePaise: number;
  readonly taxablePaise: number;
  readonly taxType: InvoiceTaxType;
  /** One per input line, in order: quantity x unit price. */
  readonly lines: ReadonlyArray<{ readonly amountPaise: number }>;
  readonly groups: readonly TotalsGroup[];
  readonly taxPaise: number;
  /** Lines + tax + previous subscription balances, before the rupee round-off. */
  readonly preRoundTotalPaise: number;
  /** Magazine subscriptions: the net of the previous subscription balances inside the total (absent when none). */
  readonly subscriptionSettlementsPaise?: number;
  readonly roundOffPaise: number;
  readonly totalPaise: number;
}

/** The engine's one halving rule (groupTaxLines): CGST = floor(tax / 2), SGST = the rest; IGST = all; NONE = zeros. */
export function splitTax(taxType: InvoiceTaxType, taxPaise: number): { cgstPaise: number; sgstPaise: number; igstPaise: number } {
  if (taxType === "IGST") return { cgstPaise: 0, sgstPaise: 0, igstPaise: taxPaise };
  if (taxType === "CGST_SGST") {
    const cgstPaise = Math.floor(taxPaise / 2);
    return { cgstPaise, sgstPaise: taxPaise - cgstPaise, igstPaise: 0 };
  }
  return { cgstPaise: 0, sgstPaise: 0, igstPaise: 0 };
}

/** Totals for `invoice` with the given round-off. Does not validate; callers decide that. */
function totalsWith(invoice: Invoice, roundOffPaise: number): InvoiceTotals {
  const taxType = invoice.taxType ?? "NONE";
  const discountPaise = invoice.discountPaise ?? 0;
  const extraChargePaise = invoice.extraChargePaise ?? 0;
  const breakdown = computeTaxBreakdown({
    lines: invoice.lines, discountPaise, extraChargePaise, taxType, documentRateBasisPoints: invoice.taxRateBasisPoints ?? 0,
  });
  const settlementPaise = settlementTotalPaise(invoice.subscriptionSettlements);
  return {
    subtotalPaise: breakdown.subtotalPaise,
    discountPaise,
    extraChargePaise,
    taxablePaise: breakdown.taxablePaise,
    taxType,
    lines: invoice.lines.map((line) => ({ amountPaise: line.quantity * line.unitPricePaise })),
    groups: breakdown.groups.map((group) => ({
      rateBasisPoints: group.rateBasisPoints,
      taxablePaise: group.taxablePaise,
      taxPaise: group.taxPaise,
      ...splitTax(taxType, group.taxPaise),
    })),
    taxPaise: breakdown.taxPaise,
    preRoundTotalPaise: breakdown.preRoundTotalPaise + settlementPaise,
    ...(settlementPaise === 0 ? {} : { subscriptionSettlementsPaise: settlementPaise }),
    roundOffPaise,
    totalPaise: breakdown.preRoundTotalPaise + settlementPaise + roundOffPaise,
  };
}

/** What an invoice WOULD total (nothing saved). Throws the engine's AccountingError when it refuses. */
export function previewInvoiceTotals(invoice: Invoice): InvoiceTotals {
  const { roundOffPaise } = invoiceTotalsFor(invoice); // validates, and works out the round-off finalizing would store
  return totalsWith(invoice, roundOffPaise);
}

/**
 * Totals of a stored invoice. A FINALIZED or CANCELLED one uses the round-off STORED at finalize (never
 * recomputed); a DRAFT or QUOTATION shows what finalizing would store, or `null` when it cannot be totalled yet.
 */
export function storedInvoiceTotals(invoice: Invoice): InvoiceTotals | null {
  try {
    if (invoice.status === "DRAFT" || invoice.status === "QUOTATION") return previewInvoiceTotals(invoice);
    return totalsWith(invoice, invoice.roundOffPaise ?? 0);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- invoice money and list status

export type ListStatus = "DRAFT" | "ISSUED" | "PARTLY_PAID" | "PAID" | "CANCELLED" | "QUOTATION";

export interface InvoiceMoney {
  readonly totalPaise: number;
  readonly paidPaise: number;
  readonly creditedPaise: number;
  readonly balanceDuePaise: number;
  readonly listStatus: ListStatus;
}

export function invoiceMoney(repository: AccountingRepository, invoice: Invoice): InvoiceMoney {
  if (invoice.status === "DRAFT" || invoice.status === "QUOTATION") {
    return { totalPaise: storedInvoiceTotals(invoice)?.totalPaise ?? 0, paidPaise: 0, creditedPaise: 0, balanceDuePaise: 0, listStatus: invoice.status };
  }
  const settlement = repository.getInvoiceSettlement(invoice);
  if (invoice.status === "CANCELLED") return { ...settlement, listStatus: "CANCELLED" };
  const listStatus: ListStatus = settlement.balanceDuePaise === 0
    ? "PAID"
    : settlement.paidPaise + settlement.creditedPaise > 0 ? "PARTLY_PAID" : "ISSUED";
  return { ...settlement, listStatus };
}

const DAY_MS = 86_400_000;
const dayNumber = (iso: string): number => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / DAY_MS;

/** Whole days from `dueDate` to `today` when the due date has passed; otherwise null. */
export function daysPastDue(dueDate: string | undefined, today: string): number | null {
  if (dueDate === undefined) return null;
  const days = dayNumber(today) - dayNumber(dueDate);
  return days > 0 ? days : null;
}

const isOpen = (money: InvoiceMoney): boolean => money.listStatus === "ISSUED" || money.listStatus === "PARTLY_PAID";

const INVOICE_STATUSES = ["DRAFT", "FINALIZED", "CANCELLED", "QUOTATION"] as const;
type InvoiceStatusFilter = (typeof INVOICE_STATUSES)[number];

export function listInvoiceRows(
  repository: AccountingRepository,
  filter: { businessId?: string | undefined; customerId?: string | undefined; projectId?: string | undefined; status?: string | undefined },
) {
  if (filter.status !== undefined && !(INVOICE_STATUSES as readonly string[]).includes(filter.status)) {
    throw new RepositoryValidationError("status must be DRAFT, FINALIZED, CANCELLED or QUOTATION.");
  }
  const today = repository.today();
  return repository.listInvoices(filter.businessId)
    .filter((row) => filter.status === undefined || row.status === (filter.status as InvoiceStatusFilter))
    .filter((row) => filter.customerId === undefined || row.customerId === filter.customerId)
    .filter((row) => filter.projectId === undefined || row.projectId === filter.projectId)
    .map((row) => {
      const invoice = repository.getInvoice(row.id);
      const money = invoiceMoney(repository, invoice);
      return { ...row, ...money, daysOverdue: isOpen(money) ? daysPastDue(invoice.dueDate, today) : null };
    });
}

/** GET /invoices/:id: the stored invoice plus its totals and money position. */
export function invoiceWithTotals(repository: AccountingRepository, invoiceId: string) {
  const invoice = repository.getInvoice(invoiceId);
  const money = invoiceMoney(repository, invoice);
  const labelled = invoice.subscriptionSettlements === undefined ? {} : { subscriptionSettlements: repository.labelSettlements(invoice.subscriptionSettlements) };
  return { ...invoice, ...labelled, totals: storedInvoiceTotals(invoice), ...money };
}

// ---------------------------------------------------------------- summary

export interface InvoiceSummaryFilter {
  readonly businessId?: string | undefined;
  readonly customerId?: string | undefined;
  readonly projectId?: string | undefined;
  readonly fromDate?: string | undefined;
  readonly toDate?: string | undefined;
}

/**
 * The day an invoice finished being settled: the latest of its own date, its live receipts, its live
 * credit-note and opening-credit applications, and its live (finalized) credit notes' posting dates.
 * A paid-at-once invoice settled on its own date.
 */
function settledOn(repository: AccountingRepository, invoice: Invoice): string {
  const invoiceDate = (invoice.invoiceDate ?? "").slice(0, 10);
  if (invoice.paymentAccount === "CASH") return invoiceDate;
  const row = repository.db.prepare(
    `SELECT MAX(d) AS d FROM (
       SELECT substr(paid_at, 1, 10) AS d FROM payments WHERE invoice_id = @id AND cancelled_at IS NULL AND before_opening = 0
       UNION ALL SELECT applied_on FROM credit_note_applications WHERE invoice_id = @id AND reversed_on IS NULL
       UNION ALL SELECT applied_on FROM opening_customer_credit_applications WHERE invoice_id = @id AND reversed_on IS NULL
       UNION ALL SELECT je.entry_date FROM credit_notes cn JOIN journal_entries je ON je.id = 'je-credit-note-' || cn.id
                  WHERE cn.invoice_id = @id AND cn.status = 'FINALIZED'
     )`,
  ).get({ id: invoice.id }) as { d: string | null };
  return row.d !== null && row.d > invoiceDate ? row.d : invoiceDate;
}

export function invoiceSummary(repository: AccountingRepository, filter: InvoiceSummaryFilter) {
  const today = repository.today();
  const windowStart = new Date((dayNumber(today) - 29) * DAY_MS).toISOString().slice(0, 10);
  const overdue = { amountPaise: 0, count: 0, oldestDaysLate: null as number | null };
  const notDueYet = { amountPaise: 0, count: 0 };
  const drafts = { amountPaise: 0, count: 0 };
  const paidLast30Days = { amountPaise: 0, count: 0 };
  for (const row of repository.listInvoices(filter.businessId)) {
    if (row.status === "QUOTATION" || row.status === "CANCELLED") continue;
    if (filter.customerId !== undefined && row.customerId !== filter.customerId) continue;
    if (filter.projectId !== undefined && row.projectId !== filter.projectId) continue;
    const invoice = repository.getInvoice(row.id);
    const date = (invoice.invoiceDate ?? "").slice(0, 10);
    if (filter.fromDate !== undefined && date < filter.fromDate) continue;
    if (filter.toDate !== undefined && date > filter.toDate) continue;
    const money = invoiceMoney(repository, invoice);
    if (money.listStatus === "DRAFT") {
      drafts.amountPaise += money.totalPaise;
      drafts.count += 1;
    } else if (isOpen(money)) {
      const late = daysPastDue(invoice.dueDate, today);
      if (late === null) {
        notDueYet.amountPaise += money.balanceDuePaise;
        notDueYet.count += 1;
      } else {
        overdue.amountPaise += money.balanceDuePaise;
        overdue.count += 1;
        overdue.oldestDaysLate = Math.max(overdue.oldestDaysLate ?? 0, late);
      }
    } else if (money.listStatus === "PAID") {
      // "Paid in the last 30 days": its final settling day (see settledOn) falls in the 30 days
      // ending today, today counted (today - 29 .. today). Amount = the invoice's total.
      const day = settledOn(repository, invoice);
      if (day >= windowStart && day <= today) {
        paidLast30Days.amountPaise += money.totalPaise;
        paidLast30Days.count += 1;
      }
    }
  }
  return { today, overdue, notDueYet, drafts, paidLast30Days };
}

// ---------------------------------------------------------------- credit notes

export interface CreditNoteTotals {
  readonly subtotalPaise: number;
  readonly taxType: InvoiceTaxType;
  readonly lines: ReadonlyArray<{ readonly amountPaise: number }>;
  readonly groups: readonly TotalsGroup[];
  readonly taxPaise: number;
  readonly roundOffPaise: number;
  readonly totalPaise: number;
}

const amountOf = (lines: readonly CreditNoteLine[]) => lines.map((line) => ({ amountPaise: line.quantity * line.unitPricePaise }));

/** What a credit note would be (nothing saved): the repository's own refusals and posting split. */
export function previewCreditNoteTotals(
  repository: AccountingRepository, invoiceId: string, lines: readonly CreditNoteLine[], settlements: readonly SubscriptionSettlement[] = [],
): CreditNoteTotals {
  const invoice = repository.getInvoice(invoiceId);
  const preview = repository.previewCreditNote(invoiceId, lines, settlements);
  const settledPaise = settlementTotalPaise(settlements);
  return {
    subtotalPaise: preview.taxablePaise + settledPaise,
    taxType: invoice.taxType ?? "NONE",
    lines: amountOf(lines),
    groups: preview.groups,
    taxPaise: preview.taxPaise,
    roundOffPaise: preview.roundOffPaise,
    totalPaise: preview.taxablePaise + settledPaise + preview.taxPaise + preview.roundOffPaise,
  };
}

/**
 * Totals of a stored credit note. A FINALIZED or CANCELLED note reads what it actually POSTED (clamped
 * tax, carried round-off), the same figures the credit-note list shows; a DRAFT shows what it would post,
 * or `null` when the invoice no longer allows it.
 */
export function storedCreditNoteTotals(repository: AccountingRepository, creditNoteId: string): CreditNoteTotals | null {
  const note = repository.getCreditNote(creditNoteId);
  const invoice = repository.getInvoice(note.invoiceId);
  if (note.status === "DRAFT") {
    try {
      return previewCreditNoteTotals(repository, note.invoiceId, note.lines, note.subscriptionSettlements ?? []);
    } catch {
      return null;
    }
  }
  const rows = repository.db.prepare(
    `SELECT jl.account, COALESCE(jl.tax_rate_basis_points, ?) AS rate, COALESCE(SUM(jl.debit_paise), 0) AS debit
       FROM journal_lines jl WHERE jl.journal_entry_id = ? AND (jl.account = 'SALES' OR jl.account LIKE 'OUTPUT_%')
      GROUP BY jl.account, rate`,
  ).all(invoice.taxRateBasisPoints ?? 0, `je-credit-note-${note.id}`) as Array<{ account: string; rate: number; debit: number }>;
  const byRate = new Map<number, { taxable: number; cgst: number; sgst: number; igst: number }>();
  for (const row of rows) {
    const slot = byRate.get(row.rate) ?? { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    byRate.set(row.rate, slot);
    if (row.account === "SALES") slot.taxable += row.debit;
    else if (row.account === "OUTPUT_CGST") slot.cgst += row.debit;
    else if (row.account === "OUTPUT_SGST") slot.sgst += row.debit;
    else slot.igst += row.debit;
  }
  const groups = [...byRate.entries()].sort((a, b) => a[0] - b[0]).map(([rateBasisPoints, g]) => ({
    rateBasisPoints, taxablePaise: g.taxable, taxPaise: g.cgst + g.sgst + g.igst, cgstPaise: g.cgst, sgstPaise: g.sgst, igstPaise: g.igst,
  }));
  const taxPaise = groups.reduce((sum, g) => sum + g.taxPaise, 0);
  // Previous subscription balances debit Unearned Revenue, not Sales, so they are added from the note itself.
  const subtotalPaise = groups.reduce((sum, g) => sum + g.taxablePaise, 0) + settlementTotalPaise(note.subscriptionSettlements);
  const roundOffPaise = note.roundOffPaise ?? 0;
  return {
    subtotalPaise, taxType: invoice.taxType ?? "NONE", lines: amountOf(note.lines), groups, taxPaise, roundOffPaise,
    totalPaise: subtotalPaise + taxPaise + roundOffPaise,
  };
}

// ---------------------------------------------------------------- customer credits

export interface CustomerCreditRow {
  readonly kind: "CREDIT_NOTE" | "OPENING_CREDIT";
  readonly id: string;
  readonly number: string | null;
  readonly date: string;
  readonly totalPaise: number;
  readonly leftPaise: number;
  readonly sourceInvoiceId: string | null;
}

/**
 * Credit a customer has with the business: finalized credit notes (left = the note's own outstanding
 * balance after refunds and applications) and live opening credits (left = its own outstanding).
 * Only items with something left, unless `all`.
 */
export function customerCredits(
  repository: AccountingRepository,
  customerId: string,
  options: { businessId?: string | undefined; all?: boolean | undefined },
): readonly CustomerCreditRow[] {
  let customer;
  try {
    customer = repository.getCustomer(customerId);
  } catch {
    throw new RepositoryNotFoundError(`Customer ${customerId} was not found.`, customerId);
  }
  const rows: CustomerCreditRow[] = [];
  const notes = repository.listCreditNotes({
    customerId, status: "FINALIZED", ...(options.businessId === undefined ? {} : { businessId: options.businessId }),
  });
  for (const note of notes) {
    const balance = repository.getCreditNoteBalance(note.id);
    const posted = repository.db.prepare("SELECT entry_date FROM journal_entries WHERE id = ?").get(`je-credit-note-${note.id}`) as { entry_date: string } | undefined;
    rows.push({
      kind: "CREDIT_NOTE", id: note.id, number: note.number, date: posted?.entry_date ?? note.createdAt.slice(0, 10),
      totalPaise: note.totalPaise, leftPaise: balance.outstandingPaise, sourceInvoiceId: note.invoiceId,
    });
  }
  const businessIds = options.businessId !== undefined
    ? [options.businessId]
    : (repository.db.prepare("SELECT id FROM businesses WHERE company_id = ?").all(customer.companyId) as Array<{ id: string }>).map((b) => b.id);
  for (const businessId of businessIds) {
    for (const credit of repository.listOpeningCustomerCredits(businessId)) {
      if (credit.customerId !== customerId) continue;
      rows.push({
        kind: "OPENING_CREDIT", id: credit.id, number: null, date: credit.asAt,
        totalPaise: credit.amountPaise, leftPaise: credit.outstandingPaise, sourceInvoiceId: null,
      });
    }
  }
  return rows
    .filter((row) => options.all === true || row.leftPaise > 0)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));
}

// ---------------------------------------------------------------- purchase previews (slice 6.0)

/** InvoiceTotals from a bill's tax breakdown (the engine's figures; nothing recomputed here). */
function billTotalsFrom(
  breakdown: ReturnType<typeof computeTaxBreakdown>, taxType: InvoiceTaxType, discountPaise: number, extraChargePaise: number,
  lines: ReadonlyArray<{ readonly quantity: number; readonly unitPricePaise: number }>, roundOffPaise: number,
): InvoiceTotals {
  return {
    subtotalPaise: breakdown.subtotalPaise,
    discountPaise,
    extraChargePaise,
    taxablePaise: breakdown.taxablePaise,
    taxType,
    lines: lines.map((line) => ({ amountPaise: line.quantity * line.unitPricePaise })),
    groups: breakdown.groups.map((group) => ({
      rateBasisPoints: group.rateBasisPoints, taxablePaise: group.taxablePaise, taxPaise: group.taxPaise, ...splitTax(taxType, group.taxPaise),
    })),
    taxPaise: breakdown.taxPaise,
    preRoundTotalPaise: breakdown.preRoundTotalPaise,
    roundOffPaise,
    totalPaise: breakdown.preRoundTotalPaise + roundOffPaise,
  };
}

/** InvoiceTotals for an expense: one amount at one rate: one line, one group (rate 0 when there is no GST). */
function expenseTotalsFrom(amountPaise: number, taxType: InvoiceTaxType, taxRateBasisPoints: number, taxPaise: number, roundOffPaise: number): InvoiceTotals {
  return {
    subtotalPaise: amountPaise,
    discountPaise: 0,
    extraChargePaise: 0,
    taxablePaise: amountPaise,
    taxType,
    lines: [{ amountPaise }],
    groups: [{ rateBasisPoints: taxType === "NONE" ? 0 : taxRateBasisPoints, taxablePaise: amountPaise, taxPaise, ...splitTax(taxType, taxPaise) }],
    taxPaise,
    preRoundTotalPaise: amountPaise + taxPaise,
    roundOffPaise,
    totalPaise: amountPaise + taxPaise + roundOffPaise,
  };
}

/** Bill / expense totals in the SAME shape as the invoice preview, so one totals panel shows either. Nothing saved. */
export function previewPurchaseBillTotals(
  repository: AccountingRepository,
  input: Omit<PurchaseBillInput, "billDate"> & { readonly billDate?: string },
): InvoiceTotals {
  const { breakdown, roundOffPaise } = repository.previewPurchaseBillBreakdown(input);
  return billTotalsFrom(breakdown, input.taxType ?? "NONE", input.discountPaise ?? 0, input.extraChargePaise ?? 0, input.lines, roundOffPaise);
}

export function previewExpenseTotals(
  repository: AccountingRepository,
  input: { readonly amountPaise: number; readonly taxType?: InvoiceTaxType | undefined; readonly taxRateBasisPoints?: number | undefined; readonly roundOffPaise?: number | undefined },
): InvoiceTotals {
  const e = repository.previewExpenseAmounts(input);
  return expenseTotalsFrom(e.amountPaise, e.taxType, e.taxRateBasisPoints, e.taxPaise, e.roundOffPaise);
}

// ---------------------------------------------------------------- saved bill / expense totals with the server's balance (slice 6.0b)

/** A saved document's totals plus what is paid, returned and still owed, all from the server's own payables figures. */
export type DocumentTotalsWithBalance = InvoiceTotals & {
  readonly paidPaise: number;
  readonly returnedPaise: number;
  readonly creditUsedPaise: number;
  readonly balanceDuePaise: number;
};

export function savedBillTotals(repository: AccountingRepository, billId: string): DocumentTotalsWithBalance {
  let found;
  try {
    found = repository.getPurchaseBillBreakdown(billId);
  } catch {
    throw new RepositoryNotFoundError(`Purchase bill ${billId} was not found.`, billId);
  }
  const { bill, breakdown } = found;
  const { id: _id, ...balance } = repository.getPurchaseBillBalance(billId);
  return { ...billTotalsFrom(breakdown, bill.taxType, bill.discountPaise, bill.extraChargePaise, bill.lines, bill.roundOffPaise), ...balance };
}

export function savedExpenseTotals(repository: AccountingRepository, expenseId: string): DocumentTotalsWithBalance {
  let expense;
  try {
    expense = repository.getExpense(expenseId);
  } catch {
    throw new RepositoryNotFoundError(`Expense ${expenseId} was not found.`, expenseId);
  }
  const { id: _id, ...balance } = repository.getExpenseBalance(expenseId);
  return { ...expenseTotalsFrom(expense.amountPaise, expense.taxType, expense.taxRateBasisPoints, expense.taxPaise, expense.roundOffPaise), ...balance };
}

// ---------------------------------------------------------------- supplier credits

export interface SupplierCreditRow {
  readonly kind: "PURCHASE_RETURN" | "OPENING_CREDIT";
  readonly id: string;
  /** The return's number; an opening credit has none. */
  readonly number: string | null;
  readonly date: string;
  /** What the supplier owes us at the start: the credit a return created, or the opening credit amount. */
  readonly totalPaise: number;
  readonly leftPaise: number;
  /** The bill a return was made against (null for an opening credit). */
  readonly sourceBillId: string | null;
  readonly sourceBillNumber: string | null;
}

/**
 * Credit a supplier owes the business: FINALIZED purchase returns that created supplier credit (left =
 * getPurchaseReturnBalance.outstandingPaise) and opening supplier credits (left = its own outstanding,
 * 0 once reversed). A return that created no credit (it only reduced the bill) is never listed.
 * Only items with something left, unless `all`.
 */
export function supplierCredits(
  repository: AccountingRepository,
  supplierId: string,
  options: { businessId?: string | undefined; all?: boolean | undefined },
): readonly SupplierCreditRow[] {
  let supplier;
  try {
    supplier = repository.getSupplier(supplierId);
  } catch {
    throw new RepositoryNotFoundError(`Supplier ${supplierId} was not found.`, supplierId);
  }
  const rows: SupplierCreditRow[] = [];
  const returnIds = (options.businessId === undefined
    ? repository.db.prepare("SELECT pr.id AS id FROM purchase_returns pr JOIN purchase_bills b ON b.id = pr.bill_id WHERE b.supplier_id = ? AND pr.status = 'FINALIZED'").all(supplierId)
    : repository.db.prepare("SELECT pr.id AS id FROM purchase_returns pr JOIN purchase_bills b ON b.id = pr.bill_id WHERE b.supplier_id = ? AND b.business_id = ? AND pr.status = 'FINALIZED'").all(supplierId, options.businessId)
  ) as Array<{ id: string }>;
  for (const { id } of returnIds) {
    const ret = repository.getPurchaseReturn(id);
    const balance = repository.getPurchaseReturnBalance(id);
    if (balance.creditPaise <= 0) continue;
    rows.push({
      kind: "PURCHASE_RETURN", id: ret.id, number: ret.number, date: ret.returnDate,
      totalPaise: balance.creditPaise, leftPaise: balance.outstandingPaise,
      sourceBillId: ret.billId, sourceBillNumber: repository.getPurchaseBill(ret.billId).number,
    });
  }
  const businessIds = options.businessId !== undefined
    ? [options.businessId]
    : (repository.db.prepare("SELECT id FROM businesses WHERE company_id = ?").all(supplier.companyId) as Array<{ id: string }>).map((b) => b.id);
  for (const businessId of businessIds) {
    for (const credit of repository.listOpeningSupplierCredits(businessId)) {
      if (credit.supplierId !== supplierId) continue;
      rows.push({
        kind: "OPENING_CREDIT", id: credit.id, number: null, date: credit.asAt,
        totalPaise: credit.amountPaise, leftPaise: credit.outstandingPaise, sourceBillId: null, sourceBillNumber: null,
      });
    }
  }
  return rows
    .filter((row) => options.all === true || row.leftPaise > 0)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));
}

// ---------------------------------------------------------------- returnable quantities

/**
 * Per invoice line: sold, already returned on FINALIZED credit notes linked to that line, and what is
 * still returnable. Only a finalized invoice can be returned against, so any other gives none.
 */
export function returnableLines(repository: AccountingRepository, invoiceId: string) {
  const invoice = repository.getInvoice(invoiceId);
  if (invoice.status !== "FINALIZED") return [];
  const returned = new Map(
    (repository.db.prepare(
      `SELECT cnl.invoice_line_id AS line, SUM(cnl.quantity) AS quantity
         FROM credit_note_lines cnl JOIN credit_notes cn ON cn.id = cnl.credit_note_id
        WHERE cn.invoice_id = ? AND cn.status = 'FINALIZED' AND cn.before_opening = 0 AND cnl.invoice_line_id IS NOT NULL
        GROUP BY cnl.invoice_line_id`,
    ).all(invoiceId) as Array<{ line: number; quantity: number }>).map((r) => [r.line, r.quantity] as const),
  );
  return invoice.lines.map((line) => {
    const returnedQuantity = line.id === undefined ? 0 : returned.get(line.id) ?? 0;
    return {
      invoiceLineId: line.id ?? null,
      itemId: line.itemId ?? null,
      description: line.description,
      soldQuantity: line.quantity,
      returnedQuantity,
      returnableQuantity: Math.max(0, line.quantity - returnedQuantity),
      unitPricePaise: line.unitPricePaise,
      taxRateBasisPoints: effectiveLineRate(invoice.taxType ?? "NONE", invoice.taxRateBasisPoints ?? 0, line.taxRateBasisPoints),
    };
  });
}

// ---------------------------------------------------------------- payments

/** Adds `paymentMode` and `paymentReference` to GET /payments rows (customer receipts and supplier payments). */
export function withPaymentModes<T extends { id: string; kind: "customer" | "supplier"; source: string }>(
  repository: AccountingRepository,
  rows: readonly T[],
): Array<T & { paymentMode: string | null; paymentReference: string | null }> {
  const lookup = (sql: string): Map<string, { payment_mode: string | null; payment_reference: string | null }> =>
    new Map((repository.db.prepare(sql).all() as Array<{ id: string; payment_mode: string | null; payment_reference: string | null }>).map((r) => [r.id, r]));
  const documents = lookup("SELECT id, payment_mode, payment_reference FROM payments");
  const supplier = lookup("SELECT id, payment_mode, payment_reference FROM supplier_payments");
  return rows.map((row) => {
    const found = row.source !== "DOCUMENT" ? undefined : (row.kind === "customer" ? documents : supplier).get(row.id);
    return { ...row, paymentMode: found?.payment_mode ?? null, paymentReference: found?.payment_reference ?? null };
  });
}
