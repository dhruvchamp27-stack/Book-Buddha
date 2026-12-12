import { useQuery } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { ReportMoney } from "../viewer/customize/ReportMoney.js";
import { ApiError, apiGet } from "../../../lib/api.js";
import { ReportEmpty, ReportError, ReportSkeleton } from "../viewer/ReportTable.js";
import { useReportFormat } from "../viewer/customize/ReportFormatContext.js";
import type { ReportRendererProps } from "../viewer/types.js";

/** GET /reports/trial-balance: a bare array. Each account is its NET balance on one side; the other side is 0. */
export interface TrialBalanceRow {
  account: string;
  debitPaise: number;
  creditPaise: number;
}

/** A side with nothing on it shows as a dash, never as 0.00. */
function Side({ paise }: { paise: number }): ReactElement {
  return paise === 0 ? <ReportMoney paise={0} zeroAsEmpty className="text-text-muted" /> : <ReportMoney paise={paise} />;
}

export function TrialBalanceRenderer({ params, accountNames }: ReportRendererProps): ReactElement {
  const { hideRow } = useReportFormat();
  const query = { asAtDate: params.asAtDate || undefined, businessId: params.businessId ?? undefined, projectId: params.projectId ?? undefined };
  const q = useQuery({
    queryKey: ["reports", "trial-balance", query],
    queryFn: () => apiGet<TrialBalanceRow[]>("/reports/trial-balance", query),
  });

  if (q.isPending) return <ReportSkeleton />;
  if (q.isError || q.data === undefined) {
    const message = q.error instanceof ApiError ? q.error.message : "The report could not be loaded.";
    return <ReportError message={message} onRetry={() => void q.refetch()} />;
  }
  const rows = q.data.filter((r) => {
    const isZero = r.debitPaise === 0 && r.creditPaise === 0;
    return !(params.nonZeroOnly && isZero) && !hideRow(r.account, isZero);
  });
  if (rows.length === 0) return <ReportEmpty />;

  // The server sends no totals for this report, so none are shown (nothing is added up in the browser).
  return (
    <table className="w-full border-collapse text-body">
      <thead>
        <tr className="border-b border-border-strong">
          <th scope="col" className="py-ds-2 pr-ds-4 text-left text-body-strong">Account</th>
          <th scope="col" className="py-ds-2 pl-ds-4 text-right text-body-strong">Debit</th>
          <th scope="col" className="py-ds-2 pl-ds-4 text-right text-body-strong">Credit</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.account}>
            <td className="py-ds-1 pr-ds-4">{accountNames?.get(r.account) ?? r.account}</td>
            <td className="py-ds-1 pl-ds-4 text-right"><Side paise={r.debitPaise} /></td>
            <td className="py-ds-1 pl-ds-4 text-right"><Side paise={r.creditPaise} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
