import { ChevronDown, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState, type ReactElement } from "react";
import { ReportMoney } from "../viewer/customize/ReportMoney.js";
import { formatDate } from "../../../lib/format.js";
import type { ReportRendererProps } from "../viewer/types.js";
import { DocLink, FOCUS, PartyFilter, QueryGate, TD, TD_RIGHT, TH, TH_RIGHT, baseQuery, typeWord, useReportData, type PartyKind } from "./shared.js";

interface Line {
  documentId: string;
  kind: string;
  number: string;
  date: string;
  dueDate: string | null;
  totalPaise: number;
  settledPaise: number;
  /** Positive = still owed. Unused credits come as negative (minus) lines. */
  outstandingPaise: number;
}

/** GET /reports/customer-balance-detail. */
export interface CustomerBalanceResponse {
  groups: Array<{ customerId: string; customerName: string; items: Line[]; subtotalPaise: number }>;
  totalPaise: number;
}
/** GET /reports/supplier-balance-detail: the same shape with supplier naming. */
export interface SupplierBalanceResponse {
  groups: Array<{ supplierId: string; supplierName: string; items: Line[]; subtotalPaise: number }>;
  totalPaise: number;
}

interface Group {
  id: string;
  name: string;
  items: Line[];
  subtotalPaise: number;
}

export function toGroups(kind: PartyKind, data: CustomerBalanceResponse | SupplierBalanceResponse): Group[] {
  if (kind === "customer") {
    return (data as CustomerBalanceResponse).groups.map((g) => ({ id: g.customerId, name: g.customerName, items: g.items, subtotalPaise: g.subtotalPaise }));
  }
  return (data as SupplierBalanceResponse).groups.map((g) => ({ id: g.supplierId, name: g.supplierName, items: g.items, subtotalPaise: g.subtotalPaise }));
}

const COPY: Record<PartyKind, { key: string; path: string; empty: string }> = {
  customer: { key: "customer-balance-detail", path: "/reports/customer-balance-detail", empty: "No customer owes you anything." },
  supplier: { key: "supplier-balance-detail", path: "/reports/supplier-balance-detail", empty: "You do not owe any supplier anything." },
};

function BalanceDetail({ kind, params, expandSignal }: ReportRendererProps & { kind: PartyKind }): ReactElement {
  const [partyId, setPartyId] = useState("");
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const copy = COPY[kind];
  const query = baseQuery(params, kind, partyId, kind === "customer");
  const q = useReportData<CustomerBalanceResponse | SupplierBalanceResponse>(copy.key, copy.path, query);
  const groups = useMemo(() => (q.data === undefined ? [] : toGroups(kind, q.data)), [kind, q.data]);

  useEffect(() => {
    if (expandSignal.n === 0) return;
    setClosed(expandSignal.mode === "collapse" ? new Set(groups.map((g) => g.id)) : new Set());
    // Only a new click should re-apply; the groups change on every refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expandSignal.n]);

  const toggle = (id: string): void =>
    setClosed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const who = kind === "customer" ? "customer" : "supplier";

  return (
    <div>
      <PartyFilter kind={kind} value={partyId} onChange={setPartyId} />
      <QueryGate q={q} isEmpty={(d) => d.groups.length === 0} emptyText={copy.empty}>
        {(data) => (
          <table className="w-full border-collapse text-body">
            <thead>
              <tr>
                <th scope="col" className={TH}>Date</th>
                <th scope="col" className={TH}>Type</th>
                <th scope="col" className={TH}>Number</th>
                <th scope="col" className={TH}>Due date</th>
                <th scope="col" className={TH_RIGHT}>Amount</th>
                <th scope="col" className={TH_RIGHT}>Open balance</th>
              </tr>
            </thead>
            {groups.map((g) => {
              const isClosed = closed.has(g.id);
              return (
                <tbody key={g.id}>
                  <tr>
                    <th scope="row" colSpan={5} className="pt-ds-4 pb-ds-1 text-left text-body-strong">
                      <button
                        type="button"
                        aria-expanded={!isClosed}
                        onClick={() => toggle(g.id)}
                        className={`inline-flex items-center gap-ds-1 rounded-sm bg-transparent p-0 text-body-strong text-text ${FOCUS}`}
                      >
                        {isClosed ? <ChevronRight size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                        {g.name}
                      </button>
                    </th>
                    <td className="pt-ds-4 pb-ds-1 text-right text-body-strong">{isClosed ? <ReportMoney paise={g.subtotalPaise} withSign /> : null}</td>
                  </tr>
                  {!isClosed &&
                    g.items.map((l) => (
                      <tr key={`${l.kind}-${l.documentId}`}>
                        <td className={`${TD} pl-ds-6`}>{formatDate(l.date)}</td>
                        <td className={TD}>{typeWord(l.kind)}</td>
                        <td className={TD}><DocLink kind={l.kind} id={l.documentId} number={l.number} /></td>
                        <td className={TD}>{formatDate(l.dueDate)}</td>
                        <td className={TD_RIGHT}><ReportMoney paise={l.totalPaise} /></td>
                        <td className={TD_RIGHT}><ReportMoney paise={l.outstandingPaise} /></td>
                      </tr>
                    ))}
                  {!isClosed && (
                    <tr className="border-t border-border">
                      <th scope="row" colSpan={5} className="py-ds-1 pr-ds-4 text-left text-body-strong">Total for {g.name}</th>
                      <td className="py-ds-1 text-right text-body-strong"><ReportMoney paise={g.subtotalPaise} withSign /></td>
                    </tr>
                  )}
                </tbody>
              );
            })}
            <tfoot>
              <tr className="border-t-2 border-border-strong">
                <th scope="row" colSpan={5} className="py-ds-2 pr-ds-4 text-left text-body-strong">
                  {kind === "customer" ? "Total owed by customers" : "Total owed to suppliers"}
                </th>
                <td className="py-ds-2 text-right text-body-strong" aria-label={`Total for all ${who}s`}><ReportMoney paise={data.totalPaise} withSign /></td>
              </tr>
            </tfoot>
          </table>
        )}
      </QueryGate>
    </div>
  );
}

export function CustomerBalanceDetailRenderer(props: ReportRendererProps): ReactElement {
  return <BalanceDetail {...props} kind="customer" />;
}
export function SupplierBalanceDetailRenderer(props: ReportRendererProps): ReactElement {
  return <BalanceDetail {...props} kind="supplier" />;
}
