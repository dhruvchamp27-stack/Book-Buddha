import { useState, type ReactElement } from "react";
import { ReportMoney } from "../viewer/customize/ReportMoney.js";
import { formatDate } from "../../../lib/format.js";
import type { ReportRendererProps } from "../viewer/types.js";
import { DocLink, PartyFilter, QueryGate, TD, TD_RIGHT, TH, TH_RIGHT, baseQuery, typeWord, useReportData } from "./shared.js";

/** GET /reports/collections: overdue documents, oldest first. */
export interface CollectionsResponse {
  rows: Array<{
    documentId: string;
    kind: string;
    number: string;
    customerId: string;
    customerName: string;
    email: string | null;
    phone: string | null;
    date: string;
    dueOn: string;
    daysOverdue: number;
    outstandingPaise: number;
  }>;
  totalOverduePaise: number;
}

export function CollectionsRenderer({ params }: ReportRendererProps): ReactElement {
  const [partyId, setPartyId] = useState("");
  const q = useReportData<CollectionsResponse>("collections", "/reports/collections", baseQuery(params, "customer", partyId, true));
  return (
    <div>
      <PartyFilter kind="customer" value={partyId} onChange={setPartyId} />
      <QueryGate q={q} isEmpty={(d) => d.rows.length === 0} emptyText="Nothing is overdue.">
        {(data) => (
          <table className="w-full border-collapse text-body">
            <thead>
              <tr>
                <th scope="col" className={TH}>Customer</th>
                <th scope="col" className={TH}>Contact</th>
                <th scope="col" className={TH}>Type</th>
                <th scope="col" className={TH}>Number</th>
                <th scope="col" className={TH}>Date</th>
                <th scope="col" className={TH}>Due date</th>
                <th scope="col" className={TH_RIGHT}>Days overdue</th>
                <th scope="col" className={TH_RIGHT}>Overdue balance</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={`${r.kind}-${r.documentId}`}>
                  <td className={TD}>{r.customerName}</td>
                  <td className={TD}>{[r.phone, r.email].filter((x): x is string => x !== null && x !== "").join(" · ") || "—"}</td>
                  <td className={TD}>{typeWord(r.kind)}</td>
                  <td className={TD}><DocLink kind={r.kind} id={r.documentId} number={r.number} /></td>
                  <td className={TD}>{formatDate(r.date)}</td>
                  <td className={TD}>{formatDate(r.dueOn)}</td>
                  <td className={TD_RIGHT}>{r.daysOverdue}</td>
                  <td className={TD_RIGHT}><ReportMoney paise={r.outstandingPaise} /></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-border-strong">
                <th scope="row" colSpan={7} className="py-ds-2 pr-ds-4 text-left text-body-strong">Total overdue</th>
                <td className="py-ds-2 pl-ds-4 text-right text-body-strong"><ReportMoney paise={data.totalOverduePaise} withSign /></td>
              </tr>
            </tfoot>
          </table>
        )}
      </QueryGate>
    </div>
  );
}
