import { useQuery } from "@tanstack/react-query";
import { Check, TriangleAlert } from "lucide-react";
import type { ReactElement } from "react";
import { ReportMoney } from "../viewer/customize/ReportMoney.js";
import { ApiError, apiGet } from "../../../lib/api.js";
import { ReportEmpty, ReportError, ReportSkeleton } from "../viewer/ReportTable.js";
import { useRegisterSections, useReportFormat } from "../viewer/customize/ReportFormatContext.js";
import type { ReportRendererProps } from "../viewer/types.js";

interface Line {
  label: string;
  inflowPaise: number;
  outflowPaise: number;
  netPaise: number;
}
interface Totals {
  inflowPaise: number;
  outflowPaise: number;
  netPaise: number;
}

/** GET /reports/cash-flow (from / to). */
export interface CashFlowResponse {
  from: string | null;
  to: string | null;
  openingCashPaise: number;
  sections: { operating: Line[]; investing: Line[]; financing: Line[] };
  totals: { operating: Totals; investing: Totals; financing: Totals };
  netChangePaise: number;
  closingCashPaise: number;
  tie: { closingFromLedgerPaise: number; ok: boolean };
}

const SECTIONS = [
  { key: "operating", title: "Operating activities" },
  { key: "investing", title: "Investing activities" },
  { key: "financing", title: "Financing activities" },
] as const;

const NUM = "py-ds-1 pl-ds-4 text-right";

export function CashFlowRenderer({ params }: ReportRendererProps): ReactElement {
  const query = { from: params.fromDate || undefined, to: params.toDate || undefined, businessId: params.businessId ?? undefined };
  const q = useQuery({
    queryKey: ["reports", "cash-flow", query],
    queryFn: () => apiGet<CashFlowResponse>("/reports/cash-flow", query),
  });
  const data = q.data;
  useRegisterSections(data === undefined ? [] : SECTIONS.map(({ key, title }) => ({ id: key, title })));

  if (q.isPending) return <ReportSkeleton />;
  if (q.isError || data === undefined) {
    const message = q.error instanceof ApiError ? q.error.message : "The report could not be loaded.";
    return <ReportError message={message} onRetry={() => void q.refetch()} />;
  }
  const lineCount = SECTIONS.reduce((n, s) => n + data.sections[s.key].length, 0);
  if (lineCount === 0 && data.openingCashPaise === 0 && data.closingCashPaise === 0) return <ReportEmpty />;

  return (
    <div className="flex flex-col gap-ds-4">
      <table className="w-full border-collapse text-body">
        <thead>
          <tr className="border-b border-border-strong">
            <th scope="col" className="py-ds-2 pr-ds-4 text-left text-body-strong">Activity</th>
            <th scope="col" className="py-ds-2 pl-ds-4 text-right text-body-strong">Money in</th>
            <th scope="col" className="py-ds-2 pl-ds-4 text-right text-body-strong">Money out</th>
            <th scope="col" className="py-ds-2 pl-ds-4 text-right text-body-strong">Net</th>
          </tr>
        </thead>
        <tbody>
          {SECTIONS.map(({ key, title }) => {
            const t = data.totals[key];
            return (
              <SectionBlock key={key} id={key} defaultTitle={title} lines={data.sections[key]} totals={t} />
            );
          })}
          <tr className="border-t-2 border-border-strong">
            <th scope="row" colSpan={3} className="py-ds-2 pr-ds-4 text-left text-body">Opening cash</th>
            <td className="py-ds-2 text-right"><ReportMoney paise={data.openingCashPaise} withSign /></td>
          </tr>
          <tr>
            <th scope="row" colSpan={3} className="py-ds-1 pr-ds-4 text-left text-body">Net change in cash</th>
            <td className="py-ds-1 text-right"><ReportMoney paise={data.netChangePaise} withSign /></td>
          </tr>
          <tr className="border-t border-border">
            <th scope="row" colSpan={3} className="py-ds-2 pr-ds-4 text-left text-body-strong">Closing cash</th>
            <td className="py-ds-2 text-right text-body-strong"><ReportMoney paise={data.closingCashPaise} withSign /></td>
          </tr>
        </tbody>
      </table>
      {data.tie.ok ? (
        <div role="status" data-testid="cash-tie" className="flex items-center gap-ds-2 text-body text-success">
          <Check size={16} aria-hidden="true" />
          <span className="text-body-strong">Ties to the cash accounts</span>
        </div>
      ) : (
        <div role="alert" data-testid="cash-tie" className="flex flex-wrap items-center gap-x-ds-2 text-body text-danger">
          <TriangleAlert size={16} aria-hidden="true" />
          <span className="text-body-strong">Does not tie to the cash accounts.</span>
          <span>The ledger shows <ReportMoney paise={data.tie.closingFromLedgerPaise} withSign />.</span>
        </div>
      )}
    </div>
  );
}

function SectionBlock({ id, defaultTitle, lines, totals }: { id: string; defaultTitle: string; lines: Line[]; totals: Totals }): ReactElement {
  const { sectionTitle, hideRow } = useReportFormat();
  const title = sectionTitle(id, defaultTitle);
  const shown = lines.filter((l) => !hideRow(undefined, l.inflowPaise === 0 && l.outflowPaise === 0 && l.netPaise === 0));
  return (
    <>
      <tr>
        <th scope="row" colSpan={4} className="pt-ds-4 pb-ds-1 text-left text-body-strong">{title}</th>
      </tr>
      {shown.map((l, i) => (
        <tr key={`${l.label}-${i}`}>
          <td className="py-ds-1 pr-ds-4 pl-ds-6">{l.label}</td>
          <td className={NUM}><ReportMoney paise={l.inflowPaise} /></td>
          <td className={NUM}><ReportMoney paise={l.outflowPaise} /></td>
          <td className={NUM}><ReportMoney paise={l.netPaise} /></td>
        </tr>
      ))}
      <tr className="border-t border-border">
        <th scope="row" className="py-ds-1 pr-ds-4 text-left text-body-strong">Total for {title}</th>
        <td className={`${NUM} text-body-strong`}><ReportMoney paise={totals.inflowPaise} withSign /></td>
        <td className={`${NUM} text-body-strong`}><ReportMoney paise={totals.outflowPaise} withSign /></td>
        <td className={`${NUM} text-body-strong`}><ReportMoney paise={totals.netPaise} withSign /></td>
      </tr>
    </>
  );
}
