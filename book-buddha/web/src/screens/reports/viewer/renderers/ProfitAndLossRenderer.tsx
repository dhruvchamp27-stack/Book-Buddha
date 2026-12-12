import { useQuery } from "@tanstack/react-query";
import { useMemo, type ReactElement } from "react";
import { useNavigate } from "react-router";
import { ApiError, apiGet } from "../../../../lib/api.js";
import { ReportEmpty, ReportError, ReportSkeleton, ReportTable, type ReportSection } from "../ReportTable.js";
import { registerReportRenderer } from "../registry.js";
import type { ReportRendererProps } from "../types.js";

interface Row {
  account: string;
  balancePaise: number;
}

/**
 * GET /reports/profit-and-loss. The first five fields exist today. The rest are being added by the server
 * (plan P9-Q5: added fields only): when `costOfSales` and `grossProfitPaise` are there the report shows
 * Income, Cost of sales, Gross profit, Other expenses, Net profit.
 */
export interface ProfitAndLossResponse {
  income: Row[];
  expenses: Row[];
  totalIncomePaise: number;
  totalExpensesPaise: number;
  netProfitPaise: number;
  basis?: "CASH" | "ACCRUAL";
  costOfSales?: Row[];
  totalCostOfSalesPaise?: number;
  grossProfitPaise?: number;
  /** Optional: if the server sends expenses without the cost-of-sales rows, these are used as they are. */
  otherExpenses?: Row[];
  totalOtherExpensesPaise?: number;
}

export function buildProfitAndLossSections(r: ProfitAndLossResponse): ReportSection[] {
  // The server's balance is debit minus credit, so an income (credit) account comes back negative. It is shown on its
  // natural side, the same way the Phase 8 project statement shows it (OverviewTab `shown`): a sign flip, not a sum.
  const toRows = (rows: Row[], credit = false) => rows.map((x) => ({ code: x.account, paise: credit ? -x.balancePaise : x.balancePaise }));
  const income: ReportSection = { id: "income", title: "Income", rows: toRows(r.income, true), totalLabel: "Total for Income", totalPaise: r.totalIncomePaise };
  const net: ReportSection = { id: "net", title: "Net profit", rows: [], totalLabel: "Net profit", totalPaise: r.netProfitPaise, emphasis: "result" };

  if (r.costOfSales !== undefined && r.grossProfitPaise !== undefined) {
    const cosCodes = new Set(r.costOfSales.map((x) => x.account));
    // Selecting rows, not adding them up: the server's own other-expenses rows win; otherwise drop the cost-of-sales accounts.
    const otherRows = r.otherExpenses ?? r.expenses.filter((x) => !cosCodes.has(x.account));
    const other: ReportSection = { id: "other-expenses", title: "Other expenses", rows: toRows(otherRows), totalLabel: "Total for Other expenses" };
    if (r.totalOtherExpensesPaise !== undefined) other.totalPaise = r.totalOtherExpensesPaise;
    return [
      income,
      { id: "cost-of-sales", title: "Cost of sales", rows: toRows(r.costOfSales), totalLabel: "Total for Cost of sales", ...(r.totalCostOfSalesPaise !== undefined ? { totalPaise: r.totalCostOfSalesPaise } : {}) },
      { id: "gross", title: "Gross profit", rows: [], totalLabel: "Gross profit", totalPaise: r.grossProfitPaise, emphasis: "result" },
      other,
      net,
    ];
  }
  return [income, { id: "expenses", title: "Expenses", rows: toRows(r.expenses), totalLabel: "Total for Expenses", totalPaise: r.totalExpensesPaise }, net];
}

export function ProfitAndLossRenderer({ params, expandSignal, accountNames }: ReportRendererProps): ReactElement {
  const navigate = useNavigate();
  const query = {
    fromDate: params.fromDate || undefined,
    toDate: params.toDate || undefined,
    businessId: params.businessId ?? undefined,
    projectId: params.projectId ?? undefined,
    basis: params.basis,
  };
  const q = useQuery({
    queryKey: ["reports", "profit-and-loss", query],
    queryFn: () => apiGet<ProfitAndLossResponse>("/reports/profit-and-loss", query),
  });
  const data = q.data;
  const sections = useMemo(() => (data === undefined ? [] : buildProfitAndLossSections(data)), [data]);

  if (q.isPending) return <ReportSkeleton />;
  if (q.isError || data === undefined) {
    const message = q.error instanceof ApiError ? q.error.message : "The report could not be loaded.";
    return <ReportError message={message} onRetry={() => void q.refetch()} />;
  }
  const empty = data.income.length === 0 && data.expenses.length === 0 && (data.costOfSales?.length ?? 0) === 0;
  if (empty) return <ReportEmpty />;

  // Cash-basis figures are not backed by a ledger yet (plan Q4): only accrual figures open the entries behind them.
  const drill =
    params.basis === "ACCRUAL"
      ? (code: string): void => {
          const search = new URLSearchParams();
          if (params.fromDate !== "") search.set("from", params.fromDate);
          if (params.toDate !== "") search.set("to", params.toDate);
          navigate(`/reports/account/${encodeURIComponent(code)}?${search.toString()}`);
        }
      : undefined;

  return <ReportTable sections={sections} accountNames={accountNames} hideZero={params.nonZeroOnly} expandSignal={expandSignal} {...(drill !== undefined ? { onFigureClick: drill } : {})} />;
}

registerReportRenderer("profit-and-loss", ProfitAndLossRenderer);
