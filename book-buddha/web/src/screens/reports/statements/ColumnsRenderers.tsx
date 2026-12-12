import { useQuery } from "@tanstack/react-query";
import { Check, TriangleAlert } from "lucide-react";
import { useMemo, type ReactElement } from "react";
import { useNavigate } from "react-router";
import { ApiError, apiGet } from "../../../lib/api.js";
import { ColumnsTable, type ColsRow, type ColsSection, type FigureGroup, type SubColumn } from "../viewer/ColumnsTable.js";
import { buildColumnsParts, columnsApiPath } from "../viewer/columnsQuery.js";
import type { PercentMode } from "../viewer/choices.js";
import { ReportEmpty, ReportError, ReportSkeleton } from "../viewer/ReportTable.js";
import type { ReportRendererProps } from "../viewer/types.js";

/**
 * 9.8b: the three statements drawn with several columns (GET /reports/<statement>/columns). Every figure,
 * total, change and percentage below is the server's; these functions only line them up as a table.
 */
type Cells = Record<string, number>;
type Percents = Record<string, number | null>;

export interface ServerColumn {
  key: string;
  label: string;
  fromDate: string | null;
  toDate: string | null;
  kind: "period" | "dimension" | "total" | "compare" | "change";
}

interface PnlRow {
  account: string;
  accountName: string;
  values: Cells;
  percents?: Percents;
  change?: number;
  changePercentBasisPoints?: number | null;
}
interface PnlSection {
  id: "income" | "cost-of-sales" | "other-expenses";
  title: string;
  rows: PnlRow[];
  totals: Cells;
  totalPercents?: Percents;
  totalChangePercentBasisPoints?: number | null;
}
export interface PnlColumnsResponse {
  columns: ServerColumn[];
  sections: PnlSection[];
  grossProfit: Cells;
  netProfit: Cells;
  grossProfitPercents?: Percents;
  netProfitPercents?: Percents;
  grossProfitChangePercentBasisPoints?: number | null;
  netProfitChangePercentBasisPoints?: number | null;
}

interface AsAtRow {
  account: string;
  accountName: string;
  values: Cells;
  changePercentBasisPoints?: number | null;
}
export interface BsColumnsResponse {
  columns: ServerColumn[];
  sections: Array<{ id: "assets" | "liabilities" | "equity"; title: string; rows: AsAtRow[]; totals: Cells; totalChangePercentBasisPoints?: number | null }>;
  totalLiabilitiesAndEquity: Cells;
  totalLiabilitiesAndEquityChangePercentBasisPoints?: number | null;
}

export interface TbColumnsResponse {
  columns: ServerColumn[];
  rows: Array<{ account: string; accountName: string; debit: Cells; credit: Cells; changePercentBasisPoints?: number | null }>;
  totals: { debit: Cells; credit: Cells };
  balanced: Record<string, boolean>;
}

const PERCENT_HEAD: Record<PercentMode, string> = { none: "", row: "% of row", column: "% of column", income: "% of income" };

const allZero = (...sets: Array<Record<string, number> | undefined>): boolean => sets.every((s) => s === undefined || Object.values(s).every((v) => v === 0));

// ---- Profit and Loss -----------------------------------------------------------------------------------------

export function buildPnlColumns(r: PnlColumnsResponse, percent: PercentMode, drillOn: boolean): { groups: FigureGroup[]; sections: ColsSection[] } {
  const groups: FigureGroup[] = r.columns.map((c) => {
    if (c.kind === "change") {
      return { key: c.key, label: c.label, subs: [{ id: `${c.key}:v`, head: "Change", type: "money" }, { id: `${c.key}:p`, head: "Change %", type: "percent" }] };
    }
    const money: SubColumn = { id: `${c.key}:v`, head: "Amount", type: "money" };
    // Only a column that stands for a stretch of dates opens the entries behind a figure (a business or project column does not).
    if (drillOn && (c.kind === "period" || c.kind === "total" || c.kind === "compare") && c.fromDate !== null && c.toDate !== null) money.drill = { from: c.fromDate, to: c.toDate };
    const subs: SubColumn[] = [money];
    if (percent !== "none") subs.push({ id: `${c.key}:p`, head: PERCENT_HEAD[percent], type: "percent" });
    return { key: c.key, label: c.label, subs };
  });

  const cellsOf = (values: Cells, percents: Percents | undefined, changePct: number | null | undefined): Record<string, number | null | undefined> => {
    const out: Record<string, number | null | undefined> = {};
    for (const c of r.columns) {
      if (c.kind === "change") {
        out[`${c.key}:v`] = values["change"];
        out[`${c.key}:p`] = changePct;
      } else {
        out[`${c.key}:v`] = values[c.key];
        if (percents !== undefined) out[`${c.key}:p`] = percents[c.key];
      }
    }
    return out;
  };

  const sections: ColsSection[] = [];
  const toSection = (s: PnlSection): ColsSection => ({
    id: s.id,
    title: s.title,
    rows: s.rows.map((row): ColsRow => ({
      id: row.account,
      code: row.account,
      label: row.accountName,
      cells: cellsOf(row.values, row.percents, row.changePercentBasisPoints),
      zero: allZero(row.values),
    })),
    total: { label: `Total for ${s.title}`, cells: cellsOf(s.totals, s.totalPercents, s.totalChangePercentBasisPoints) },
  });
  for (const s of r.sections) {
    if (s.rows.length === 0) continue;
    sections.push(toSection(s));
    // Gross profit sits between the cost of sales and the other expenses (and only when there is a cost of sales).
    if (s.id === "cost-of-sales") {
      sections.push({ id: "gross", title: "Gross profit", rows: [], emphasis: "result", total: { label: "Gross profit", cells: cellsOf(r.grossProfit, r.grossProfitPercents, r.grossProfitChangePercentBasisPoints) } });
    }
  }
  if (sections.length > 0) {
    sections.push({ id: "net", title: "Net profit", rows: [], emphasis: "result", total: { label: "Net profit", cells: cellsOf(r.netProfit, r.netProfitPercents, r.netProfitChangePercentBasisPoints) } });
  }
  return { groups, sections };
}

// ---- Balance Sheet -------------------------------------------------------------------------------------------

export function buildBalanceSheetColumns(r: BsColumnsResponse): { groups: FigureGroup[]; sections: ColsSection[] } {
  const groups: FigureGroup[] = r.columns.map((c) =>
    c.kind === "change"
      ? { key: c.key, label: c.label, subs: [{ id: `${c.key}:v`, head: "Change", type: "money" }, { id: `${c.key}:p`, head: "Change %", type: "percent" }] }
      : { key: c.key, label: c.label, subs: [{ id: `${c.key}:v`, head: "Balance", type: "money" }] },
  );
  const cellsOf = (values: Cells, changePct: number | null | undefined): Record<string, number | null | undefined> => {
    const out: Record<string, number | null | undefined> = {};
    for (const c of r.columns) {
      if (c.kind === "change") {
        out[`${c.key}:v`] = values["change"];
        out[`${c.key}:p`] = changePct;
      } else out[`${c.key}:v`] = values[c.key];
    }
    return out;
  };
  const sections: ColsSection[] = r.sections.map((s) => ({
    id: s.id,
    title: s.title,
    rows: s.rows.map((row): ColsRow => ({ id: row.account, code: row.account, label: row.accountName, cells: cellsOf(row.values, row.changePercentBasisPoints), zero: allZero(row.values) })),
    total: { label: `Total for ${s.title}`, cells: cellsOf(s.totals, s.totalChangePercentBasisPoints) },
  }));
  sections.push({
    id: "liabilities-and-equity",
    title: "Total liabilities and equity",
    rows: [],
    emphasis: "result",
    total: { label: "Total liabilities and equity", cells: cellsOf(r.totalLiabilitiesAndEquity, r.totalLiabilitiesAndEquityChangePercentBasisPoints) },
  });
  return { groups, sections };
}

// ---- Trial Balance -------------------------------------------------------------------------------------------

export function buildTrialBalanceColumns(r: TbColumnsResponse): { groups: FigureGroup[]; sections: ColsSection[] } {
  const groups: FigureGroup[] = r.columns.map((c) => {
    const subs: SubColumn[] = [
      { id: `${c.key}:d`, head: "Debit", type: "side" },
      { id: `${c.key}:c`, head: "Credit", type: "side" },
    ];
    if (c.kind === "change") subs.push({ id: `${c.key}:p`, head: "Change %", type: "percent" });
    return { key: c.key, label: c.label, subs };
  });
  const cellsOf = (debit: Cells, credit: Cells, changePct: number | null | undefined): Record<string, number | null | undefined> => {
    const out: Record<string, number | null | undefined> = {};
    for (const c of r.columns) {
      out[`${c.key}:d`] = debit[c.key];
      out[`${c.key}:c`] = credit[c.key];
      if (c.kind === "change") out[`${c.key}:p`] = changePct;
    }
    return out;
  };
  const byGroup: Record<string, ReactElement | null> = {};
  for (const c of r.columns) {
    if (c.kind === "change") {
      byGroup[c.key] = null;
      continue;
    }
    const ok = r.balanced[c.key] === true;
    byGroup[c.key] = ok ? (
      <span role="status" className="inline-flex items-center gap-ds-1 text-success">
        <Check size={16} aria-hidden="true" /> Debits = Credits
      </span>
    ) : (
      <span role="alert" className="inline-flex items-center gap-ds-1 text-danger">
        <TriangleAlert size={16} aria-hidden="true" /> Debits and credits do not match
      </span>
    );
  }
  const section: ColsSection = {
    id: "accounts",
    title: "",
    rows: r.rows.map((row): ColsRow => ({ id: row.account, code: row.account, label: row.accountName, cells: cellsOf(row.debit, row.credit, row.changePercentBasisPoints), zero: allZero(row.debit, row.credit) })),
    total: { label: "Total", cells: cellsOf(r.totals.debit, r.totals.credit, undefined) },
    marks: { label: "Check", byGroup },
  };
  return { groups, sections: [section] };
}

// ---- The renderers -------------------------------------------------------------------------------------------

function useColumnsQuery<T>(def: ReportRendererProps["def"], params: ReportRendererProps["params"], path: string): { url: string; q: ReturnType<typeof useQuery<T>> } {
  const url = columnsApiPath(path, buildColumnsParts(def, params));
  const q = useQuery<T>({ queryKey: ["reports", `${path}`, url], queryFn: () => apiGet<T>(url) });
  return { url, q };
}

function Failed({ q }: { q: { error: unknown; refetch: () => unknown } }): ReactElement {
  const message = q.error instanceof ApiError ? q.error.message : "The report could not be loaded.";
  return <ReportError message={message} onRetry={() => void q.refetch()} />;
}

export function ProfitAndLossColumnsRenderer({ def, params, expandSignal }: ReportRendererProps): ReactElement {
  const navigate = useNavigate();
  const { q } = useColumnsQuery<PnlColumnsResponse>(def, params, "/reports/profit-and-loss/columns");
  const percent = params.columns?.percent ?? "none";
  // Cash-basis figures are not backed by a ledger yet: only accrual figures open the entries behind them.
  const drillOn = params.basis === "ACCRUAL";
  const table = useMemo(() => (q.data === undefined ? undefined : buildPnlColumns(q.data, percent, drillOn)), [q.data, percent, drillOn]);
  if (q.isPending) return <ReportSkeleton />;
  if (q.isError || table === undefined) return <Failed q={q} />;
  if (table.sections.length === 0) return <ReportEmpty />;
  return (
    <ColumnsTable
      firstHead="Account"
      groups={table.groups}
      sections={table.sections}
      hideZero={params.nonZeroOnly}
      expandSignal={expandSignal}
      onFigureClick={(code, drill) => navigate(`/reports/account/${encodeURIComponent(code)}?${new URLSearchParams({ from: drill.from, to: drill.to }).toString()}`)}
    />
  );
}

export function BalanceSheetColumnsRenderer({ def, params, expandSignal }: ReportRendererProps): ReactElement {
  const { q } = useColumnsQuery<BsColumnsResponse>(def, params, "/reports/balance-sheet/columns");
  const table = useMemo(() => (q.data === undefined ? undefined : buildBalanceSheetColumns(q.data)), [q.data]);
  if (q.isPending) return <ReportSkeleton />;
  if (q.isError || table === undefined) return <Failed q={q} />;
  if (table.sections.every((s) => s.rows.length === 0)) return <ReportEmpty />;
  return <ColumnsTable firstHead="Account" groups={table.groups} sections={table.sections} hideZero={params.nonZeroOnly} expandSignal={expandSignal} />;
}

export function TrialBalanceColumnsRenderer({ def, params, expandSignal }: ReportRendererProps): ReactElement {
  const { q } = useColumnsQuery<TbColumnsResponse>(def, params, "/reports/trial-balance/columns");
  const table = useMemo(() => (q.data === undefined ? undefined : buildTrialBalanceColumns(q.data)), [q.data]);
  if (q.isPending) return <ReportSkeleton />;
  if (q.isError || table === undefined) return <Failed q={q} />;
  if (table.sections.every((s) => s.rows.length === 0)) return <ReportEmpty />;
  return <ColumnsTable firstHead="Account" groups={table.groups} sections={table.sections} hideZero={params.nonZeroOnly} expandSignal={expandSignal} />;
}
