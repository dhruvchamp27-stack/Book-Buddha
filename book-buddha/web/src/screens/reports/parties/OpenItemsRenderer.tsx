import { useState, type ReactElement } from "react";
import { ReportMoney } from "../viewer/customize/ReportMoney.js";
import { formatDate } from "../../../lib/format.js";
import type { ReportRendererProps } from "../viewer/types.js";
import { DocLink, PartyFilter, QueryGate, TD, TD_RIGHT, TH, TH_RIGHT, baseQuery, partyNameMap, typeWord, useParties, useReportData, type PartyKind } from "./shared.js";

/** GET /reports/receivables: a plain list (the server sends no total). */
export interface ReceivableItem {
  kind: string;
  invoiceId: string;
  invoiceNumber: string;
  customerId: string;
  invoiceDate: string;
  totalPaise: number;
  paidPaise: number;
  creditedPaise: number;
  outstandingPaise: number;
  ageDays: number;
}
/** GET /reports/payables: a plain list (the server sends no total). */
export interface PayableItem {
  documentType: string;
  documentId: string;
  documentNumber: string;
  supplierId: string;
  documentDate: string;
  totalPaise: number;
  paidPaise: number;
  outstandingPaise: number;
  ageDays: number;
}

interface Item {
  key: string;
  partyId: string;
  kind: string;
  id: string;
  number: string;
  date: string;
  totalPaise: number;
  paidPaise: number;
  creditedPaise: number | null;
  outstandingPaise: number;
  ageDays: number;
}

function toItems(kind: PartyKind, rows: Array<ReceivableItem | PayableItem>): Item[] {
  return rows.map((r) =>
    kind === "customer"
      ? (() => {
          const x = r as ReceivableItem;
          return { key: `${x.kind}-${x.invoiceId}`, partyId: x.customerId, kind: x.kind, id: x.invoiceId, number: x.invoiceNumber, date: x.invoiceDate, totalPaise: x.totalPaise, paidPaise: x.paidPaise, creditedPaise: x.creditedPaise, outstandingPaise: x.outstandingPaise, ageDays: x.ageDays };
        })()
      : (() => {
          const x = r as PayableItem;
          return { key: `${x.documentType}-${x.documentId}`, partyId: x.supplierId, kind: x.documentType, id: x.documentId, number: x.documentNumber, date: x.documentDate, totalPaise: x.totalPaise, paidPaise: x.paidPaise, creditedPaise: null, outstandingPaise: x.outstandingPaise, ageDays: x.ageDays };
        })(),
  );
}

const COPY: Record<PartyKind, { key: string; path: string; party: string; empty: string }> = {
  customer: { key: "receivables", path: "/reports/receivables", party: "Customer", empty: "No unpaid invoices." },
  supplier: { key: "payables", path: "/reports/payables", party: "Supplier", empty: "No unpaid bills." },
};

function OpenItems({ kind, params }: ReportRendererProps & { kind: PartyKind }): ReactElement {
  const [partyId, setPartyId] = useState("");
  const copy = COPY[kind];
  const names = partyNameMap(useParties(kind));
  const q = useReportData<Array<ReceivableItem | PayableItem>>(copy.key, copy.path, baseQuery(params, kind, partyId, kind === "customer"));
  return (
    <div>
      <PartyFilter kind={kind} value={partyId} onChange={setPartyId} />
      <QueryGate q={q} isEmpty={(d) => d.length === 0} emptyText={copy.empty}>
        {(data) => (
          <table className="w-full border-collapse text-body">
            <thead>
              <tr>
                <th scope="col" className={TH}>{copy.party}</th>
                <th scope="col" className={TH}>Date</th>
                <th scope="col" className={TH}>Type</th>
                <th scope="col" className={TH}>Number</th>
                <th scope="col" className={TH_RIGHT}>Amount</th>
                <th scope="col" className={TH_RIGHT}>Paid</th>
                {kind === "customer" && <th scope="col" className={TH_RIGHT}>Credited</th>}
                <th scope="col" className={TH_RIGHT}>Open balance</th>
                <th scope="col" className={TH_RIGHT}>Days old</th>
              </tr>
            </thead>
            <tbody>
              {toItems(kind, data).map((i) => (
                <tr key={i.key}>
                  <td className={TD}>{names.get(i.partyId) ?? "—"}</td>
                  <td className={TD}>{formatDate(i.date)}</td>
                  <td className={TD}>{typeWord(i.kind)}</td>
                  <td className={TD}><DocLink kind={i.kind} id={i.id} number={i.number} /></td>
                  <td className={TD_RIGHT}><ReportMoney paise={i.totalPaise} /></td>
                  <td className={TD_RIGHT}><ReportMoney paise={i.paidPaise} /></td>
                  {kind === "customer" && <td className={TD_RIGHT}><ReportMoney paise={i.creditedPaise} /></td>}
                  <td className={TD_RIGHT}><ReportMoney paise={i.outstandingPaise} /></td>
                  <td className={TD_RIGHT}>{i.ageDays}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </QueryGate>
    </div>
  );
}

export const OpenInvoicesRenderer = (props: ReportRendererProps): ReactElement => <OpenItems {...props} kind="customer" />;
export const OpenBillsRenderer = (props: ReportRendererProps): ReactElement => <OpenItems {...props} kind="supplier" />;
