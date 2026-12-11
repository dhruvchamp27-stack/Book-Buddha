import { useMemo, useRef, useState, type KeyboardEvent, type ReactElement } from "react";
import { Link, useNavigate } from "react-router";
import { MoneyText } from "@/components/ui/money-text";
import { FOCUS_RING, useBusinesses, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import { PlusIcon, RetryIcon, SearchIcon } from "../../../ui/icons.js";
import { useProjectNames } from "../../invoices/api.js";
import { matchesTab, paidOf, stateOf, useExpenses, useSupplierNames, type ExpenseRow, type ExpenseTab } from "../api.js";
import { ExpenseStatusChip } from "../StatusChip.js";

const TABPANEL_ID = "expense-list-panel";
const tabId = (k: ExpenseTab): string => `expense-tab-${k}`;
const TH = "h-9 border-b border-border bg-surface-sunken px-ds-2 text-left text-caption font-semibold text-text-muted";
const TD = "h-9 border-b border-border px-ds-2 text-body";
const bar = "rounded-sm bg-surface-sunken motion-safe:animate-pulse";

const TAB_LABELS: ReadonlyArray<readonly [ExpenseTab, string]> = [
  ["all", "All"], ["draft", "Draft"], ["unpaid", "Unpaid"], ["paid", "Paid"], ["cancelled", "Cancelled"],
];

/** /expenses: tabs with counts, search, and one row per expense. */
export function ExpenseListPage(): ReactElement {
  const { businessId } = useCurrentBusiness();
  return <ExpenseList key={businessId ?? "all"} />;
}

function ExpenseList(): ReactElement {
  const { companyId, businessId } = useCurrentBusiness();
  const businesses = useBusinesses(companyId);
  const businessName = businessId === null ? "All businesses" : (businesses?.find((b) => b.id === businessId)?.name ?? "");
  const expenses = useExpenses(businessId);
  const suppliers = useSupplierNames(companyId);
  const projects = useProjectNames(companyId);
  const navigate = useNavigate();
  const [tab, setTab] = useState<ExpenseTab>("all");
  const [search, setSearch] = useState("");
  const refs = useRef(new Map<ExpenseTab, HTMLButtonElement>());

  const rows = Array.isArray(expenses.data) ? expenses.data : undefined;
  const { counts, shown, hasDraft } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const found = (rows ?? []).filter((e) => {
      if (q === "") return true;
      const supplier = e.supplierId !== null ? (suppliers.get(e.supplierId) ?? "") : "";
      const project = e.projectId !== undefined ? (projects.get(e.projectId) ?? "") : "";
      return [e.number, e.description, supplier, project].some((t) => t.toLowerCase().includes(q));
    });
    const c = Object.fromEntries(TAB_LABELS.map(([k]) => [k, found.filter((e) => matchesTab(e, k)).length])) as Record<ExpenseTab, number>;
    return { counts: c, shown: found.filter((e) => matchesTab(e, tab)), hasDraft: (rows ?? []).some((e) => e.status === "DRAFT") };
  }, [rows, suppliers, projects, search, tab]);
  // Draft only appears when a draft exists (or is the open tab).
  const tabs = TAB_LABELS.filter(([k]) => k !== "draft" || hasDraft || tab === "draft");

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    const keys = tabs.map(([k]) => k);
    const i = keys.indexOf(tab);
    let next: number | null = null;
    if (e.key === "ArrowRight") next = (i + 1) % keys.length;
    else if (e.key === "ArrowLeft") next = (i - 1 + keys.length) % keys.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = keys.length - 1;
    if (next === null) return;
    e.preventDefault();
    const key = keys[next]!;
    setTab(key);
    refs.current.get(key)?.focus();
  };

  const showAll = (rows?.length ?? 0) > 0;
  const newButton = (
    <button
      type="button"
      onClick={() => void navigate("/expenses/new")}
      className={`inline-flex h-9 items-center gap-2 rounded-md bg-primary px-ds-4 text-body-medium text-primary-contrast shadow-sm hover:bg-primary-hover ${FOCUS_RING}`}
    >
      <PlusIcon size={16} />
      New expense
    </button>
  );

  let body: ReactElement;
  if (expenses.isPending) {
    body = (
      <div>
        <span role="status" className="sr-only">Loading expenses</span>
        <div aria-hidden="true" className="flex flex-col gap-ds-2 p-ds-4">
          {Array.from({ length: 8 }, (_, i) => <div key={i} className={`h-9 ${bar}`} />)}
        </div>
      </div>
    );
  } else if (rows === undefined) {
    body = (
      <div role="alert" className="mx-auto flex max-w-[520px] flex-col items-center gap-ds-4 px-ds-4 py-ds-8 text-center">
        <h2 className="text-h2">Couldn't load your expenses</h2>
        <p className="text-body text-text-muted">Your expenses are safe. Book Buddha couldn't read them just now. Check that the app is still running on this computer, then try again.</p>
        <button type="button" onClick={() => void expenses.refetch()} className={`inline-flex h-9 items-center gap-2 rounded-md border border-border-strong bg-surface px-ds-4 text-body-medium shadow-sm hover:bg-surface-sunken ${FOCUS_RING}`}>
          <RetryIcon size={16} />
          Try again
        </button>
      </div>
    );
  } else if (!showAll) {
    body = (
      <div className="mx-auto flex max-w-[520px] flex-col items-center gap-ds-4 px-ds-4 py-ds-8 text-center">
        <h2 className="text-h2">No expenses yet</h2>
        <p className="text-body text-text-muted">Rent, travel, tea, printing: anything you spend on the business goes here, paid now or still owed to a supplier.</p>
        {newButton}
      </div>
    );
  } else {
    body = (
      <>
        <div className="flex flex-col gap-ds-3 border-b border-border p-ds-4">
          <div role="tablist" aria-label="Filter by status" onKeyDown={onKeyDown} className="flex flex-wrap gap-1">
            {tabs.map(([key, label]) => {
              const on = key === tab;
              return (
                <button
                  key={key}
                  ref={(el) => { if (el) refs.current.set(key, el); else refs.current.delete(key); }}
                  type="button" role="tab" id={tabId(key)} aria-selected={on} aria-controls={TABPANEL_ID} tabIndex={on ? 0 : -1}
                  onClick={() => setTab(key)}
                  className={`inline-flex h-8 items-center gap-2 rounded-pill px-3 ${FOCUS_RING} ${on ? "bg-text text-body-medium text-primary-contrast" : "text-body text-text-muted hover:bg-surface-sunken hover:text-text"}`}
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
              type="search" aria-label="Search expenses" value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Number, description, supplier or project"
              className="min-w-0 flex-1 bg-transparent text-body text-text outline-none placeholder:text-text-muted"
            />
          </label>
        </div>
        <div role="tabpanel" id={TABPANEL_ID} aria-labelledby={tabId(tab)} className="overflow-x-auto">
          {shown.length === 0 ? (
            <div className="flex h-[160px] flex-col items-center justify-center gap-ds-2 text-body text-text-muted">
              <p>No expenses match these filters.</p>
              <button type="button" onClick={() => { setTab("all"); setSearch(""); }} className={`inline-flex h-7 items-center rounded-md px-ds-3 text-body-medium text-primary hover:bg-primary-tint ${FOCUS_RING}`}>
                Clear filters
              </button>
            </div>
          ) : (
            <table className="w-full min-w-[880px] border-collapse min-[1100px]:min-w-[960px]">
              <caption className="sr-only">Expenses</caption>
              <thead>
                <tr>
                  <th scope="col" className={`${TH} w-[96px]`}>Date</th>
                  <th scope="col" className={`${TH} w-[120px]`}>No.</th>
                  <th scope="col" className={TH}>Description</th>
                  <th scope="col" className={`${TH} w-[150px]`}>Supplier</th>
                  <th scope="col" className={`${TH} hidden w-[130px] min-[1100px]:table-cell`}>Project</th>
                  <th scope="col" className={`${TH} w-[110px] text-right`}>Total</th>
                  <th scope="col" className={`${TH} w-[110px] text-right`}>Paid</th>
                  <th scope="col" className={`${TH} w-[110px] text-right`}>Balance</th>
                  <th scope="col" className={`${TH} w-[120px]`}>Status</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((e) => <Row key={e.id} e={e} suppliers={suppliers} projects={projects} />)}
              </tbody>
            </table>
          )}
        </div>
      </>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <div className="flex flex-wrap items-end gap-ds-4">
        <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1">
          <h1 className="text-h1">Expenses</h1>
          <p className="truncate text-body text-text-muted">{businessName}</p>
        </div>
        {rows !== undefined && showAll && newButton}
      </div>
      <section aria-label="Expense list" aria-busy={expenses.isPending} className="overflow-hidden rounded-md border border-border bg-surface shadow-md">
        {body}
      </section>
    </div>
  );
}

function Row({ e, suppliers, projects }: { e: ExpenseRow; suppliers: ReadonlyMap<string, string>; projects: ReadonlyMap<string, string> }): ReactElement {
  const state = stateOf(e);
  const open = e.status === "FINALIZED";
  const cancelled = e.status === "CANCELLED";
  return (
    <tr className={cancelled ? "text-text-muted" : ""}>
      <td className={`${TD} tabular-nums`}>{formatDateShort(e.expenseDate)}</td>
      <td className={TD}>
        <Link to={`/expenses/${encodeURIComponent(e.id)}`} className={`text-primary underline ${FOCUS_RING}`}>{e.number}</Link>
      </td>
      <td className={`${TD} max-w-0 truncate`} title={e.description}>{e.description}</td>
      <td className={`${TD} truncate`}>{e.supplierId !== null ? (suppliers.get(e.supplierId) ?? "—") : "—"}</td>
      <td className={`${TD} hidden truncate min-[1100px]:table-cell`}>{e.projectId !== undefined ? (projects.get(e.projectId) ?? "—") : "—"}</td>
      <td className={`${TD} text-right`}><MoneyText paise={e.totalPaise} /></td>
      <td className={`${TD} text-right`}>{open ? <MoneyText paise={paidOf(e)} /> : "—"}</td>
      <td className={`${TD} text-right`}>{open ? <MoneyText paise={e.balanceDuePaise} /> : "—"}</td>
      <td className={TD}><ExpenseStatusChip state={state} /></td>
    </tr>
  );
}
