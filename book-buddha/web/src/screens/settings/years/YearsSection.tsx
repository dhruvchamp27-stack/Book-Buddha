import { useState, type ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { StatusDot } from "@/components/ui/status-dot";
import { useBusinesses, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { formatDate } from "../../../lib/format.js";
import { LockIcon, PlusIcon, RetryIcon } from "../../../ui/icons.js";
import { useFinancialYears, useTodaySetting, type FinancialYearRow } from "../api.js";
import { AddYearDialog, LockDialog } from "./YearDialogs.js";

const TH = "h-9 border-b border-border bg-surface-sunken px-ds-2 text-left text-caption font-semibold text-text-muted";
const TD = "h-9 border-b border-border px-ds-2 text-body";

/** Settings: the financial years of the current business, and locking them. */
export function YearsSection(): ReactElement {
  const { companyId, businessId, setBusinessId } = useCurrentBusiness();
  const businesses = useBusinesses(companyId);
  const query = useFinancialYears(businessId);
  const today = useTodaySetting().data?.today ?? "";
  const [adding, setAdding] = useState(false);
  const [locking, setLocking] = useState<{ year: FinancialYearRow; reopen: boolean } | undefined>(undefined);

  if (businessId === null) {
    return (
      <div className="flex min-w-0 flex-col gap-ds-4">
        <h1 className="text-h1">Financial years</h1>
        <p className="max-w-[520px] text-body text-text-muted">Financial years belong to one business. Pick the business you want to look at.</p>
        <div className="flex max-w-[320px] flex-col gap-1">
          <label htmlFor="years-pick-business" className="text-small text-text-muted">Business</label>
          <select
            id="years-pick-business"
            value=""
            onChange={(e) => { if (e.target.value !== "") setBusinessId(e.target.value); }}
            className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
          >
            <option value="">Select a business…</option>
            {(businesses ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
      </div>
    );
  }

  const years = Array.isArray(query.data) ? query.data : [];
  let body: ReactElement;
  if (query.isPending) {
    body = <p className="p-ds-4 text-body text-text-muted" aria-busy="true">Loading…</p>;
  } else if (query.isError) {
    body = (
      <div role="alert" className="flex flex-col items-start gap-ds-3 p-ds-4">
        <p className="text-body text-danger">Couldn't load the financial years.</p>
        <Button type="button" variant="outline" onClick={() => void query.refetch()}>
          <RetryIcon size={16} />
          Try again
        </Button>
      </div>
    );
  } else if (years.length === 0) {
    body = <p className="p-ds-4 text-body text-text-muted">No financial years yet. Add one to be able to lock it later.</p>;
  } else {
    body = (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse">
          <caption className="sr-only">Financial years</caption>
          <thead>
            <tr>
              <th scope="col" className={TH}>Period</th>
              <th scope="col" className={`${TH} w-[120px]`}>Status</th>
              <th scope="col" className={`${TH} w-[140px]`}>Locked on</th>
              <th scope="col" className={`${TH} w-[140px]`}><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {years.map((y) => {
              const locked = y.status === "LOCKED";
              const label = `${formatDate(y.startsOn)} to ${formatDate(y.endsOn)}`;
              return (
                <tr key={y.id}>
                  <td className={`${TD} tabular-nums`}>{label}</td>
                  <td className={TD}><StatusDot tone={locked ? "neutral" : "success"}>{locked ? "Locked" : "Open"}</StatusDot></td>
                  <td className={`${TD} tabular-nums`}>{locked && y.lockedAt !== null ? formatDate(y.lockedAt) : "—"}</td>
                  <td className={`${TD} text-right`}>
                    <Button type="button" variant="outline" size="sm" aria-label={`${locked ? "Reopen" : "Lock"} ${label}`} onClick={() => setLocking({ year: y, reopen: locked })}>
                      {!locked && <LockIcon size={16} />}
                      {locked ? "Reopen" : "Lock"}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <div className="flex flex-wrap items-end gap-ds-4">
        <h1 className="min-w-0 flex-[1_1_240px] text-h1">Financial years</h1>
        <Button type="button" disabled={query.isPending || query.isError || today === ""} onClick={() => setAdding(true)}>
          <PlusIcon size={16} />
          Add next financial year
        </Button>
      </div>
      <p className="max-w-[640px] text-body text-text-muted">Lock a year once it is finished and checked, so nothing can be posted into it by mistake.</p>
      <section aria-label="Financial years" aria-busy={query.isPending} className="overflow-hidden rounded-md border border-border bg-surface shadow-md">
        {body}
      </section>
      {adding && <AddYearDialog businessId={businessId} years={years} today={today} onClose={() => setAdding(false)} />}
      {locking !== undefined && <LockDialog year={locking.year} reopen={locking.reopen} onClose={() => setLocking(undefined)} />}
    </div>
  );
}
