import { useCallback, useEffect, useMemo, useState, type ReactElement } from "react";
import { useNavigate } from "react-router";
import { Tip } from "@/components/ui/tooltip";
import { FOCUS_RING, useBusinesses, useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { PlusIcon, SearchIcon } from "../../ui/icons.js";
import {
  filterRows,
  matchesTab,
  tabCounts,
  effectiveStatus,
  useAppToday,
  useCustomerNames,
  useProjectNames,
  useInvoices,
  useInvoiceSummary,
  type InvoiceRow,
  type TabKey,
} from "./api.js";

import { CancelInvoiceDialog } from "./view/CancelInvoiceDialog.js";
import { InvoiceTable, Pager } from "./InvoiceTable.js";
import { FirstTimeEmpty, ListSkeleton, LoadError, NoMatch } from "./ListStates.js";
import { MoneyTiles } from "./MoneyTiles.js";
import { StatusTabs, TABPANEL_ID, tabId } from "./StatusTabs.js";

const PAGE_SIZE = 25;

/**
 * The Invoice list: money tiles, status tabs, search, the table, and the loading / empty / error states.
 * Keyed on the business, so switching business starts clean (tab, search, page and ticked rows never carry over).
 */
export function InvoiceListPage(): ReactElement {
  const { businessId } = useCurrentBusiness();
  return <InvoiceList key={businessId ?? "all"} />;
}

function InvoiceList(): ReactElement {
  const { companyId, businessId } = useCurrentBusiness();
  const businesses = useBusinesses(companyId);
  const businessName = businessId === null ? "All businesses" : (businesses?.find((b) => b.id === businessId)?.name ?? "");

  const invoices = useInvoices({ businessId: businessId ?? undefined });
  const summary = useInvoiceSummary({ businessId: businessId ?? undefined });
  const customers = useCustomerNames(companyId);
  const projects = useProjectNames(companyId);
  const today = useAppToday();
  // The Business column exists only in "All businesses"; an id not (yet) in the list shows "—" in the table.
  const businessNames = useMemo(
    () => (businessId === null ? new Map((businesses ?? []).map((b) => [b.id, b.name])) : undefined),
    [businessId, businesses],
  );

  const [tab, setTabState] = useState<TabKey>("all");
  const [search, setSearchState] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const navigate = useNavigate();
  const [cancelTarget, setCancelTarget] = useState<{ id: string; number: string } | null>(null);
  const [retried, setRetried] = useState(false);

  // Any change to what is shown starts again at page 1 with nothing ticked.
  const reset = (): void => {
    setPage(1);
    setSelected(new Set());
  };
  const setTab = (next: TabKey): void => {
    setTabState(next);
    reset();
  };
  const setSearch = (next: string): void => {
    setSearchState(next);
    reset();
  };

  const rows = invoices.data;
  const { visible, counts, shown, hasInvoices } = useMemo(() => {
    const names = { customers, projects };
    const all = rows ? filterRows(rows, { tab: "all" }, names) : [];
    let visibleRows = rows ? filterRows(rows, { tab: "all", search }, names) : [];
    // In "All businesses" the search also matches the business name (filterRows only knows number, customer, project).
    const q = search.trim().toLowerCase();
    if (rows && q && businessNames) {
      const byNumberCustomerProject = new Set(visibleRows.map((r) => r.id));
      visibleRows = all.filter(
        (r) => byNumberCustomerProject.has(r.id) || (businessNames.get(r.businessId) ?? "").toLowerCase().includes(q),
      );
    }
    return {
      hasInvoices: all.length > 0,
      visible: visibleRows,
      counts: tabCounts(visibleRows, today),
      shown: visibleRows.filter((r) => matchesTab(r, tab, today)),
    };
  }, [rows, customers, projects, businessNames, search, tab, today]);

  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = useMemo(() => shown.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE), [shown, currentPage]);

  const toggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);
  const toggleAll = useCallback((ids: string[], on: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }, []);
  const onAction = useCallback(
    (label: string, row: InvoiceRow) => {
      const id = encodeURIComponent(row.id);
      switch (label) {
        case "Open":
          // A draft opens in the editor; anything issued or cancelled opens on its page.
          void navigate(effectiveStatus(row) === "DRAFT" ? `/invoices/${id}/edit` : `/invoices/${id}`);
          break;
        case "View":
        case "Print":
          void navigate(`/invoices/${id}`);
          break;
        case "Continue editing":
          void navigate(`/invoices/${id}/edit`);
          break;
        case "Receive payment":
          void navigate(`/invoices/${id}/pay`);
          break;
        case "See payments":
          void navigate(`/invoices/${id}?tab=payments`);
          break;
        case "Cancel invoice…":
          setCancelTarget({ id: row.id, number: row.number });
          break;
      }
    },
    [navigate],
  );

  // A later, unrelated failure should not claim "still not working".
  useEffect(() => {
    if (invoices.isSuccess) setRetried(false);
  }, [invoices.isSuccess]);

  const retry = (): void => {
    setRetried(true);
    void invoices.refetch();
  };

  const showTools = rows !== undefined && hasInvoices;
  const firstTime = rows !== undefined && !hasInvoices;
  let body: ReactElement;
  if (invoices.isPending) body = <ListSkeleton />;
  // A failed background refresh keeps showing the list it already has.
  else if (invoices.isError && rows === undefined) body = <LoadError onRetry={retry} retriedBefore={retried} />;
  else if (!hasInvoices) body = <FirstTimeEmpty onNew={() => void navigate("/invoices/new")} />;
  else
    body = (
      <>
        <div className="flex flex-col gap-ds-3 border-b border-border p-ds-4">
          <StatusTabs value={tab} counts={counts} onChange={setTab} />
          <label className="flex h-9 max-w-[360px] items-center gap-2 rounded-md border border-border-strong bg-surface px-3 text-text-muted shadow-sm focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary">
            <SearchIcon size={16} />
            <input
              type="search"
              aria-label="Search invoices"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={businessNames ? "Number, customer, project or business" : "Number, customer or project"}
              className="min-w-0 flex-1 bg-transparent text-body text-text outline-none placeholder:text-text-muted"
            />
          </label>
        </div>
        {selected.size > 0 && (
          <div className="flex items-center gap-ds-3 border-b border-border bg-primary-tint px-ds-4 py-ds-3">
            <span className="text-body-medium">{`${selected.size} selected`}</span>
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className={`ml-auto inline-flex h-7 items-center rounded-md px-ds-3 text-body-medium text-primary hover:bg-surface ${FOCUS_RING}`}
            >
              Clear selection
            </button>
          </div>
        )}
        <div role="tabpanel" id={TABPANEL_ID} aria-labelledby={tabId(tab)}>
          {shown.length === 0 ? (
            <NoMatch
              onClear={() => {
                setTabState("all");
                setSearchState("");
                reset();
              }}
            />
          ) : (
            <>
              <InvoiceTable
                rows={pageRows}
                allRows={shown}
                customers={customers}
                projects={projects}
                businesses={businessNames}
                today={today}
                selected={selected}
                onToggle={toggle}
                onToggleAll={toggleAll}
                onAction={onAction}
              />
              <Pager page={currentPage} pageSize={PAGE_SIZE} total={shown.length} onPage={setPage} />
            </>
          )}
        </div>
      </>
    );

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <div className="flex flex-wrap items-end gap-ds-4">
        <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1">
          <h1 className="text-h1">Invoices</h1>
          <Tip whenTruncated label={businessName}><p className="truncate text-body text-text-muted">{businessName}</p></Tip>
        </div>
        {/* One primary button per screen: the first-time empty state carries its own. */}
        {!firstTime && (
          <button
            type="button"
            onClick={() => void navigate("/invoices/new")}
            className={`inline-flex h-9 items-center gap-2 rounded-md bg-primary px-ds-4 text-body-medium text-primary-contrast shadow-sm hover:bg-primary-hover ${FOCUS_RING}`}
          >
            <PlusIcon size={16} />
            New invoice
          </button>
        )}
      </div>

      {showTools && <MoneyTiles summary={summary.data} tab={tab} onPick={setTab} />}

      <section
        aria-label="Invoice list"
        aria-busy={invoices.isPending}
        className="overflow-hidden rounded-md border border-border bg-surface shadow-md"
      >
        {body}
      </section>

      {cancelTarget !== null && (
        <CancelInvoiceDialog
          id={cancelTarget.id}
          number={cancelTarget.number}
          open
          onOpenChange={(open) => {
            if (!open) setCancelTarget(null);
          }}
        />
      )}
    </div>
  );
}
