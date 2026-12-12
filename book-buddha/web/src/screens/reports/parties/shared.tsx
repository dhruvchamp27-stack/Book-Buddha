import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import type { ReactElement, ReactNode } from "react";
import { Link } from "react-router";
import { useCompany } from "../../../app/BusinessSwitcher.js";
import { Select } from "../../../components/ui/select.js";
import { ApiError, apiGet } from "../../../lib/api.js";
import { useCustomers } from "../../customers/api.js";
import { useSuppliers } from "../../suppliers/api.js";
import { ReportEmpty, ReportError, ReportSkeleton } from "../viewer/ReportTable.js";
import type { ReportParams } from "../viewer/types.js";

export const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
export const TH = "py-ds-2 pr-ds-4 text-left text-body-strong text-text-muted";
export const TH_RIGHT = "py-ds-2 pl-ds-4 text-right text-body-strong text-text-muted";
export const TD = "py-ds-1 pr-ds-4";
export const TD_RIGHT = "py-ds-1 pl-ds-4 text-right";

export type PartyKind = "customer" | "supplier";

/** The query every party report shares. Empty strings and nulls are left out. */
export function baseQuery(params: ReportParams, partyKind: PartyKind, partyId: string, withProject: boolean): Record<string, string | undefined> {
  return {
    asAtDate: params.asAtDate !== "" ? params.asAtDate : undefined,
    businessId: params.businessId ?? undefined,
    ...(withProject ? { projectId: params.projectId ?? undefined } : {}),
    ...(partyKind === "customer" ? { customerId: partyId !== "" ? partyId : undefined } : { supplierId: partyId !== "" ? partyId : undefined }),
  };
}

export function useReportData<T>(key: string, path: string, query: Record<string, string | undefined>): UseQueryResult<T> {
  return useQuery({ queryKey: ["reports", key, query], queryFn: () => apiGet<T>(path, query) });
}

/** Loading, error and empty states in one place; `children` draws the body once data is there. */
export function QueryGate<T>({ q, isEmpty, emptyText, children }: { q: UseQueryResult<T>; isEmpty: (data: T) => boolean; emptyText: string; children: (data: T) => ReactNode }): ReactElement {
  if (q.isPending) return <ReportSkeleton />;
  if (q.isError || q.data === undefined) {
    const message = q.error instanceof ApiError ? q.error.message : "The report could not be loaded.";
    return <ReportError message={message} onRetry={() => void q.refetch()} />;
  }
  if (isEmpty(q.data)) return <ReportEmpty text={emptyText} />;
  return <>{children(q.data)}</>;
}

interface Party {
  id: string;
  name: string;
}

/** Customers or suppliers by name, from the existing lists (display only). */
export function useParties(kind: PartyKind): Party[] | undefined {
  const company = useCompany();
  const companyId = company?.id ?? null;
  const customers = useCustomers(kind === "customer" ? companyId : null);
  const suppliers = useSuppliers(kind === "supplier" ? companyId : null);
  const rows = kind === "customer" ? customers.data : suppliers.data;
  if (rows === undefined) return undefined;
  return [...rows].sort((a, b) => a.name.localeCompare(b.name)).map((r) => ({ id: r.id, name: r.name }));
}

export function partyNameMap(parties: Party[] | undefined): ReadonlyMap<string, string> {
  return new Map((parties ?? []).map((p) => [p.id, p.name]));
}

const WORDS: Record<PartyKind, { all: string; label: string }> = {
  customer: { all: "All customers", label: "Customer" },
  supplier: { all: "All suppliers", label: "Supplier" },
};

/** "All customers" / one customer. */
export function PartyFilter({ kind, value, onChange }: { kind: PartyKind; value: string; onChange: (id: string) => void }): ReactElement {
  const parties = useParties(kind);
  return (
    <div className="report-no-print mb-ds-4 max-w-xs">
      <Select aria-label={WORDS[kind].label} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{WORDS[kind].all}</option>
        {(parties ?? []).map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </Select>
    </div>
  );
}

const TYPE_WORDS: Record<string, string> = {
  INVOICE: "Invoice",
  OPENING: "Opening balance",
  OPENING_CREDIT: "Opening credit",
  CREDIT_NOTE: "Credit note",
  BILL: "Bill",
  EXPENSE: "Expense",
  DEBIT_NOTE: "Debit note",
};
export const typeWord = (kind: string): string => TYPE_WORDS[kind] ?? kind;

function documentPath(kind: string, id: string): string | null {
  const e = encodeURIComponent(id);
  switch (kind) {
    case "INVOICE": return `/invoices/${e}`;
    case "CREDIT_NOTE": return `/credit-notes/${e}`;
    case "BILL": return `/bills/${e}`;
    case "EXPENSE": return `/expenses/${e}`;
    case "DEBIT_NOTE": return `/supplier-returns/${e}`;
    default: return null; // opening balances and opening credits have no document screen
  }
}

/** A document number that opens the document; plain text where there is no screen for it. */
export function DocLink({ kind, id, number }: { kind: string; id: string; number: string }): ReactElement {
  const path = documentPath(kind, id);
  const text = number !== "" ? number : "—";
  if (path === null) return <span>{text}</span>;
  return (
    <Link to={path} className={`rounded-sm text-primary hover:underline ${FOCUS}`}>
      {text}
    </Link>
  );
}
