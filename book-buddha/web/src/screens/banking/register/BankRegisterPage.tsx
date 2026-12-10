import { useState, type ReactElement } from "react";
import { Link, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { MoneyText } from "@/components/ui/money-text";
import { FOCUS_RING, useBusinesses, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { ChevronLeftIcon, RetryIcon, WarningIcon } from "../../../ui/icons.js";
import { useAppToday } from "../../invoices/api.js";
import { rangeIsBackwards, useAccountRegister, type RegisterFilter } from "./api.js";
import { RegisterTable } from "./RegisterTable.js";

const bar = "rounded-sm bg-surface-sunken motion-safe:animate-pulse";

/** /banking/:code/register: the entries of one bank account, read-only, with the server's running and ending balance. */
export function BankRegisterPage(): ReactElement {
  const { code = "" } = useParams();
  const { businessId } = useCurrentBusiness();
  // Keyed so another account or business starts with clean filters.
  return <Register key={`${code}|${businessId ?? "all"}`} code={code} />;
}

function Register({ code }: { code: string }): ReactElement {
  const { companyId, businessId: current } = useCurrentBusiness();
  const businesses = useBusinesses(companyId);
  const today = useAppToday();
  const [filter, setFilter] = useState<RegisterFilter>({ fromDate: "", toDate: "", businessId: current ?? "" });
  const [retried, setRetried] = useState(false);
  const query = useAccountRegister(companyId, code, filter);
  const data = query.data;
  const backwards = rangeIsBackwards(filter);
  const filtered = filter.fromDate !== "" || filter.toDate !== "" || filter.businessId !== "";
  const name = data?.account.name ?? code;
  const base = `/banking/${encodeURIComponent(code)}`;

  let body: ReactElement;
  if (backwards) {
    body = (
      <p role="alert" className="p-ds-4 text-body text-danger">
        The from date is after the to date. Change one of them to see the entries.
      </p>
    );
  } else if (query.isPending) {
    body = <RegisterSkeleton />;
  } else if (query.isError && data === undefined) {
    body = (
      <div role="alert" className="mx-auto flex max-w-[520px] flex-col items-center gap-ds-4 px-ds-4 py-ds-8 text-center">
        <div className="flex size-14 items-center justify-center rounded-full bg-danger-tint text-danger">
          <WarningIcon size={20} className="size-7" />
        </div>
        <h2 className="text-h2">Couldn't load this register</h2>
        <p className="text-body text-text-muted">
          Your entries are safe. Book Buddha couldn't read them just now. Check that the app is still running on this computer, then try again.
        </p>
        {retried && <p className="text-small text-danger">Still not working. If this keeps happening, restart Book Buddha. Nothing you saved will be lost.</p>}
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setRetried(true);
            void query.refetch();
          }}
        >
          <RetryIcon size={16} />
          Try again
        </Button>
      </div>
    );
  } else if (data !== undefined && data.rows.length === 0) {
    body = (
      <div className="flex min-h-[160px] flex-col items-center justify-center gap-ds-2 px-ds-4 text-center text-body text-text-muted">
        {filtered ? (
          <>
            <p>No entries match these filters.</p>
            <Button type="button" variant="ghost" size="sm" onClick={() => setFilter({ fromDate: "", toDate: "", businessId: "" })}>
              Clear filters
            </Button>
          </>
        ) : (
          <p>No entries yet. Money paid into or out of this account will appear here, with the balance after each one.</p>
        )}
      </div>
    );
  } else if (data !== undefined) {
    body = <RegisterTable rows={data.rows} opening={data.openingBalancePaise} showOpening={filter.fromDate !== "" || data.openingBalancePaise !== 0} accountName={name} />;
  } else {
    body = <RegisterSkeleton />;
  }

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <div className="flex flex-wrap items-end gap-ds-4">
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-1">
          <Link to="/banking" className={`inline-flex w-max items-center gap-1 rounded-sm text-small text-primary hover:underline ${FOCUS_RING}`}>
            <ChevronLeftIcon size={16} />
            Bank accounts
          </Link>
          <h1 className="truncate text-h1">{name}</h1>
          <p className="text-body text-text-muted">Register: every entry in this account, oldest first.</p>
        </div>
        <div className="flex items-center gap-ds-2">
          <Button asChild variant="outline">
            <Link to={`${base}/review`}>Review</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to={`${base}/reconcile`}>Reconcile</Link>
          </Button>
        </div>
        <div className="flex min-w-[180px] flex-col items-end gap-1 text-right" aria-live="polite">
          <span className="text-small text-text-muted">Ending balance</span>
          <span className="text-h1" data-testid="ending-balance">
            {data === undefined ? <span className="text-text-muted">—</span> : <MoneyText paise={data.closingBalancePaise} withSign />}
          </span>
        </div>
      </div>

      <section aria-label="Register" aria-busy={query.isPending} className="overflow-hidden rounded-md border border-border bg-surface shadow-md">
        <div className="flex flex-wrap items-start gap-ds-4 border-b border-border p-ds-4">
          <DateInput id="register-from" label="From" value={filter.fromDate} today={today ?? ""} onChange={(fromDate) => setFilter((f) => ({ ...f, fromDate }))} />
          <DateInput id="register-to" label="To" value={filter.toDate} today={today ?? ""} onChange={(toDate) => setFilter((f) => ({ ...f, toDate }))} />
          <div className="flex flex-col gap-1">
            <label htmlFor="register-business" className="text-small text-text-muted">
              Business
            </label>
            <select
              id="register-business"
              value={filter.businessId}
              onChange={(e) => setFilter((f) => ({ ...f, businessId: e.target.value }))}
              className={`h-9 max-w-[260px] rounded-md border border-border-strong bg-surface px-3 text-body shadow-sm ${FOCUS_RING}`}
            >
              <option value="">All businesses</option>
              {(businesses ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        {body}
      </section>
    </div>
  );
}

function RegisterSkeleton(): ReactElement {
  return (
    <div>
      <span role="status" className="sr-only">
        Loading the register
      </span>
      <div aria-hidden="true">
        <div className="h-9 border-b border-border bg-surface-sunken" />
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex h-9 items-center gap-ds-4 border-b border-border px-ds-3">
            <div className={`h-3 w-16 ${bar}`} />
            <div className={`h-5 w-24 rounded-pill ${bar}`} />
            <div className={`h-3 w-16 ${bar}`} />
            <div className={`h-3 flex-1 ${bar}`} />
            <div className={`h-3 w-20 ${bar}`} />
            <div className={`h-3 w-20 ${bar}`} />
          </div>
        ))}
      </div>
    </div>
  );
}
