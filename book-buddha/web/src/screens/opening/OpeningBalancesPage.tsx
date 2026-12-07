import { useState, type KeyboardEvent, type ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { FOCUS_RING, useBusinesses, useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { formatDate } from "../../lib/format.js";
import { RetryIcon, WarningIcon } from "../../ui/icons.js";
import { AccountsTab } from "./AccountsTab.js";
import {
  useChart,
  useOpeningList,
  useToday,
  type OpeningCustomerBalance,
  type OpeningCustomerCredit,
  type OpeningSet,
  type OpeningSupplierBalance,
  type OpeningSupplierCredit,
} from "./api.js";
import { financialYearStartDmy, parseDmy } from "./dates.js";
import { CustomersTab, SuppliersTab } from "./PartyTab.js";
import { StockTab } from "./StockTab.js";
import { WriterProvider, useWriter } from "./writer.js";

/** The tab list. */
const TABS = [
  { id: "accounts", label: "Accounts" },
  { id: "customers", label: "Customers" },
  { id: "suppliers", label: "Suppliers" },
  { id: "stock", label: "Opening stock" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const bar = "rounded-sm bg-surface-sunken motion-safe:animate-pulse";

function Skeleton(): ReactElement {
  return (
    <div>
      <span role="status" className="sr-only">
        Loading opening balances
      </span>
      <div aria-hidden="true" className="flex flex-col gap-ds-4 rounded-md border border-border bg-surface p-ds-6">
        <div className={`h-6 w-64 ${bar}`} />
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className={`h-9 w-full ${bar}`} />
        ))}
      </div>
    </div>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }): ReactElement {
  return (
    <div role="alert" className="mx-auto flex max-w-[520px] flex-col items-center gap-ds-4 px-ds-4 py-ds-8 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-danger-tint text-danger">
        <WarningIcon size={20} className="size-7" />
      </div>
      <h2 className="text-h2">Couldn't load the opening balances</h2>
      <p className="text-body text-text-muted">
        Nothing you saved has been lost. Book Buddha couldn't read it just now. Check that the app is still running on this computer, then try again.
      </p>
      <Button type="button" variant="outline" onClick={onRetry}>
        <RetryIcon size={16} />
        Try again
      </Button>
    </div>
  );
}

function PickBusiness(): ReactElement {
  const { companyId, setBusinessId } = useCurrentBusiness();
  const businesses = useBusinesses(companyId);
  return (
    <div className="mx-auto flex max-w-[520px] flex-col gap-ds-4 py-ds-8">
      <h1 className="text-h1">Opening balances</h1>
      <p className="text-body text-text-muted">
        Opening balances belong to one business. Pick the business you are entering them for.
      </p>
      <div className="flex flex-col gap-1">
        <label htmlFor="op-pick-business" className="text-small text-text-muted">
          Business
        </label>
        <Select id="op-pick-business" value="" disabled={businesses === undefined} onChange={(e) => e.target.value !== "" && setBusinessId(e.target.value)}>
          <option value="">{businesses === undefined ? "Loading…" : "Select a business…"}</option>
          {(businesses ?? []).map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
      </div>
    </div>
  );
}

function Tabs({ tab, onChange }: { tab: TabId; onChange: (t: TabId) => void }): ReactElement {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    const i = TABS.findIndex((t) => t.id === tab);
    let next = i;
    if (e.key === "ArrowRight") next = (i + 1) % TABS.length;
    else if (e.key === "ArrowLeft") next = (i - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TABS.length - 1;
    else return;
    e.preventDefault();
    const target = TABS[next];
    if (target === undefined) return;
    onChange(target.id);
    document.getElementById(`op-tab-${target.id}`)?.focus();
  };
  return (
    <div role="tablist" aria-label="Opening balances" onKeyDown={onKeyDown} className="flex gap-1 border-b border-border">
      {TABS.map((t) => (
        <button
          key={t.id}
          id={`op-tab-${t.id}`}
          type="button"
          role="tab"
          aria-selected={tab === t.id}
          aria-controls="op-tabpanel"
          tabIndex={tab === t.id ? 0 : -1}
          onClick={() => onChange(t.id)}
          className={`-mb-px h-10 border-b-2 px-ds-4 text-body-medium ${FOCUS_RING} ${
            tab === t.id ? "border-primary text-primary" : "border-transparent text-text-muted hover:text-text"
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

function Messages(): ReactElement | null {
  const w = useWriter();
  if (w.error === null && w.notice === null) return null;
  return w.error !== null ? (
    <p role="alert" className="rounded-md border border-danger bg-danger-tint px-ds-4 py-ds-3 text-body text-danger">
      {w.error}
    </p>
  ) : (
    <p role="status" className="rounded-md border border-success bg-success-tint px-ds-4 py-ds-3 text-body text-success">
      {w.notice}
    </p>
  );
}

function OpeningBalances({ businessId, businessName }: { businessId: string; businessName: string }): ReactElement {
  const { companyId } = useCurrentBusiness();
  const [tab, setTab] = useState<TabId>("accounts");
  const [typedDate, setTypedDate] = useState<string | null>(null);
  const [dateError, setDateError] = useState<string | null>(null);

  const sets = useOpeningList<OpeningSet>("sets", businessId);
  const customerBalances = useOpeningList<OpeningCustomerBalance>("customerBalances", businessId);
  const customerCredits = useOpeningList<OpeningCustomerCredit>("customerCredits", businessId);
  const supplierBalances = useOpeningList<OpeningSupplierBalance>("supplierBalances", businessId);
  const supplierCredits = useOpeningList<OpeningSupplierCredit>("supplierCredits", businessId);
  const chart = useChart(companyId);
  const today = useToday();

  const queries = [sets, customerBalances, customerCredits, supplierBalances, supplierCredits, chart];
  const failed = queries.some((q) => q.isError);
  const loading = queries.some((q) => q.isPending) && !failed;

  // Every live opening figure shares one date. Once any exists, that date is fixed.
  const liveDates = [
    ...(sets.data ?? []),
    ...(customerBalances.data ?? []),
    ...(customerCredits.data ?? []),
    ...(supplierBalances.data ?? []),
    ...(supplierCredits.data ?? []),
  ]
    .filter((r) => r.reversedAt === null)
    .map((r) => r.asAt)
    .sort();
  const lockedIso = liveDates[0] ?? null;
  const defaultText = today.data === undefined ? "" : financialYearStartDmy(today.data.today);
  const dateText = lockedIso !== null ? formatDate(lockedIso) : (typedDate ?? defaultText);

  const requireDate = (): string | null => {
    if (lockedIso !== null) return lockedIso;
    const iso = parseDmy(dateText);
    if (iso === null) {
      setDateError(dateText.trim() === "" ? "Enter the opening date, like 31/10/2025." : "Enter the date as DD/MM/YYYY, like 31/10/2025.");
      document.getElementById("op-date")?.focus();
      return null;
    }
    setDateError(null);
    return iso;
  };

  const retry = (): void => {
    for (const q of queries) if (q.isError) void q.refetch();
  };

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <header className="sticky top-0 z-20 -mx-ds-4 -mt-ds-6 flex flex-wrap items-end justify-between gap-x-ds-4 gap-y-ds-2 border-b border-border bg-bg px-ds-4 py-ds-3 md:-mx-ds-6 md:px-ds-6 xl:-mx-ds-8 xl:px-ds-8">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="truncate text-h1">Opening balances</h1>
          <p className="text-small text-text-muted">{businessName}</p>
        </div>
        <div className="flex w-[200px] flex-col gap-1">
          <label htmlFor="op-date" className="text-small text-text-muted">
            Opening date
          </label>
          <Input
            id="op-date"
            type="text"
            inputMode="numeric"
            placeholder="DD/MM/YYYY"
            value={dateText}
            readOnly={lockedIso !== null}
            onChange={(e) => {
              setTypedDate(e.target.value);
              setDateError(null);
            }}
            aria-invalid={dateError !== null}
            aria-describedby="op-date-note"
            className="tabular-nums"
          />
          <p id="op-date-note" className={`text-small ${dateError !== null ? "text-danger" : "text-text-muted"}`}>
            {dateError ?? (lockedIso !== null ? "Fixed by the balances already saved." : "One date for every tab.")}
          </p>
        </div>
      </header>

      <Messages />

      {loading ? (
        <Skeleton />
      ) : failed ? (
        <LoadError onRetry={retry} />
      ) : (
        <div className="flex min-w-0 flex-col gap-ds-4">
          <Tabs tab={tab} onChange={setTab} />
          <div role="tabpanel" id="op-tabpanel" aria-labelledby={`op-tab-${tab}`}>
            {tab === "accounts" && (
              <AccountsTab businessId={businessId} chart={chart.data ?? []} sets={sets.data ?? []} requireDate={requireDate} />
            )}
            {tab === "customers" && (
              <CustomersTab
                businessId={businessId}
                companyId={companyId}
                requireDate={requireDate}
                balances={customerBalances.data ?? []}
                credits={customerCredits.data ?? []}
              />
            )}
            {tab === "stock" && (
              <StockTab
                businessId={businessId}
                companyId={companyId}
                requireDate={requireDate}
                dateReady={lockedIso !== null || parseDmy(dateText) !== null}
              />
            )}
            {tab === "suppliers" && (
              <SuppliersTab
                businessId={businessId}
                companyId={companyId}
                requireDate={requireDate}
                balances={supplierBalances.data ?? []}
                credits={supplierCredits.data ?? []}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function OpeningBalancesPage(): ReactElement {
  const { companyId, businessId } = useCurrentBusiness();
  const businesses = useBusinesses(companyId);
  if (businessId === null) return <PickBusiness />;
  const name = businesses?.find((b) => b.id === businessId)?.name ?? "";
  return (
    <WriterProvider>
      <OpeningBalances key={businessId} businessId={businessId} businessName={name} />
    </WriterProvider>
  );
}
