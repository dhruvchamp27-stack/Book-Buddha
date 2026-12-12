import { useQuery } from "@tanstack/react-query";
import { Check, TriangleAlert } from "lucide-react";
import { useMemo, type ReactElement } from "react";
import { ReportMoney } from "../viewer/customize/ReportMoney.js";
import { ApiError, apiGet } from "../../../lib/api.js";
import { ReportEmpty, ReportError, ReportSkeleton, ReportTable, type ReportSection, type ReportTableRow } from "../viewer/ReportTable.js";
import type { ReportRendererProps } from "../viewer/types.js";

interface Row {
  account: string;
  balancePaise: number;
}

/** GET /reports/balance-sheet. Liabilities and equity already come on their natural (credit) side, positive. */
export interface BalanceSheetResponse {
  assets: Row[];
  liabilities: Row[];
  equity: Row[];
  totalAssetsPaise: number;
  totalLiabilitiesPaise: number;
  totalEquityPaise: number;
  retainedEarnings: {
    totalPaise: number;
    split: { broughtForwardPaise: number; profitForYearPaise: number } | null;
    unsplitReason: string | null;
  };
}

const RETAINED = "RETAINED_EARNINGS";

export function buildBalanceSheetSections(r: BalanceSheetResponse): ReportSection[] {
  const toRows = (rows: Row[]): ReportTableRow[] => rows.map((x) => ({ code: x.account, paise: x.balancePaise }));
  const postedEquity = toRows(r.equity.filter((x) => x.account !== RETAINED));
  const split = r.retainedEarnings.split;
  const retained: ReportTableRow[] =
    split !== null
      ? [
          { label: "Retained earnings brought forward", paise: split.broughtForwardPaise },
          { label: "Profit for the year", paise: split.profitForYearPaise },
        ]
      : [{ label: "Retained earnings", paise: r.retainedEarnings.totalPaise }];
  return [
    { id: "assets", title: "Assets", rows: toRows(r.assets), totalLabel: "Total for Assets", totalPaise: r.totalAssetsPaise },
    { id: "liabilities", title: "Liabilities", rows: toRows(r.liabilities), totalLabel: "Total for Liabilities", totalPaise: r.totalLiabilitiesPaise },
    { id: "equity", title: "Equity", rows: [...postedEquity, ...retained], totalLabel: "Total for Equity", totalPaise: r.totalEquityPaise },
  ];
}

export function BalanceSheetRenderer({ params, expandSignal, accountNames }: ReportRendererProps): ReactElement {
  const query = { asAtDate: params.asAtDate || undefined, businessId: params.businessId ?? undefined };
  const q = useQuery({
    queryKey: ["reports", "balance-sheet", query],
    queryFn: () => apiGet<BalanceSheetResponse>("/reports/balance-sheet", query),
  });
  const data = q.data;
  const sections = useMemo(() => (data === undefined ? [] : buildBalanceSheetSections(data)), [data]);

  if (q.isPending) return <ReportSkeleton />;
  if (q.isError || data === undefined) {
    const message = q.error instanceof ApiError ? q.error.message : "The report could not be loaded.";
    return <ReportError message={message} onRetry={() => void q.refetch()} />;
  }
  if (data.assets.length === 0 && data.liabilities.length === 0 && data.equity.length <= 1 && data.totalAssetsPaise === 0) return <ReportEmpty />;

  // An equality check on the server's three totals, nothing is added up here.
  const balanced = data.totalAssetsPaise === data.totalLiabilitiesPaise + data.totalEquityPaise;
  return (
    <div className="flex flex-col gap-ds-4">
      <ReportTable sections={sections} accountNames={accountNames} hideZero={params.nonZeroOnly} expandSignal={expandSignal} />
      <div
        role={balanced ? "status" : "alert"}
        data-testid="balance-check"
        className={`flex flex-wrap items-center gap-x-ds-3 gap-y-ds-1 border-t border-border pt-ds-3 text-body ${balanced ? "text-success" : "text-danger"}`}
      >
        {balanced ? <Check size={16} aria-hidden="true" /> : <TriangleAlert size={16} aria-hidden="true" />}
        <span className="text-body-strong">{balanced ? "Assets = Liabilities + Equity" : "Assets do not equal Liabilities + Equity"}</span>
        <span className="text-text">
          <ReportMoney paise={data.totalAssetsPaise} withSign /> = <ReportMoney paise={data.totalLiabilitiesPaise} withSign /> + <ReportMoney paise={data.totalEquityPaise} withSign />
        </span>
      </div>
    </div>
  );
}
