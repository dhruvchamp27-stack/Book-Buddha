import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactElement } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { Select } from "@/components/ui/select";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { Tip } from "@/components/ui/tooltip";
import { FOCUS_RING, useBusinesses, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { ApiError } from "../../../lib/api.js";
import { FilterIcon, PlusIcon, SearchIcon } from "../../../ui/icons.js";
import { useAppToday } from "../../invoices/api.js";
import { Pager } from "../../invoices/InvoiceTable.js";
import {
  filterBills,
  finalizeBill,
  matchesTab,
  refreshAfterBillChange,
  tabCounts,
  useBills,
  useSupplierNames,
  type BillTabKey,
  type BillRow,
} from "../api.js";
import { BillFirstTimeEmpty, BillListSkeleton, BillLoadError, BillNoMatch } from "./BillListStates.js";
import { BillStatusTabs, TABPANEL_ID, tabId } from "./BillStatusTabs.js";
import { BillTable, type BillAction } from "./BillTable.js";

const PAGE_SIZE = 25;

/**
 * The Bills list: status tabs with counts, search, supplier filter, the table, and the loading / empty / error states.
 * Keyed on the business, so switching business starts clean.
 */
export function BillListPage(): ReactElement {
  const { businessId } = useCurrentBusiness();
  return <BillList key={businessId ?? "all"} />;
}

function BillList(): ReactElement {
  const { companyId, businessId } = useCurrentBusiness();
  const businesses = useBusinesses(companyId);
  const businessName = businessId === null ? "All businesses" : (businesses?.find((b) => b.id === businessId)?.name ?? "");
  const bills = useBills(businessId ?? undefined);
  const suppliers = useSupplierNames(companyId);
  const today = useAppToday();
  const navigate = useNavigate();
  const client = useQueryClient();
  const posting = usePostingConfirm();

  const [tab, setTabState] = useState<BillTabKey>("all");
  const [search, setSearchState] = useState("");
  const [supplierId, setSupplierState] = useState("");
  const [page, setPage] = useState(1);
  const [retried, setRetried] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [postProblem, setPostProblem] = useState<string | null>(null);

  const setTab = (next: BillTabKey): void => {
    setTabState(next);
    setPage(1);
  };
  const setSearch = (next: string): void => {
    setSearchState(next);
    setPage(1);
  };
  const setSupplier = (next: string): void => {
    setSupplierState(next);
    setPage(1);
  };

  const rows = bills.data;
  const { hasBills, counts, shown } = useMemo(() => {
    const filtered = rows ? filterBills(rows, { search, supplierId }, suppliers) : [];
    return {
      hasBills: (rows?.length ?? 0) > 0,
      counts: tabCounts(filtered, today),
      shown: filtered.filter((b) => matchesTab(b, tab, today)),
    };
  }, [rows, search, supplierId, suppliers, tab, today]);

  // Suppliers that have at least one bill, A to Z, for the filter.
  const supplierChoices = useMemo(() => {
    const ids = new Set((rows ?? []).map((b) => b.supplierId));
    return [...ids]
      .map((id) => ({ id, name: suppliers.get(id) ?? "Unknown supplier" }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  }, [rows, suppliers]);

  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = useMemo(() => shown.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE), [shown, currentPage]);

  const open = (bill: BillRow): void => void navigate(`/bills/${encodeURIComponent(bill.id)}`);

  const post = async (bill: BillRow): Promise<void> => {
    if (busyId !== null) return;
    setBusyId(bill.id);
    setPostProblem(null);
    try {
      const done = await posting.run((flags) => finalizeBill(bill.id, flags));
      if (done !== undefined) {
        await refreshAfterBillChange(client, bill.id);
        toast.success(`${bill.number} posted.`);
      }
    } catch (error) {
      setPostProblem(error instanceof ApiError && error.status < 500 ? error.message : "Something went wrong. Try again.");
    } finally {
      setBusyId(null);
    }
  };

  const onAction = (action: BillAction, bill: BillRow): void => {
    if (action === "Post") void post(bill);
    else if (action === "Pay") void navigate(`/bills/${encodeURIComponent(bill.id)}/pay`);
    else open(bill);
  };

  // A later, unrelated failure should not claim "still not working".
  useEffect(() => {
    if (bills.isSuccess) setRetried(false);
  }, [bills.isSuccess]);
  const retry = (): void => {
    setRetried(true);
    void bills.refetch();
  };
  const clearFilters = (): void => {
    setTabState("all");
    setSearchState("");
    setSupplierState("");
    setPage(1);
  };

  const firstTime = rows !== undefined && !hasBills;
  let body: ReactElement;
  if (bills.isPending) body = <BillListSkeleton />;
  else if (bills.isError && rows === undefined) body = <BillLoadError onRetry={retry} retriedBefore={retried} />;
  else if (!hasBills) body = <BillFirstTimeEmpty onNew={() => void navigate("/bills/new")} />;
  else
    body = (
      <>
        <div className="flex flex-col gap-ds-3 border-b border-border p-ds-4">
          <BillStatusTabs value={tab} counts={counts} onChange={setTab} />
          <div className="flex flex-wrap items-center gap-ds-3">
            <label className="flex h-9 w-[360px] max-w-full items-center gap-2 rounded-md border border-border-strong bg-surface px-3 text-text-muted shadow-sm focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary">
              <SearchIcon size={16} />
              <input
                type="search"
                aria-label="Search bills"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Bill no. or supplier"
                className="min-w-0 flex-1 bg-transparent text-body text-text outline-none placeholder:text-text-muted"
              />
            </label>
            <FilterIcon size={16} className="text-text-muted" />
            <Select
              aria-label="Filter by supplier"
              value={supplierId}
              onChange={(e) => setSupplier(e.target.value)}
              className="max-w-[260px]"
            >
              <option value="">All suppliers</option>
              {supplierChoices.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
        {postProblem !== null && (
          <p role="alert" className="m-ds-4 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">
            {postProblem}
          </p>
        )}
        <div role="tabpanel" id={TABPANEL_ID} aria-labelledby={tabId(tab)}>
          {shown.length === 0 ? (
            <BillNoMatch onClear={clearFilters} />
          ) : (
            <>
              <BillTable rows={pageRows} suppliers={suppliers} today={today} busyId={busyId} onOpen={open} onAction={onAction} />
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
          <h1 className="text-h1">Bills</h1>
          <Tip whenTruncated label={businessName}>
            <p className="truncate text-body text-text-muted">{businessName}</p>
          </Tip>
        </div>
        {/* One primary button per screen: the first-time empty state carries its own. */}
        {!firstTime && (
          <button
            type="button"
            onClick={() => void navigate("/bills/new")}
            className={`inline-flex h-9 items-center gap-2 rounded-md bg-primary px-ds-4 text-body-medium text-primary-contrast shadow-sm hover:bg-primary-hover ${FOCUS_RING}`}
          >
            <PlusIcon size={16} />
            New bill
          </button>
        )}
      </div>

      <section aria-label="Bill list" aria-busy={bills.isPending} className="overflow-hidden rounded-md border border-border bg-surface shadow-md">
        {body}
      </section>
      {posting.dialog}
    </div>
  );
}
