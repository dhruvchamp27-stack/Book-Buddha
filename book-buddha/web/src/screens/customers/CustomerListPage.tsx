import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactElement } from "react";
import { Outlet, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FOCUS_RING, useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { PlusIcon, SearchIcon } from "../../ui/icons.js";
import { Pager } from "../invoices/InvoiceTable.js";
import {
  deleteCustomer,
  matchesSearch,
  matchesStatus,
  messageOf,
  setCustomerActive,
  sortByName,
  STATUS_LABELS,
  useCustomers,
  type CustomerRow,
  type StatusFilter,
} from "./api.js";
import { CustomerFirstTimeEmpty, CustomerLoadError, CustomerNoMatch, CustomerSkeleton } from "./CustomerStates.js";
import { CustomerTable } from "./CustomerTable.js";

const PAGE_SIZE = 25;

/** The customer list: status filter, search, the table, and the loading / empty / error states. Customers belong to the company, not to one business. */
export function CustomerListPage(): ReactElement {
  const { companyId } = useCurrentBusiness();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const customers = useCustomers(companyId);

  const [status, setStatusState] = useState<StatusFilter>("active");
  const [search, setSearchState] = useState("");
  const [direction, setDirection] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [retried, setRetried] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<CustomerRow | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const setStatus = (next: StatusFilter): void => {
    setStatusState(next);
    setPage(1);
  };
  const setSearch = (next: string): void => {
    setSearchState(next);
    setPage(1);
  };

  const rows = customers.data;
  const { counts, shown } = useMemo(() => {
    const searched = (rows ?? []).filter((r) => matchesSearch(r, search));
    return {
      counts: {
        active: searched.filter((r) => r.active).length,
        inactive: searched.filter((r) => !r.active).length,
        all: searched.length,
      } satisfies Record<StatusFilter, number>,
      shown: sortByName(
        searched.filter((r) => matchesStatus(r, status)),
        direction,
      ),
    };
  }, [rows, search, status, direction]);

  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = useMemo(() => shown.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE), [shown, currentPage]);

  useEffect(() => {
    if (customers.isSuccess) setRetried(false);
  }, [customers.isSuccess]);

  const refresh = (): Promise<void> => qc.invalidateQueries({ queryKey: ["customers"] });

  const toggleActive = async (row: CustomerRow): Promise<void> => {
    setActionError(null);
    try {
      await setCustomerActive(row.id, !row.active);
      await refresh();
    } catch (e) {
      setActionError(`Could not change ${row.name}. ${messageOf(e)}`);
    }
  };

  const confirmDelete = async (): Promise<void> => {
    if (toDelete === null || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteCustomer(toDelete.id);
      await refresh();
      setToDelete(null);
    } catch (e) {
      setDeleteError(messageOf(e));
    } finally {
      setDeleting(false);
    }
  };

  const askDelete = (row: CustomerRow): void => {
    setDeleteError(null);
    setToDelete(row);
  };
  const goNew = (): void => void navigate("/customers/new");

  const firstTime = rows !== undefined && rows.length === 0;
  const retry = (): void => {
    setRetried(true);
    void customers.refetch();
  };

  let body: ReactElement;
  if (companyId === null || customers.isPending) body = <CustomerSkeleton />;
  else if (customers.isError && rows === undefined) body = <CustomerLoadError onRetry={retry} retriedBefore={retried} />;
  else if (firstTime) body = <CustomerFirstTimeEmpty onNew={goNew} />;
  else
    body = (
      <>
        <div className="flex flex-col gap-ds-3 border-b border-border p-ds-4">
          <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1">
            {STATUS_LABELS.map(([key, label]) => {
              const on = key === status;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setStatus(key)}
                  className={`inline-flex h-8 items-center gap-2 rounded-pill px-3 ${FOCUS_RING} ${
                    on ? "bg-text text-body-medium text-primary-contrast" : "text-body text-text-muted hover:bg-surface-sunken hover:text-text"
                  }`}
                >
                  {label}
                  <span className="text-caption opacity-80">{counts[key]}</span>
                </button>
              );
            })}
          </div>
          <label className="flex h-9 max-w-[360px] items-center gap-2 rounded-md border border-border-strong bg-surface px-3 text-text-muted shadow-sm focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary">
            <SearchIcon size={16} />
            <input
              type="search"
              aria-label="Search customers"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, number, phone, email or GSTIN"
              className="min-w-0 flex-1 bg-transparent text-body text-text outline-none placeholder:text-text-muted"
            />
          </label>
        </div>
        {shown.length === 0 ? (
          <CustomerNoMatch
            search={search}
            statusWord={status === "all" ? null : status}
            onClearSearch={() => setSearch("")}
            onShowAll={() => setStatus("all")}
          />
        ) : (
          <>
            <CustomerTable
              rows={pageRows}
              direction={direction}
              onToggleSort={() => setDirection((d) => (d === "asc" ? "desc" : "asc"))}
              onToggleActive={(row) => void toggleActive(row)}
              onDelete={askDelete}
            />
            <Pager page={currentPage} pageSize={PAGE_SIZE} total={shown.length} onPage={setPage} />
          </>
        )}
      </>
    );

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <div className="flex flex-wrap items-end gap-ds-4">
        <h1 className="min-w-0 flex-[1_1_240px] text-h1">Customers</h1>
        {/* One primary button per screen: the first-time empty state carries its own. */}
        {!firstTime && (
          <button
            type="button"
            onClick={goNew}
            className={`inline-flex h-9 items-center gap-2 rounded-md bg-primary px-ds-4 text-body-medium text-primary-contrast shadow-sm hover:bg-primary-hover ${FOCUS_RING}`}
          >
            <PlusIcon size={16} />
            New customer
          </button>
        )}
      </div>

      {actionError !== null && (
        <p role="alert" className="rounded-md border border-danger bg-danger-tint px-ds-4 py-ds-3 text-body text-danger">
          {actionError}
        </p>
      )}

      <section
        aria-label="Customer list"
        aria-busy={customers.isPending}
        className="overflow-hidden rounded-md border border-border bg-surface shadow-md"
      >
        {body}
      </section>

      <Dialog open={toDelete !== null} onOpenChange={(open) => !open && !deleting && setToDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{`Delete ${toDelete?.name ?? ""}?`}</DialogTitle>
            <DialogDescription>This cannot be undone.</DialogDescription>
          </DialogHeader>
          {deleteError !== null && (
            <p role="alert" className="text-sm text-destructive">
              {deleteError}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setToDelete(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={() => void confirmDelete()} disabled={deleting}>
              {deleting ? "Deleting…" : "Delete customer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* The new / edit panel opens here, over the list. */}
      <Outlet />
    </div>
  );
}
