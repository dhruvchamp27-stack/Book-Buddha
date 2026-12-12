import { useQuery } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { apiGet } from "../../../lib/api.js";
import { ReportMoney } from "../viewer/customize/ReportMoney.js";
import { formatDate } from "../../../lib/format.js";
import type { ReportRendererProps } from "../viewer/types.js";
import { DocLink, QueryGate, TD, TD_RIGHT, TH, TH_RIGHT, baseQuery, partyNameMap, typeWord, useParties, useReportData, type PartyKind } from "./shared.js";

/** GET /reports/receivables: a plain list; its total is /reports/receivables/totals. */
export interface ReceivableItem {
  kind: string;
  invoiceId: string;
  invoiceNumber: string;
  customerId: string;
  /** Sent by the server; older answers may lack it, so a party-list lookup is the fallback. */
  customerName?: string;
  invoiceDate: string;
  totalPaise: number;
  paidPaise: number;
  creditedPaise: number;
  outstandingPaise: number;
  ageDays: number;
}
/** GET /reports/payables: a plain list; its total is /reports/payables/totals. */
export interface PayableItem {
  documentType: string;
  documentId: string;
  documentNumber: string;
  supplierId: string;
  supplierName?: string;
  documentDate: string;
  totalPaise: number;
  paidPaise: number;
  outstandingPaise: number;
  ageDays: number;
}

/** GET /reports/receivables/totals and /reports/payables/totals. */
export interface OpenItemTotals {
  totalPaise: number;
  count: number;
}

interface Item {
  key: string;
  partyId: string;
  partyName: string | undefined;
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
          return { key: `${x.kind}-${x.invoiceId}`, partyId: x.customerId, partyName: x.customerName, kind: x.kind, id: x.invoiceId, number: x.invoiceNumber, date: x.invoiceDate, totalPaise: x.totalPaise, paidPaise: x.paidPaise, creditedPaise: x.creditedPaise, outstandingPaise: x.outstandingPaise, ageDays: x.ageDays };
        })()
      : (() => {
          const x = r as PayableItem;
          return { key: `${x.documentType}-${x.documentId}`, partyId: x.supplierId, partyName: x.supplierName, kind: x.documentType, id: x.documentId, number: x.documentNumber, date: x.documentDate, totalPaise: x.totalPaise, paidPaise: x.paidPaise, creditedPaise: null, outstandingPaise: x.outstandingPaise, ageDays: x.ageDays };
        })(),
  );
}

const COPY: Record<PartyKind, { key: string; path: string; party: string; empty: string }> = {
  customer: { key: "receivables", path: "/reports/receivables", party: "Customer", empty: "No unpaid invoices." },
  supplier: { key: "payables", path: "/reports/payables", party: "Supplier", empty: "No unpaid bills." },
};

function OpenItems({ kind, params }: ReportRendererProps & { kind: PartyKind }): ReactElement {
  const copy = COPY[kind];
  // Names come with the rows; the party list is only a fallback for an answer that lacks them.
  const names = partyNameMap(useParties(kind));
  const query = baseQuery(params, kind, kind === "customer");
  const q = useReportData<Array<ReceivableItem | PayableItem>>(copy.key, copy.path, query);
  // The server's own sum of these same rows. Under "reports", so the toolbar Refresh refetches it.
  const totals = useQuery({ queryKey: ["reports", copy.key, "totals", query], queryFn: () => apiGet<OpenItemTotals>(`${copy.path}/totals`, query) });
  return (
    <div>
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
                  <td className={TD}>{i.partyName !== undefined && i.partyName !== "" ? i.partyName : (names.get(i.partyId) ?? "—")}</td>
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
            {totals.data !== undefined && (
              <tfoot>
                <tr className="border-t-2 border-border-strong">
                  <th scope="row" colSpan={kind === "customer" ? 7 : 6} className="py-ds-2 pr-ds-4 text-left text-body-strong">Total open</th>
                  <td className="py-ds-2 pl-ds-4 text-right text-body-strong"><ReportMoney paise={totals.data.totalPaise} withSign /></td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        )}
      </QueryGate>
    </div>
  );
}

export const OpenInvoicesRenderer = (props: ReportRendererProps): ReactElement => <OpenItems {...props} kind="customer" />;
export const OpenBillsRenderer = (props: ReportRendererProps): ReactElement => <OpenItems {...props} kind="supplier" />;
