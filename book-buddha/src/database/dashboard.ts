/**
 * Slice 11.0. The numbers behind the Home screen: ONE read-only function, so the browser never adds up money.
 *
 * Every section is built from the SAME functions the matching report route calls, so a tile cannot disagree
 * with its report:
 *   receivables  getReceivables (= /reports/receivables/totals) + the open-items rows for due dates
 *   payables     getPayables (= /reports/payables/totals) + purchase_bills.due_date
 *   cash         the cash accounts of the Cash Flow report (cashAccountCodes), balances as at today
 *   profit       getProfitAndLoss, ACCRUAL, dates from the app's stored "today"
 *   attention    invoiceSummary, getUpcomingRecurringInvoices, getLowStockItems, bank_statement_lines
 *
 * Each section is built in its own try/catch: a failure gives { ok: false, error } for that section only.
 * NOTHING here writes: no audit event, no table change.
 *
 * What cannot follow the business switcher (businessId): low stock (an item has no business) and the bank lines
 * waiting for review (counted per bank account, as the review queue lists them). Everything else does.
 * Overdue and due soon use each document's DUE DATE. The ageing reports age by document date and have no
 * "overdue" band, so the only tie to ageing is the total outstanding. Opening balances (customer or supplier) and
 * expenses on credit carry no due date, so they count as owed but are never overdue or due soon.
 */
import type { AccountingRepository } from "./repository.js";
import { RepositoryValidationError } from "./errors.js";
import { cashAccountCodes } from "./cash-flow.js";
import { openCustomerItemRows } from "./open-items.js";
import { daysPastDue, invoiceSummary } from "./document-reads.js";

export const PROFIT_PERIODS = ["this-month", "last-month", "this-fy"] as const;
export type ProfitPeriod = (typeof PROFIT_PERIODS)[number];

/** A bill is "due soon" when it falls due today or within this many days (and is not overdue). */
export const DUE_SOON_DAYS = 7;

export type Section<T> = ({ readonly ok: true } & T) | { readonly ok: false; readonly error: string };

export interface DashboardReceivables { owedPaise: number; overduePaise: number; overdueCount: number; oldestDaysLate: number | null }
export interface DashboardPayables { owePaise: number; overduePaise: number; overdueCount: number; dueSoonPaise: number; dueSoonCount: number }
export interface DashboardCash { totalPaise: number; accounts: Array<{ code: string; name: string; balancePaise: number }> }
export interface DashboardProfit { period: ProfitPeriod; fromDate: string; toDate: string; incomePaise: number; expensesPaise: number; netPaise: number }
export interface DashboardAttention {
  overdueInvoices: { count: number; oldestDaysLate: number | null };
  billsDue: { overdueCount: number; dueSoonCount: number };
  bankToReview: Array<{ accountCode: string; name: string; count: number }>;
  draftInvoices: { count: number };
  recurringDueSoon: { count: number };
  lowStock: { count: number };
}
export interface Dashboard {
  today: string;
  isFresh: boolean;
  receivables: Section<DashboardReceivables>;
  payables: Section<DashboardPayables>;
  cash: Section<DashboardCash>;
  profit: Section<DashboardProfit>;
  attention: Section<DashboardAttention>;
}

export interface DashboardFilter {
  readonly businessId?: string | undefined;
  readonly profitPeriod?: ProfitPeriod | undefined;
}

function section<T extends object>(build: () => T): Section<T> {
  try {
    return { ok: true, ...build() };
  } catch (error) {
    return { ok: false, error: error instanceof Error && error.message !== "" ? error.message : "This could not be worked out." };
  }
}

const pad = (n: number): string => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number): string => `${y}-${pad(m)}-${pad(d)}`;

function addDays(date: string, days: number): string {
  const t = new Date(`${date}T00:00:00.000Z`);
  t.setUTCDate(t.getUTCDate() + days);
  return t.toISOString().slice(0, 10);
}

/**
 * The financial year that holds `today`: the business's own year when one is set up (financial_years, the
 * setup wizard's step 3; with no business chosen, the earliest-starting year that holds today), else the
 * Indian default of 1 April, the same rule the report columns use.
 */
function financialYearStart(repository: AccountingRepository, today: string, businessId: string | undefined): string {
  try {
    const row = repository.db
      .prepare(
        `SELECT MIN(starts_on) AS s FROM financial_years
          WHERE ? BETWEEN starts_on AND ends_on${businessId === undefined ? "" : " AND business_id = ?"}`,
      )
      .get(...(businessId === undefined ? [today] : [today, businessId])) as { s: string | null } | undefined;
    if (row?.s) return row.s;
  } catch {
    // no financial_years table on a part-migrated database: use the default
  }
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return iso(month >= 4 ? year : year - 1, 4, 1);
}

export function profitDates(repository: AccountingRepository, today: string, period: ProfitPeriod, businessId: string | undefined): { fromDate: string; toDate: string } {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  if (period === "this-month") return { fromDate: iso(year, month, 1), toDate: today };
  if (period === "last-month") {
    const lastMonthEnd = addDays(iso(year, month, 1), -1);
    return { fromDate: `${lastMonthEnd.slice(0, 8)}01`, toDate: lastMonthEnd };
  }
  return { fromDate: financialYearStart(repository, today, businessId), toDate: today };
}

function receivablesFigures(repository: AccountingRepository, today: string, businessId: string | undefined): DashboardReceivables {
  const scope = businessId === undefined ? {} : { businessId };
  // Owed = exactly what /reports/receivables/totals sums (no as-at date: future-dated invoices are owed too).
  const owedPaise = repository.getReceivables(scope).reduce((t, r) => t + r.outstandingPaise, 0);
  // Overdue comes from the same open-items query getReceivables reads, so one definition of "outstanding".
  let overduePaise = 0;
  let overdueCount = 0;
  let oldestDaysLate: number | null = null;
  for (const item of openCustomerItemRows(repository.db, scope)) {
    const late = item.dueDate === null ? null : daysPastDue(item.dueDate.slice(0, 10), today);
    if (late === null) continue;
    overduePaise += item.outstandingPaise;
    overdueCount += 1;
    oldestDaysLate = Math.max(oldestDaysLate ?? 0, late);
  }
  return { owedPaise, overduePaise, overdueCount, oldestDaysLate };
}

function payablesFigures(repository: AccountingRepository, today: string, businessId: string | undefined): DashboardPayables {
  const scope = businessId === undefined ? {} : { businessId };
  const dueDates = new Map(
    (repository.db.prepare("SELECT id, due_date FROM purchase_bills WHERE due_date IS NOT NULL").all() as Array<{ id: string; due_date: string }>)
      .map((row) => [row.id, row.due_date.slice(0, 10)] as const),
  );
  const soonEnd = addDays(today, DUE_SOON_DAYS);
  let owePaise = 0;
  let overduePaise = 0;
  let overdueCount = 0;
  let dueSoonPaise = 0;
  let dueSoonCount = 0;
  for (const row of repository.getPayables(scope)) {
    owePaise += row.outstandingPaise;
    const due = row.documentType === "BILL" ? dueDates.get(row.documentId) : undefined;
    if (due === undefined) continue;
    if (due < today) {
      overduePaise += row.outstandingPaise;
      overdueCount += 1;
    } else if (due <= soonEnd) {
      dueSoonPaise += row.outstandingPaise;
      dueSoonCount += 1;
    }
  }
  return { owePaise, overduePaise, overdueCount, dueSoonPaise, dueSoonCount };
}

function cashFigures(repository: AccountingRepository, today: string, businessId: string | undefined): DashboardCash {
  const db = repository.db;
  // The same cash accounts, and the same "entry date on or before the end date" rule, as the Cash Flow
  // statement's closing cash for a period ending today, so the total equals that report.
  const codes = [...cashAccountCodes(db)].sort();
  if (codes.length === 0) return { totalPaise: 0, accounts: [] };
  const marks = codes.map(() => "?").join(",");
  const balances = new Map(
    (db
      .prepare(
        `SELECT jl.account AS code, COALESCE(SUM(jl.debit_paise - jl.credit_paise), 0) AS n
           FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
          WHERE jl.account IN (${marks}) AND je.entry_date <= ?${businessId === undefined ? "" : " AND je.business_id = ?"}
          GROUP BY jl.account`,
      )
      .all(...codes, today, ...(businessId === undefined ? [] : [businessId])) as Array<{ code: string; n: number }>)
      .map((row) => [row.code, row.n] as const),
  );
  const meta = new Map(
    (db.prepare(`SELECT code, name, active FROM chart_accounts WHERE code IN (${marks})`).all(...codes) as Array<{ code: string; name: string; active: number }>)
      .map((row) => [row.code, row] as const),
  );
  const accounts: DashboardCash["accounts"] = [];
  let totalPaise = 0;
  for (const code of codes) {
    const balancePaise = balances.get(code) ?? 0;
    totalPaise += balancePaise;
    const info = meta.get(code);
    // An inactive account with nothing in it is noise; one that still holds money must show so the total adds up.
    if (info === undefined || (info.active !== 1 && balancePaise === 0)) continue;
    accounts.push({ code, name: info.name, balancePaise });
  }
  return { totalPaise, accounts };
}

function profitFigures(repository: AccountingRepository, today: string, period: ProfitPeriod, businessId: string | undefined): DashboardProfit {
  const { fromDate, toDate } = profitDates(repository, today, period, businessId);
  // Basis is stated, never left to the business's stored default: the card is always accrual.
  const report = repository.getProfitAndLoss({ fromDate, toDate, basis: "ACCRUAL", ...(businessId === undefined ? {} : { businessId }) });
  return { period, fromDate, toDate, incomePaise: report.totalIncomePaise, expensesPaise: report.totalExpensesPaise, netPaise: report.netProfitPaise };
}

function attentionFigures(repository: AccountingRepository, today: string, businessId: string | undefined): DashboardAttention {
  const receivables = receivablesFigures(repository, today, businessId);
  const payables = payablesFigures(repository, today, businessId);
  const bankToReview = (repository.db
    .prepare(
      `SELECT l.account_code AS accountCode, COALESCE(c.name, l.account_code) AS name, COUNT(*) AS count
         FROM bank_statement_lines l LEFT JOIN chart_accounts c ON c.code = l.account_code
        WHERE l.status = 'FOR_REVIEW'
        GROUP BY l.account_code ORDER BY l.account_code`,
    )
    .all() as Array<{ accountCode: string; name: string; count: number }>).filter((row) => row.count > 0);
  const soonEnd = addDays(today, DUE_SOON_DAYS);
  const recurringDueSoon = repository.getUpcomingRecurringInvoices()
    .filter((row) => (businessId === undefined || row.businessId === businessId) && row.nextRunDate.slice(0, 10) <= soonEnd).length;
  return {
    overdueInvoices: { count: receivables.overdueCount, oldestDaysLate: receivables.oldestDaysLate },
    billsDue: { overdueCount: payables.overdueCount, dueSoonCount: payables.dueSoonCount },
    bankToReview,
    draftInvoices: { count: invoiceSummary(repository, businessId === undefined ? {} : { businessId }).drafts.count },
    recurringDueSoon: { count: recurringDueSoon },
    lowStock: { count: repository.getLowStockItems().length },
  };
}

export function buildDashboard(repository: AccountingRepository, filter: DashboardFilter = {}): Dashboard {
  const businessId = filter.businessId;
  if (businessId !== undefined && repository.db.prepare("SELECT 1 FROM businesses WHERE id = ?").get(businessId) === undefined) {
    throw new RepositoryValidationError(`Business ${businessId} was not found.`);
  }
  const period = filter.profitPeriod ?? "this-month";
  const today = repository.today();
  const posted = (repository.db.prepare("SELECT COUNT(*) AS n FROM journal_entries").get() as { n: number }).n;
  return {
    today,
    isFresh: posted === 0,
    receivables: section(() => receivablesFigures(repository, today, businessId)),
    payables: section(() => payablesFigures(repository, today, businessId)),
    cash: section(() => cashFigures(repository, today, businessId)),
    profit: section(() => profitFigures(repository, today, period, businessId)),
    attention: section(() => attentionFigures(repository, today, businessId)),
  };
}
