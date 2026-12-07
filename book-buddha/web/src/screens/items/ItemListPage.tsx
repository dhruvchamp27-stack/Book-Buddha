import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactElement } from "react";
import { useNavigate } from "react-router";
import { FOCUS_RING, useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { PlusIcon, SearchIcon } from "../../ui/icons.js";
import { Pager } from "../invoices/InvoiceTable.js";
import {
  ITEM_QUERY_KEYS,
  matchesSearch,
  matchesStatus,
  matchesTracked,
  messageOf,
  setItemActive,
  sortByName,
  STATUS_LABELS,
  TRACKED_LABELS,
  useItems,
  useLowStock,
  useStock,
  type ItemRow,
  type StatusFilter,
  type StockRow,
  type TrackedFilter,
} from "./api.js";
import { ItemFirstTimeEmpty, ItemLoadError, ItemNoMatch, ItemSkeleton } from "./ItemStates.js";
import { ItemTable } from "./ItemTable.js";

const PAGE_SIZE = 25;

const pill = (on: boolean): string =>
  `inline-flex h-8 items-center gap-2 rounded-pill px-3 ${FOCUS_RING} ${
    on ? "bg-text text-body-medium text-primary-contrast" : "text-body text-text-muted hover:bg-surface-sunken hover:text-text"
  }`;

/** The item list: filters, search, the table, and the loading / empty / error states. Items belong to the company. */
export function ItemListPage(): ReactElement {
  const { companyId } = useCurrentBusiness();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const items = useItems(companyId);
  const stockQuery = useStock();
  const lowQuery = useLowStock();

  const [status, setStatusState] = useState<StatusFilter>("active");
  const [tracked, setTrackedState] = useState<TrackedFilter>("all");
  const [lowOnly, setLowOnlyState] = useState(false);
  const [search, setSearchState] = useState("");
  const [direction, setDirection] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [retried, setRetried] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const setStatus = (next: StatusFilter): void => {
    setStatusState(next);
    setPage(1);
  };
  const setTracked = (next: TrackedFilter): void => {
    setTrackedState(next);
    setPage(1);
  };
  const setLowOnly = (next: boolean): void => {
    setLowOnlyState(next);
    setPage(1);
  };
  const setSearch = (next: string): void => {
    setSearchState(next);
    setPage(1);
  };

  const stock = useMemo(() => new Map<string, StockRow>((stockQuery.data ?? []).map((s) => [s.itemId, s])), [stockQuery.data]);
  const lowStockIds = useMemo(() => new Set((lowQuery.data ?? []).map((l) => l.itemId)), [lowQuery.data]);
  const stockLoaded = stockQuery.isSuccess;

  const rows = items.data;
  const { counts, shown } = useMemo(() => {
    const searched = (rows ?? []).filter((r) => matchesSearch(r, search));
    const narrowed = searched.filter((r) => matchesTracked(r, tracked) && (!lowOnly || lowStockIds.has(r.id)));
    return {
      counts: {
        active: narrowed.filter((r) => r.active).length,
        inactive: narrowed.filter((r) => !r.active).length,
        all: narrowed.length,
      } satisfies Record<StatusFilter, number>,
      shown: sortByName(
        narrowed.filter((r) => matchesStatus(r, status)),
        direction,
      ),
    };
  }, [rows, search, tracked, lowOnly, lowStockIds, status, direction]);

  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = useMemo(() => shown.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE), [shown, currentPage]);

  useEffect(() => {
    if (items.isSuccess) setRetried(false);
  }, [items.isSuccess]);

  const refresh = async (): Promise<void> => {
    await Promise.all(ITEM_QUERY_KEYS.map((queryKey) => qc.invalidateQueries({ queryKey })));
  };

  const toggleActive = async (row: ItemRow): Promise<void> => {
    setActionError(null);
    try {
      await setItemActive(row.id, !row.active);
      await refresh();
    } catch (e) {
      // The server says why (for example, stock still on hand).
      setActionError(`Could not change ${row.name}. ${messageOf(e)}`);
    }
  };

  const goNew = (): void => void navigate("/items/new");

  const firstTime = rows !== undefined && rows.length === 0;
  const retry = (): void => {
    setRetried(true);
    void items.refetch();
  };
  const clearFilters = (): void => {
    setStatusState("all");
    setTrackedState("all");
    setLowOnlyState(false);
    setPage(1);
  };

  const stockFailed = (stockQuery.isError || lowQuery.isError) && !items.isPending;

  let body: ReactElement;
  if (companyId === null || items.isPending) body = <ItemSkeleton />;
  else if (items.isError && rows === undefined) body = <ItemLoadError onRetry={retry} retriedBefore={retried} />;
  else if (firstTime) body = <ItemFirstTimeEmpty onNew={goNew} />;
  else
    body = (
      <>
        <div className="flex flex-col gap-ds-3 border-b border-border p-ds-4">
          <div className="flex flex-wrap items-center gap-x-ds-6 gap-y-ds-2">
            <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1">
              {STATUS_LABELS.map(([key, label]) => (
                <button key={key} type="button" aria-pressed={key === status} onClick={() => setStatus(key)} className={pill(key === status)}>
                  {label}
                  <span className="text-caption opacity-80">{counts[key]}</span>
                </button>
              ))}
            </div>
            <div role="group" aria-label="Filter by stock tracking" className="flex flex-wrap gap-1">
              {TRACKED_LABELS.map(([key, label]) => (
                <button key={key} type="button" aria-pressed={key === tracked} onClick={() => setTracked(key)} className={pill(key === tracked)}>
                  {label}
                </button>
              ))}
            </div>
            <label className="inline-flex items-center gap-2 text-body">
              <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} className="size-4 accent-primary" />
              Low stock only
            </label>
          </div>
          <label className="flex h-9 max-w-[360px] items-center gap-2 rounded-md border border-border-strong bg-surface px-3 text-text-muted shadow-sm focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary">
            <SearchIcon size={16} />
            <input
              type="search"
              aria-label="Search items"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name or barcode"
              className="min-w-0 flex-1 bg-transparent text-body text-text outline-none placeholder:text-text-muted"
            />
          </label>
        </div>
        {stockFailed && (
          <p role="alert" className="flex flex-wrap items-center gap-ds-3 border-b border-border bg-danger-tint px-ds-4 py-ds-2 text-body text-danger">
            Stock figures couldn't be loaded, so quantities and low-stock flags may be missing.
            <button
              type="button"
              onClick={() => {
                void stockQuery.refetch();
                void lowQuery.refetch();
              }}
              className={`rounded-sm text-body-medium underline ${FOCUS_RING}`}
            >
              Try again
            </button>
          </p>
        )}
        {shown.length === 0 ? (
          <ItemNoMatch search={search} onClearSearch={() => setSearch("")} onClearFilters={clearFilters} />
        ) : (
          <>
            <ItemTable
              rows={pageRows}
              stock={stock}
              lowStockIds={lowStockIds}
              stockLoaded={stockLoaded}
              direction={direction}
              onToggleSort={() => setDirection((d) => (d === "asc" ? "desc" : "asc"))}
              onToggleActive={(row) => void toggleActive(row)}
            />
            <Pager page={currentPage} pageSize={PAGE_SIZE} total={shown.length} onPage={setPage} />
          </>
        )}
      </>
    );

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <div className="flex flex-wrap items-end gap-ds-4">
        <h1 className="min-w-0 flex-[1_1_240px] text-h1">Items &amp; stock</h1>
        {/* One primary button per screen: the first-time empty state carries its own. */}
        {!firstTime && (
          <button
            type="button"
            onClick={goNew}
            className={`inline-flex h-9 items-center gap-2 rounded-md bg-primary px-ds-4 text-body-medium text-primary-contrast shadow-sm hover:bg-primary-hover ${FOCUS_RING}`}
          >
            <PlusIcon size={16} />
            New item
          </button>
        )}
      </div>

      {actionError !== null && (
        <p role="alert" className="rounded-md border border-danger bg-danger-tint px-ds-4 py-ds-3 text-body text-danger">
          {actionError}
        </p>
      )}

      <section
        aria-label="Item list"
        aria-busy={items.isPending}
        className="overflow-hidden rounded-md border border-border bg-surface shadow-md"
      >
        {body}
      </section>
    </div>
  );
}
