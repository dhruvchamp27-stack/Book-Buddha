/**
 * Slice 9.8b (server). "Display columns by", "Compare to", % columns and "Filter by" for the three financial
 * statements, modelled on QuickBooks Online's Customize panel.
 *
 * ONE RULE: no figure here is worked out a second way. Every column is a call of the report's own method
 * (`getProfitAndLoss`, `getBalanceSheet`, `getTrialBalance`) for that column's dates or dimension, so a column
 * can never disagree with the plain report for the same period. This file only lines those results up side by
 * side, adds the change and the percentages, and refuses what the books cannot answer. Read-only: no audit.
 *
 * Definitions fixed here (the browser never works any of this out):
 *  - Money is whole paise. Percentages are INTEGER BASIS POINTS (1 % = 100), rounded half-up on the size
 *    (away from zero) by integer arithmetic. A percentage whose divisor is 0 is null.
 *  - Periods: calendar months; Indian financial-year quarters (Apr-Jun, Jul-Sep, Oct-Dec, Jan-Mar); financial
 *    years (Apr-Mar). The first and last column are clipped to the dates asked for.
 *  - Previous period: when the range is whole calendar months, the same number of months straight before it
 *    (1-31 Oct gives 1-30 Sep); otherwise the same number of days straight before it.
 *  - Change = this column - the comparison column. Change % = change / |comparison|, null when it is 0.
 *  - Year to date: financial-year start to the To date. Previous YTD: the same, one year earlier.
 *  - % of row: the cell over that row's Total column. % of column: the cell over its section's total in that
 *    column (income rows over total income, expense rows over total expenses; gross and net profit over total
 *    income). % of income: the cell over total income in that column.
 *  - "Not assigned" (project / business columns) is a RESIDUAL: the consolidated figure less every named column,
 *    so the columns always add up to the Total column. It appears only when it is not all zero.
 *  - Compare is for the Total column only: it cannot be combined with month, quarter, year or dimension columns.
 */
import { isValidIsoDate } from "../accounting/recurrence.js";
import type { AccountingBasis } from "../accounting/types.js";
import { ACCOUNT_TYPES, type AccountType } from "./chart-accounts-schema.js";
import { RepositoryValidationError } from "./errors.js";
import type { AccountingRepository, ProfitAndLossReport } from "./repository.js";

// ---- public types -------------------------------------------------------------------------------

export const PNL_COLUMNS_BY = ["total", "month", "quarter", "year", "business", "project", "customer"] as const;
export type PnlColumnsBy = (typeof PNL_COLUMNS_BY)[number];
export const AS_AT_COLUMNS_BY = ["total", "month", "quarter", "year"] as const;
export type AsAtColumnsBy = (typeof AS_AT_COLUMNS_BY)[number];
export const PNL_COMPARE = ["none", "previous-period", "previous-year", "ytd", "previous-ytd"] as const;
export type PnlCompare = (typeof PNL_COMPARE)[number];
export const AS_AT_COMPARE = ["none", "previous-period", "previous-year"] as const;
export type AsAtCompare = (typeof AS_AT_COMPARE)[number];
export const PERCENT_MODES = ["none", "row", "column", "income"] as const;
export type PercentMode = (typeof PERCENT_MODES)[number];

export interface ReportColumn {
  readonly key: string;
  readonly label: string;
  readonly fromDate: string | null;
  readonly toDate: string | null;
  readonly kind: "period" | "dimension" | "total" | "compare" | "change";
}

type Cells = Record<string, number>;
type Percents = Record<string, number | null>;

export interface PnlColumnsRow {
  readonly account: string;
  readonly accountName: string;
  readonly values: Cells;
  readonly percents?: Percents;
  readonly change?: number;
  readonly changePercentBasisPoints?: number | null;
}
export interface PnlColumnsSection {
  readonly id: "income" | "cost-of-sales" | "other-expenses";
  readonly title: string;
  readonly rows: readonly PnlColumnsRow[];
  readonly totals: Cells;
  readonly totalPercents?: Percents;
  readonly totalChangePercentBasisPoints?: number | null;
}
export interface ProfitAndLossColumnsReport {
  readonly columns: readonly ReportColumn[];
  readonly sections: readonly PnlColumnsSection[];
  readonly grossProfit: Cells;
  readonly netProfit: Cells;
  readonly grossProfitPercents?: Percents;
  readonly netProfitPercents?: Percents;
  readonly grossProfitChangePercentBasisPoints?: number | null;
  readonly netProfitChangePercentBasisPoints?: number | null;
  readonly basis: AccountingBasis;
  readonly columnsBy: PnlColumnsBy;
  readonly compare: PnlCompare;
  readonly percent: PercentMode;
}

export interface AsAtColumnsRow {
  readonly account: string;
  readonly accountName: string;
  readonly values: Cells;
  readonly change?: number;
  readonly changePercentBasisPoints?: number | null;
}
export interface BalanceSheetColumnsSection {
  readonly id: "assets" | "liabilities" | "equity";
  readonly title: string;
  readonly rows: readonly AsAtColumnsRow[];
  readonly totals: Cells;
  readonly totalChangePercentBasisPoints?: number | null;
}
export interface BalanceSheetColumnsReport {
  readonly columns: readonly ReportColumn[];
  readonly sections: readonly BalanceSheetColumnsSection[];
  readonly totalLiabilitiesAndEquity: Cells;
  readonly totalLiabilitiesAndEquityChangePercentBasisPoints?: number | null;
  readonly columnsBy: AsAtColumnsBy;
  readonly compare: AsAtCompare;
}

export interface TrialBalanceColumnsRow {
  readonly account: string;
  readonly accountName: string;
  readonly type: AccountType | null;
  readonly debit: Cells;
  readonly credit: Cells;
  /** debit less credit: what the change is worked out on. */
  readonly net: Cells;
  readonly change?: number;
  readonly changePercentBasisPoints?: number | null;
}
export interface TrialBalanceColumnsReport {
  readonly columns: readonly ReportColumn[];
  readonly rows: readonly TrialBalanceColumnsRow[];
  readonly totals: { readonly debit: Cells; readonly credit: Cells };
  readonly balanced: Record<string, boolean>;
  readonly columnsBy: AsAtColumnsBy;
  readonly compare: AsAtCompare;
}

export interface ProfitAndLossColumnsInput {
  readonly businessId?: string;
  readonly projectId?: string;
  readonly fromDate?: string;
  readonly toDate?: string;
  readonly basis?: AccountingBasis;
  readonly columnsBy?: PnlColumnsBy;
  readonly compare?: PnlCompare;
  readonly percent?: PercentMode;
  readonly account?: readonly string[];
  readonly accountType?: readonly string[];
  readonly customerId?: string;
  readonly supplierId?: string;
  readonly itemId?: string;
}
export interface AsAtColumnsInput {
  readonly businessId?: string;
  readonly projectId?: string;
  readonly asAtDate?: string;
  readonly columnsBy?: AsAtColumnsBy;
  readonly compare?: AsAtCompare;
}

// ---- integer arithmetic -------------------------------------------------------------------------

/**
 * numerator / denominator as integer basis points, half-up on the size (away from zero), by BigInt so a
 * large paise figure times 10,000 cannot lose precision. Null when the denominator is 0.
 */
export function basisPoints(numerator: number, denominator: number): number | null {
  if (denominator === 0) return null;
  const n = BigInt(numerator);
  const d = BigInt(denominator);
  const negative = n !== 0n && (n < 0n) !== (d < 0n);
  const absN = n < 0n ? -n : n;
  const absD = d < 0n ? -d : d;
  const size = Number((absN * 20000n + absD) / (2n * absD));
  return size === 0 ? 0 : negative ? -size : size;
}

/** Change as a percentage of the comparison figure: sign follows the change, not the comparison. */
function changeBasisPoints(current: number, base: number): number | null {
  return basisPoints(current - base, Math.abs(base));
}

// ---- dates (strings and UTC only; no local-time arithmetic) --------------------------------------

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const pad2 = (n: number): string => String(n).padStart(2, "0");
const ymd = (date: string): [number, number, number] => [Number(date.slice(0, 4)), Number(date.slice(5, 7)), Number(date.slice(8, 10))];
const iso = (y: number, m: number, d: number): string => `${String(y).padStart(4, "0")}-${pad2(m)}-${pad2(d)}`;
const daysInMonth = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate();
const monthEndOf = (date: string): string => { const [y, m] = ymd(date); return iso(y, m, daysInMonth(y, m)); };
const isMonthStart = (date: string): boolean => ymd(date)[2] === 1;
const isMonthEnd = (date: string): boolean => { const [y, m, d] = ymd(date); return d === daysInMonth(y, m); };

function addMonths(date: string, months: number): string {
  const [y, m, d] = ymd(date);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return iso(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}
function addDays(date: string, days: number): string {
  const t = new Date(`${date}T00:00:00.000Z`);
  t.setUTCDate(t.getUTCDate() + days);
  return t.toISOString().slice(0, 10);
}
const daysBetween = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00.000Z`) - Date.parse(`${a}T00:00:00.000Z`)) / 86_400_000);
const monthsBetween = (a: string, b: string): number => { const [ay, am] = ymd(a); const [by, bm] = ymd(b); return (by - ay) * 12 + (bm - am); };

/** Start year of the Indian financial year (1 April - 31 March) that holds the date. */
const fyStartYear = (date: string): number => { const [y, m] = ymd(date); return m >= 4 ? y : y - 1; };
const fyStartOf = (date: string): string => iso(fyStartYear(date), 4, 1);
const fyName = (startYear: number): string => `FY ${startYear}-${pad2((startYear + 1) % 100)}`;
const niceDate = (date: string): string => { const [y, m, d] = ymd(date); return `${d} ${MONTH_NAMES[m - 1]} ${y}`; };

function assertDate(label: string, value: string): void {
  if (!isValidIsoDate(value)) throw new RepositoryValidationError(`${label} must be a real date written as YYYY-MM-DD.`);
}

const MAX_COLUMNS = 60;
type PeriodBy = "month" | "quarter" | "year";

/** The calendar / financial-year periods between two dates, the first and last clipped to them. */
export function periodRanges(fromDate: string, toDate: string, by: PeriodBy): Array<{ key: string; label: string; fromDate: string; toDate: string }> {
  const out: Array<{ key: string; label: string; fromDate: string; toDate: string }> = [];
  let cursor = fromDate;
  while (cursor <= toDate) {
    if (out.length >= MAX_COLUMNS) {
      throw new RepositoryValidationError(`That would make more than ${MAX_COLUMNS} columns. Pick a shorter period or larger columns (quarters or years).`);
    }
    const [y, m] = ymd(cursor);
    let end: string;
    let key: string;
    let label: string;
    if (by === "month") {
      end = monthEndOf(cursor);
      key = `month:${y}-${pad2(m)}`;
      label = `${MONTH_NAMES[m - 1]} ${y}`;
    } else if (by === "quarter") {
      const fy = fyStartYear(cursor);
      const quarter = m >= 4 ? Math.floor((m - 4) / 3) : 3; // Apr-Jun 0, Jul-Sep 1, Oct-Dec 2, Jan-Mar 3
      const startMonth = [4, 7, 10, 1][quarter] as number;
      const startYear = startMonth >= 4 ? fy : fy + 1;
      end = monthEndOf(addMonths(iso(startYear, startMonth, 1), 2));
      key = `quarter:${fy}-Q${quarter + 1}`;
      label = `Q${quarter + 1} ${fyName(fy)}`;
    } else {
      const fy = fyStartYear(cursor);
      end = iso(fy + 1, 3, 31);
      key = `year:${fy}`;
      label = fyName(fy);
    }
    const to = end < toDate ? end : toDate;
    out.push({ key, label, fromDate: cursor, toDate: to });
    cursor = addDays(to, 1);
  }
  return out;
}

/** The "compare to" date range for a profit-and-loss range. */
export function comparisonRange(fromDate: string, toDate: string, compare: Exclude<PnlCompare, "none">): { fromDate: string; toDate: string; label: string } {
  switch (compare) {
    case "previous-period": {
      if (isMonthStart(fromDate) && isMonthEnd(toDate)) {
        const months = monthsBetween(fromDate, toDate) + 1;
        const prevFrom = addMonths(fromDate, -months);
        return { fromDate: prevFrom, toDate: addDays(fromDate, -1), label: "Previous period" };
      }
      const length = daysBetween(fromDate, toDate) + 1;
      const prevTo = addDays(fromDate, -1);
      return { fromDate: addDays(prevTo, -(length - 1)), toDate: prevTo, label: "Previous period" };
    }
    case "previous-year":
      return { fromDate: addMonths(fromDate, -12), toDate: addMonths(toDate, -12), label: "Previous year" };
    case "ytd":
      return { fromDate: fyStartOf(toDate), toDate, label: "Year to date" };
    case "previous-ytd":
      return { fromDate: addMonths(fyStartOf(toDate), -12), toDate: addMonths(toDate, -12), label: "Previous year to date" };
  }
}

/** The "compare to" as-at date for a balance sheet or trial balance. */
export function comparisonAsAt(asAtDate: string, compare: Exclude<AsAtCompare, "none">): { asAtDate: string; label: string } {
  if (compare === "previous-year") return { asAtDate: addMonths(asAtDate, -12), label: "Previous year" };
  // One month back; a month-end stays a month-end (31 Oct -> 30 Sep).
  const back = addMonths(asAtDate, -1);
  return { asAtDate: isMonthEnd(asAtDate) ? monthEndOf(back) : back, label: "Previous period" };
}

// ---- shared helpers -------------------------------------------------------------------------------

const UNASSIGNED_KEY = "dimension:unassigned";

interface Names { readonly name: (code: string) => string; readonly type: (code: string) => AccountType | null; readonly has: (code: string) => boolean }

function accountLookup(repository: AccountingRepository): Names {
  const map = new Map<string, { name: string; type: AccountType }>();
  for (const a of repository.listAccounts({ includeInactive: true })) if (!map.has(a.code)) map.set(a.code, { name: a.name, type: a.type });
  return {
    name: (code) => (code === "RETAINED_EARNINGS" ? "Retained earnings" : map.get(code)?.name ?? code),
    type: (code) => (code === "RETAINED_EARNINGS" ? "EQUITY" : map.get(code)?.type ?? null),
    has: (code) => map.has(code),
  };
}

/** `account=A&account=B` or `account=A,B` -> ["A","B"]; undefined stays undefined. */
export function listParam(value: string | readonly string[] | undefined): string[] | undefined {
  if (value === undefined) return undefined;
  const parts = (Array.isArray(value) ? value : [value]).flatMap((v) => String(v).split(",")).map((v) => v.trim()).filter((v) => v !== "");
  return parts.length === 0 ? undefined : [...new Set(parts)];
}

const sortedCodes = (codes: Iterable<string>): string[] => [...new Set(codes)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

function addColumn(values: Cells, key: string, amount: number): void {
  values[key] = amount;
}

// ---- Profit and Loss ------------------------------------------------------------------------------

type SectionId = PnlColumnsSection["id"];
const SECTIONS: ReadonlyArray<{ id: SectionId; title: string }> = [
  { id: "income", title: "Income" },
  { id: "cost-of-sales", title: "Cost of sales" },
  { id: "other-expenses", title: "Other expenses" },
];
type ColumnData = Record<SectionId, Map<string, number>>;
const emptyData = (): ColumnData => ({ income: new Map(), "cost-of-sales": new Map(), "other-expenses": new Map() });

function refuseParties(input: { customerId?: string; supplierId?: string; itemId?: string }): void {
  if (input.customerId !== undefined) {
    throw new RepositoryValidationError("Filtering by customer is not available yet: the books do not record a customer on every journal entry, so a filtered report would leave entries out.");
  }
  if (input.supplierId !== undefined) {
    throw new RepositoryValidationError("Filtering by supplier is not available yet: the books do not record a supplier on every journal entry, so a filtered report would leave entries out.");
  }
  if (input.itemId !== undefined) {
    throw new RepositoryValidationError("Filtering by item is not available yet: income and cost are not posted item by item, so a filtered report would be wrong.");
  }
}

export function getProfitAndLossColumns(repository: AccountingRepository, input: ProfitAndLossColumnsInput): ProfitAndLossColumnsReport {
  refuseParties(input);
  const columnsBy: PnlColumnsBy = input.columnsBy ?? "total";
  const compare: PnlCompare = input.compare ?? "none";
  const percent: PercentMode = input.percent ?? "none";
  if (columnsBy === "customer") throw new RepositoryValidationError("Columns by customer are not available yet.");
  if (compare !== "none" && columnsBy !== "total") {
    throw new RepositoryValidationError("Compare to can only be used with the Total column. Choose Display columns by Total, or turn Compare to off.");
  }
  if (compare !== "none" && percent === "row") {
    throw new RepositoryValidationError("% of row needs a Total column to divide by, so it cannot be used with Compare to. Use % of column or % of income.");
  }
  const { fromDate, toDate } = input;
  if (fromDate !== undefined) assertDate("From date", fromDate);
  if (toDate !== undefined) assertDate("To date", toDate);
  if (fromDate !== undefined && toDate !== undefined && fromDate > toDate) throw new RepositoryValidationError("From date cannot be after the to date.");
  if ((columnsBy === "month" || columnsBy === "quarter" || columnsBy === "year") && (fromDate === undefined || toDate === undefined)) {
    throw new RepositoryValidationError("Columns by month, quarter or year need both a from date and a to date.");
  }
  if (compare !== "none" && (fromDate === undefined || toDate === undefined)) {
    throw new RepositoryValidationError("Compare to needs both a from date and a to date.");
  }
  if (columnsBy === "business" && input.businessId !== undefined) {
    throw new RepositoryValidationError("Columns by business show every business, so leave the business filter out (or choose another column type).");
  }
  if (columnsBy === "project" && input.projectId !== undefined) {
    throw new RepositoryValidationError("Columns by project show every project, so leave the project filter out (or choose another column type).");
  }

  const names = accountLookup(repository);
  const accounts = input.account === undefined ? undefined : new Set(input.account);
  for (const code of accounts ?? []) {
    if (!names.has(code)) throw new RepositoryValidationError(`Account "${code}" was not found, so the report cannot be filtered by it.`);
  }
  let types: Set<string> | undefined;
  if (input.accountType !== undefined) {
    types = new Set();
    for (const t of input.accountType) {
      const upper = t.toUpperCase();
      if (!(ACCOUNT_TYPES as readonly string[]).includes(upper)) {
        throw new RepositoryValidationError(`"${t}" is not an account type. Choose from: ${ACCOUNT_TYPES.join(", ")}.`);
      }
      if (upper !== "INCOME" && upper !== "EXPENSE") {
        throw new RepositoryValidationError("The Profit and Loss only has INCOME and EXPENSE accounts. Choose one of those as the account type.");
      }
      types.add(upper);
    }
  }

  const baseFilter = (extra: { fromDate?: string; toDate?: string; businessId?: string; projectId?: string }) => ({
    ...(extra.businessId === undefined ? {} : { businessId: extra.businessId }),
    ...(extra.projectId === undefined ? {} : { projectId: extra.projectId }),
    ...(extra.fromDate === undefined ? {} : { fromDate: extra.fromDate }),
    ...(extra.toDate === undefined ? {} : { toDate: extra.toDate }),
  });

  // The basis is settled ONCE, by the consolidated total call, and passed explicitly to every other column,
  // so a business whose own default differs can never put a CASH column beside an ACCRUAL one.
  const totalReport = repository.getProfitAndLoss({
    ...baseFilter({ ...(input.businessId === undefined ? {} : { businessId: input.businessId }), ...(input.projectId === undefined ? {} : { projectId: input.projectId }), ...(fromDate === undefined ? {} : { fromDate }), ...(toDate === undefined ? {} : { toDate }) }),
    ...(input.basis === undefined ? {} : { basis: input.basis }),
  });
  const basis = totalReport.basis;
  const run = (extra: { fromDate?: string; toDate?: string; businessId?: string; projectId?: string }): ProfitAndLossReport =>
    repository.getProfitAndLoss({ ...baseFilter(extra), basis });

  const keep = (account: string, type: "INCOME" | "EXPENSE"): boolean =>
    (accounts === undefined || accounts.has(account)) && (types === undefined || types.has(type));
  const toData = (report: ProfitAndLossReport): ColumnData => {
    const data = emptyData();
    for (const r of report.income) if (keep(r.account, "INCOME")) data.income.set(r.account, r.creditPaise - r.debitPaise);
    for (const r of report.costOfSales) if (keep(r.account, "EXPENSE")) data["cost-of-sales"].set(r.account, r.debitPaise - r.creditPaise);
    for (const r of report.otherExpenses) if (keep(r.account, "EXPENSE")) data["other-expenses"].set(r.account, r.debitPaise - r.creditPaise);
    return data;
  };

  const columns: ReportColumn[] = [];
  const data = new Map<string, ColumnData>();
  const totalData = toData(totalReport);
  const totalFrom = fromDate ?? null;
  const totalTo = toDate ?? null;

  if (columnsBy === "month" || columnsBy === "quarter" || columnsBy === "year") {
    for (const p of periodRanges(fromDate as string, toDate as string, columnsBy)) {
      columns.push({ key: p.key, label: p.label, fromDate: p.fromDate, toDate: p.toDate, kind: "period" });
      data.set(p.key, toData(run({ ...(input.businessId === undefined ? {} : { businessId: input.businessId }), ...(input.projectId === undefined ? {} : { projectId: input.projectId }), fromDate: p.fromDate, toDate: p.toDate })));
    }
  } else if (columnsBy === "business" || columnsBy === "project") {
    const items = columnsBy === "business"
      ? repository.listBusinesses().map((b) => ({ id: b.id, name: b.name }))
      : repository.listProjects().map((p) => ({ id: p.id, name: p.name }));
    const named: ColumnData[] = [];
    for (const item of items) {
      const report = run({
        ...(columnsBy === "business" ? { businessId: item.id } : input.businessId === undefined ? {} : { businessId: input.businessId }),
        ...(columnsBy === "project" ? { projectId: item.id } : {}),
        ...(fromDate === undefined ? {} : { fromDate }),
        ...(toDate === undefined ? {} : { toDate }),
      });
      if (report.income.length + report.expenses.length === 0) continue; // no activity: no column
      const key = `dimension:${columnsBy}:${item.id}`;
      columns.push({ key, label: item.name, fromDate: totalFrom, toDate: totalTo, kind: "dimension" });
      const d = toData(report);
      data.set(key, d);
      named.push(d);
    }
    // "Not assigned": the part of the consolidated figure that no named column holds.
    const residual = emptyData();
    let anyResidual = false;
    for (const section of SECTIONS) {
      for (const code of totalData[section.id].keys()) residual[section.id].set(code, totalData[section.id].get(code) ?? 0);
      for (const d of named) for (const [code, amount] of d[section.id]) residual[section.id].set(code, (residual[section.id].get(code) ?? 0) - amount);
      for (const [code, amount] of [...residual[section.id]]) {
        if (amount === 0) residual[section.id].delete(code);
        else anyResidual = true;
      }
    }
    if (anyResidual) {
      columns.push({ key: UNASSIGNED_KEY, label: "Not assigned", fromDate: totalFrom, toDate: totalTo, kind: "dimension" });
      data.set(UNASSIGNED_KEY, residual);
    }
  }

  columns.push({ key: "total", label: "Total",fromDate: totalFrom, toDate: totalTo, kind: "total" });
  data.set("total", totalData);

  if (compare !== "none") {
    const range = comparisonRange(fromDate as string, toDate as string, compare);
    columns.push({ key: "compare", label: range.label, fromDate: range.fromDate, toDate: range.toDate, kind: "compare" });
    data.set("compare", toData(run({ ...(input.businessId === undefined ? {} : { businessId: input.businessId }), ...(input.projectId === undefined ? {} : { projectId: input.projectId }), fromDate: range.fromDate, toDate: range.toDate })));
    columns.push({ key: "change", label: "Change", fromDate: null, toDate: null, kind: "change" });
  }

  const valueKeys = columns.filter((c) => c.kind !== "change").map((c) => c.key);
  const cell = (section: SectionId, code: string, key: string): number => data.get(key)?.[section].get(code) ?? 0;
  const withChange = (values: Cells): number | undefined => {
    if (compare === "none") return undefined;
    values["change"] = (values["total"] as number) - (values["compare"] as number);
    return values["change"];
  };
  const changePct = (values: Cells): number | null => changeBasisPoints(values["total"] as number, values["compare"] as number);
  const percentsOf = (values: Cells, divisors: Cells): Percents | undefined => {
    if (percent === "none") return undefined;
    const out: Percents = {};
    for (const key of valueKeys) {
      const divisor = percent === "row" ? (values["total"] as number) : (divisors[key] as number);
      out[key] = basisPoints(values[key] as number, divisor);
    }
    return out;
  };

  // Section totals first: the "% of column" and "% of income" divisors come from them.
  const sectionTotals = new Map<SectionId, Cells>();
  for (const section of SECTIONS) {
    const totals: Cells = {};
    for (const key of valueKeys) {
      let sum = 0;
      for (const amount of data.get(key)?.[section.id].values() ?? []) sum += amount;
      addColumn(totals, key, sum);
    }
    withChange(totals);
    sectionTotals.set(section.id, totals);
  }
  const incomeTotals = sectionTotals.get("income") as Cells;
  const grossProfit: Cells = {};
  const netProfit: Cells = {};
  for (const key of valueKeys) {
    addColumn(grossProfit, key, (incomeTotals[key] as number) - ((sectionTotals.get("cost-of-sales") as Cells)[key] as number));
    addColumn(netProfit, key, (grossProfit[key] as number) - ((sectionTotals.get("other-expenses") as Cells)[key] as number));
  }
  withChange(grossProfit);
  withChange(netProfit);

  const sections: PnlColumnsSection[] = SECTIONS.map(({ id, title }) => {
    const divisors: Cells = percent === "income" ? incomeTotals : (sectionTotals.get(id) as Cells);
    const codes = sortedCodes(valueKeys.flatMap((key) => [...(data.get(key)?.[id].keys() ?? [])]));
    const rows: PnlColumnsRow[] = codes.map((code) => {
      const values: Cells = {};
      for (const key of valueKeys) addColumn(values, key, cell(id, code, key));
      const change = withChange(values);
      const percents = percentsOf(values, divisors);
      return {
        account: code,
        accountName: names.name(code),
        values,
        ...(percents === undefined ? {} : { percents }),
        ...(change === undefined ? {} : { change, changePercentBasisPoints: changePct(values) }),
      };
    });
    const totals = sectionTotals.get(id) as Cells;
    const totalPercents = percentsOf(totals, divisors);
    return {
      id, title, rows, totals,
      ...(totalPercents === undefined ? {} : { totalPercents }),
      ...(compare === "none" ? {} : { totalChangePercentBasisPoints: changePct(totals) }),
    };
  });

  const grossPercents = percentsOf(grossProfit, incomeTotals);
  const netPercents = percentsOf(netProfit, incomeTotals);
  return {
    columns, sections, grossProfit, netProfit,
    ...(grossPercents === undefined ? {} : { grossProfitPercents: grossPercents }),
    ...(netPercents === undefined ? {} : { netProfitPercents: netPercents }),
    ...(compare === "none" ? {} : {
      grossProfitChangePercentBasisPoints: changePct(grossProfit),
      netProfitChangePercentBasisPoints: changePct(netProfit),
    }),
    basis, columnsBy, compare, percent,
  };
}

// ---- Balance Sheet and Trial Balance: as-at columns -----------------------------------------------

interface AsAtPlan { readonly columns: ReportColumn[]; readonly asAt: Map<string, string> }

function planAsAtColumns(repository: AccountingRepository, input: AsAtColumnsInput): { plan: AsAtPlan; columnsBy: AsAtColumnsBy; compare: AsAtCompare; asAtDate: string } {
  const columnsBy: AsAtColumnsBy = input.columnsBy ?? "total";
  const compare: AsAtCompare = input.compare ?? "none";
  if (compare !== "none" && columnsBy !== "total") {
    throw new RepositoryValidationError("Compare to can only be used with the Total column. Choose Display columns by Total, or turn Compare to off.");
  }
  const asAtDate = input.asAtDate ?? repository.today();
  assertDate("As-at date", asAtDate);
  const columns: ReportColumn[] = [];
  const asAt = new Map<string, string>();
  if (columnsBy === "total") {
    columns.push({ key: "total", label: `As at ${niceDate(asAtDate)}`, fromDate: null, toDate: asAtDate, kind: "total" });
    asAt.set("total", asAtDate);
    if (compare !== "none") {
      const c = comparisonAsAt(asAtDate, compare);
      columns.push({ key: "compare", label: `${c.label} (as at ${niceDate(c.asAtDate)})`, fromDate: null, toDate: c.asAtDate, kind: "compare" });
      asAt.set("compare", c.asAtDate);
      columns.push({ key: "change", label: "Change", fromDate: null, toDate: null, kind: "change" });
    }
  } else {
    let start = fyStartOf(asAtDate);
    if (columnsBy === "year") {
      const row = repository.db
        .prepare(`SELECT MIN(entry_date) AS first FROM journal_entries ${input.businessId === undefined ? "" : "WHERE business_id = ?"}`)
        .get(...(input.businessId === undefined ? [] : [input.businessId])) as { first: string | null };
      if (row.first !== null && row.first < start) start = fyStartOf(row.first);
    }
    for (const p of periodRanges(start, asAtDate, columnsBy)) {
      columns.push({ key: p.key, label: p.label, fromDate: null, toDate: p.toDate, kind: "period" });
      asAt.set(p.key, p.toDate);
    }
  }
  return { plan: { columns, asAt }, columnsBy, compare, asAtDate };
}

export function getBalanceSheetColumns(repository: AccountingRepository, input: AsAtColumnsInput): BalanceSheetColumnsReport {
  if (input.projectId !== undefined) {
    throw new RepositoryValidationError("The Balance Sheet cannot be filtered by project: there is no per-project Balance Sheet.");
  }
  const { plan, columnsBy, compare } = planAsAtColumns(repository, input);
  const names = accountLookup(repository);
  const reports = new Map(plan.columns.filter((c) => c.kind !== "change").map((c) => [
    c.key,
    repository.getBalanceSheet({ ...(input.businessId === undefined ? {} : { businessId: input.businessId }), asAtDate: plan.asAt.get(c.key) as string }),
  ]));
  const keys = plan.columns.filter((c) => c.kind !== "change").map((c) => c.key);
  const defs = [
    { id: "assets", title: "Assets", rows: (r: ReturnType<typeof reports.get>) => r?.assets ?? [], total: (r: ReturnType<typeof reports.get>) => r?.totalAssetsPaise ?? 0 },
    { id: "liabilities", title: "Liabilities", rows: (r: ReturnType<typeof reports.get>) => r?.liabilities ?? [], total: (r: ReturnType<typeof reports.get>) => r?.totalLiabilitiesPaise ?? 0 },
    { id: "equity", title: "Equity", rows: (r: ReturnType<typeof reports.get>) => r?.equity ?? [], total: (r: ReturnType<typeof reports.get>) => r?.totalEquityPaise ?? 0 },
  ] as const;
  const addChange = (values: Cells): number | undefined => {
    if (compare === "none") return undefined;
    values["change"] = (values["total"] as number) - (values["compare"] as number);
    return values["change"];
  };
  const pct = (values: Cells): number | null => changeBasisPoints(values["total"] as number, values["compare"] as number);
  const sections: BalanceSheetColumnsSection[] = defs.map((def) => {
    const codes = sortedCodes(keys.flatMap((k) => def.rows(reports.get(k)).map((r) => r.account)));
    const rows: AsAtColumnsRow[] = codes.map((code) => {
      const values: Cells = {};
      for (const k of keys) values[k] = def.rows(reports.get(k)).find((r) => r.account === code)?.balancePaise ?? 0;
      const change = addChange(values);
      return { account: code, accountName: names.name(code), values, ...(change === undefined ? {} : { change, changePercentBasisPoints: pct(values) }) };
    });
    const totals: Cells = {};
    for (const k of keys) totals[k] = def.total(reports.get(k));
    addChange(totals);
    return { id: def.id, title: def.title, rows, totals, ...(compare === "none" ? {} : { totalChangePercentBasisPoints: pct(totals) }) };
  });
  const both: Cells = {};
  for (const k of keys) both[k] = (reports.get(k)?.totalLiabilitiesPaise ?? 0) + (reports.get(k)?.totalEquityPaise ?? 0);
  addChange(both);
  return {
    columns: plan.columns, sections, totalLiabilitiesAndEquity: both,
    ...(compare === "none" ? {} : { totalLiabilitiesAndEquityChangePercentBasisPoints: pct(both) }),
    columnsBy, compare,
  };
}

export function getTrialBalanceColumns(repository: AccountingRepository, input: AsAtColumnsInput): TrialBalanceColumnsReport {
  const { plan, columnsBy, compare } = planAsAtColumns(repository, input);
  const names = accountLookup(repository);
  const keys = plan.columns.filter((c) => c.kind !== "change").map((c) => c.key);
  const reports = new Map(keys.map((k) => [
    k,
    repository.getTrialBalance({
      ...(input.businessId === undefined ? {} : { businessId: input.businessId }),
      ...(input.projectId === undefined ? {} : { projectId: input.projectId }),
      asAtDate: plan.asAt.get(k) as string,
    }),
  ]));
  const codes = sortedCodes(keys.flatMap((k) => (reports.get(k) ?? []).map((r) => r.account as string)));
  const rows: TrialBalanceColumnsRow[] = codes.map((code) => {
    const debit: Cells = {};
    const credit: Cells = {};
    const net: Cells = {};
    for (const k of keys) {
      const row = (reports.get(k) ?? []).find((r) => r.account === code);
      debit[k] = row?.debitPaise ?? 0;
      credit[k] = row?.creditPaise ?? 0;
      net[k] = (debit[k] as number) - (credit[k] as number);
    }
    let change: number | undefined;
    if (compare !== "none") {
      change = (net["total"] as number) - (net["compare"] as number);
      debit["change"] = (debit["total"] as number) - (debit["compare"] as number);
      credit["change"] = (credit["total"] as number) - (credit["compare"] as number);
      net["change"] = change;
    }
    return {
      account: code, accountName: names.name(code), type: names.type(code), debit, credit, net,
      ...(change === undefined ? {} : { change, changePercentBasisPoints: changeBasisPoints(net["total"] as number, net["compare"] as number) }),
    };
  });
  const totals = { debit: {} as Cells, credit: {} as Cells };
  const balanced: Record<string, boolean> = {};
  for (const k of keys) {
    totals.debit[k] = rows.reduce((t, r) => t + (r.debit[k] as number), 0);
    totals.credit[k] = rows.reduce((t, r) => t + (r.credit[k] as number), 0);
    balanced[k] = totals.debit[k] === totals.credit[k];
  }
  if (compare !== "none") {
    totals.debit["change"] = (totals.debit["total"] as number) - (totals.debit["compare"] as number);
    totals.credit["change"] = (totals.credit["total"] as number) - (totals.credit["compare"] as number);
  }
  return { columns: plan.columns, rows, totals, balanced, columnsBy, compare };
}
