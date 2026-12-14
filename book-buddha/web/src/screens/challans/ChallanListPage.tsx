import { useRef, type KeyboardEvent, type ReactElement } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { FOCUS_RING, useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../lib/date-entry.js";
import { useChallans, type Challan, type ChallanStatus } from "./api.js";
import { ChallanStatusChip } from "./ChallanStatusChip.js";

const TH = "h-9 border-b border-border bg-surface-sunken px-ds-3 text-left text-caption font-semibold text-text-muted";
const TD = "h-9 border-b border-border px-ds-3 text-body";
const LINK = `rounded-sm text-primary underline ${FOCUS_RING}`;

const TABS: ReadonlyArray<readonly [ChallanStatus | "ALL", string]> = [
  ["ALL", "All"],
  ["DRAFT", "Drafts"],
  ["FINALIZED", "Finalised"],
  ["CANCELLED", "Cancelled"],
];

const magazines = (c: Challan): string => [...new Set(c.lines.map((l) => l.itemName))].join(", ");
const copies = (c: Challan): number => c.lines.reduce((sum, l) => sum + l.copies, 0);

/**
 * /challans. The status tabs ask the server; `?invoiceLineId=`, `?invoiceId=` and `?customerId=` are passed straight through
 * (the reconciliation report and the invoice page link here that way).
 */
export function ChallanListPage(): ReactElement {
  const { businessId } = useCurrentBusiness();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find(([key]) => key === params.get("status"))?.[0] ?? "ALL") as ChallanStatus | "ALL";
  const invoiceLineId = params.get("invoiceLineId") ?? undefined;
  const invoiceId = params.get("invoiceId") ?? undefined;
  const customerId = params.get("customerId") ?? undefined;
  const filtered = invoiceLineId !== undefined || invoiceId !== undefined || customerId !== undefined;
  const challans = useChallans({ businessId: businessId ?? undefined, customerId, invoiceId, invoiceLineId, status: tab === "ALL" ? undefined : tab });
  const refs = useRef(new Map<string, HTMLButtonElement>());

  const pick = (key: ChallanStatus | "ALL"): void => {
    const next = new URLSearchParams(params);
    if (key === "ALL") next.delete("status");
    else next.set("status", key);
    setParams(next, { replace: true });
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    const i = TABS.findIndex(([key]) => key === tab);
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    e.preventDefault();
    const key = (TABS[(i + step + TABS.length) % TABS.length] as (typeof TABS)[number])[0];
    pick(key);
    refs.current.get(key)?.focus();
  };
  const clearFilter = (): void => {
    const next = new URLSearchParams(params);
    for (const k of ["invoiceLineId", "invoiceId", "customerId"]) next.delete(k);
    setParams(next, { replace: true });
  };

  const rows = challans.data ?? [];
  return (
    <div className="flex min-w-0 flex-col gap-ds-4">
      <div className="flex flex-wrap items-center gap-ds-3">
        <h1 className="m-0 text-h1">Challans</h1>
        <div className="ml-auto">
          <Button type="button" onClick={() => void navigate(invoiceId !== undefined ? `/challans/new?invoiceId=${encodeURIComponent(invoiceId)}` : "/challans/new")}>
            New challan
          </Button>
        </div>
      </div>

      <div role="tablist" aria-label="Filter by status" onKeyDown={onKeyDown} className="flex flex-wrap gap-ds-1">
        {TABS.map(([key, label]) => {
          const on = key === tab;
          return (
            <button
              key={key}
              ref={(el) => {
                if (el) refs.current.set(key, el);
                else refs.current.delete(key);
              }}
              type="button"
              role="tab"
              aria-selected={on}
              tabIndex={on ? 0 : -1}
              onClick={() => pick(key)}
              className={`inline-flex h-8 items-center rounded-pill px-ds-3 ${FOCUS_RING} ${
                on ? "bg-text text-body-medium text-primary-contrast" : "text-body text-text-muted hover:bg-surface-sunken hover:text-text"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {filtered && (
        <p className="m-0 flex items-center gap-ds-3 text-small text-text-muted">
          Showing the challans for one {invoiceLineId !== undefined ? "magazine line" : invoiceId !== undefined ? "invoice" : "customer"}.
          <button type="button" onClick={clearFilter} className={`rounded-sm text-primary underline ${FOCUS_RING}`}>Show all</button>
        </p>
      )}

      {challans.isPending ? (
        <p role="status" className="m-0 text-body text-text-muted">Loading challans…</p>
      ) : challans.isError ? (
        <div className="flex flex-col items-start gap-ds-3">
          <p role="alert" className="m-0 text-body text-danger">Could not load challans. Try again.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void challans.refetch()}>Try again</Button>
        </div>
      ) : rows.length === 0 ? (
        <div className="mx-auto flex max-w-[520px] flex-col items-center gap-ds-3 px-ds-4 py-ds-8 text-center">
          <h2 className="m-0 text-h2">No challans yet</h2>
        </div>
      ) : (
        <table className="w-full border-collapse">
          <caption className="sr-only">Challans</caption>
          <thead>
            <tr>
              <th scope="col" className={TH}>No.</th>
              <th scope="col" className={TH}>Date</th>
              <th scope="col" className={TH}>Customer</th>
              <th scope="col" className={TH}>Invoice</th>
              <th scope="col" className={TH}>Magazine</th>
              <th scope="col" className={`${TH} text-right`}>Copies</th>
              <th scope="col" className={TH}>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id}>
                <td className={TD}><Link to={`/challans/${c.id}`} className={LINK}>{c.number}</Link></td>
                <td className={TD}>{formatDateShort(c.challanDate)}</td>
                <td className={TD}>{c.customerName ?? "—"}</td>
                <td className={TD}>
                  <Link to={`/invoices/${c.invoiceId}`} className={LINK}>{c.invoiceNumber ?? "Invoice"}</Link>
                </td>
                <td className={TD}>{magazines(c)}</td>
                <td className={`${TD} text-right`}>{copies(c)}</td>
                <td className={TD}><ChallanStatusChip status={c.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
