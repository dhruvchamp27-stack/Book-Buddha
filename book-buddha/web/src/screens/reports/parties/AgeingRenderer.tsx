import type { ReactElement } from "react";
import { useState } from "react";
import { ReportMoney } from "../viewer/customize/ReportMoney.js";
import type { ReportRendererProps } from "../viewer/types.js";
import { PartyFilter, QueryGate, TD, TD_RIGHT, TH, TH_RIGHT, baseQuery, useReportData, type PartyKind } from "./shared.js";

interface Bucket {
  label: string;
  outstandingPaise: number;
}
/** GET /reports/receivables-ageing and /reports/payables-ageing. Bands arrive in age order. */
export interface AgeingResponse {
  rows: Array<{ partyId: string; partyName: string; outstandingPaise: number; buckets: Bucket[] }>;
  buckets: Bucket[];
  totalOutstandingPaise: number;
}

const COPY: Record<PartyKind, { key: string; path: string; party: string; empty: string }> = {
  customer: { key: "receivables-ageing", path: "/reports/receivables-ageing", party: "Customer", empty: "No customer owes you anything." },
  supplier: { key: "payables-ageing", path: "/reports/payables-ageing", party: "Supplier", empty: "You do not owe any supplier anything." },
};

function Ageing({ kind, params }: ReportRendererProps & { kind: PartyKind }): ReactElement {
  const [partyId, setPartyId] = useState("");
  const copy = COPY[kind];
  // The ageing routes take no project (their query is strict), so none is sent.
  const q = useReportData<AgeingResponse>(copy.key, copy.path, baseQuery(params, kind, partyId, false));
  return (
    <div>
      <PartyFilter kind={kind} value={partyId} onChange={setPartyId} />
      <QueryGate q={q} isEmpty={(d) => d.rows.length === 0} emptyText={copy.empty}>
        {(data) => {
          const labels = data.buckets.map((b) => b.label);
          return (
            <table className="w-full border-collapse text-body">
              <thead>
                <tr>
                  <th scope="col" className={TH}>{copy.party}</th>
                  {labels.map((l) => (
                    <th key={l} scope="col" className={TH_RIGHT}>{l}</th>
                  ))}
                  <th scope="col" className={TH_RIGHT}>Total</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.partyId}>
                    <th scope="row" className={`${TD} text-left font-normal`}>{r.partyName}</th>
                    {labels.map((l) => (
                      <td key={l} className={TD_RIGHT}><ReportMoney paise={r.buckets.find((b) => b.label === l)?.outstandingPaise} /></td>
                    ))}
                    <td className={TD_RIGHT}><ReportMoney paise={r.outstandingPaise} /></td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border-strong">
                  <th scope="row" className="py-ds-2 pr-ds-4 text-left text-body-strong">Total</th>
                  {data.buckets.map((b) => (
                    <td key={b.label} className="py-ds-2 pl-ds-4 text-right text-body-strong"><ReportMoney paise={b.outstandingPaise} withSign /></td>
                  ))}
                  <td className="py-ds-2 pl-ds-4 text-right text-body-strong"><ReportMoney paise={data.totalOutstandingPaise} withSign /></td>
                </tr>
              </tfoot>
            </table>
          );
        }}
      </QueryGate>
    </div>
  );
}

export const ReceivablesAgeingRenderer = (props: ReportRendererProps): ReactElement => <Ageing {...props} kind="customer" />;
export const PayablesAgeingRenderer = (props: ReportRendererProps): ReactElement => <Ageing {...props} kind="supplier" />;
