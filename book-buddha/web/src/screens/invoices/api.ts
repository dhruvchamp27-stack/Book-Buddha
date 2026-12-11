import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { apiGet } from "../../lib/api.js";

export type ListStatus = "DRAFT" | "ISSUED" | "PARTLY_PAID" | "PAID" | "CANCELLED" | "QUOTATION";
export type TabKey = "all" | "draft" | "unpaid" | "overdue" | "paid" | "cancelled";

/** One row of GET /invoices. The B1 amount fields only exist once the backend on `mvp` is in; until then they are missing. */
export interface InvoiceRow {
  id: string;
  number: string;
  businessId: string;
  customerId: string;
  projectId?: string;
  invoiceDate: string;
  dueDate?: string;
  status: string;
  paymentAccount: string;
  totalPaise?: number;
  creditedPaise?: number;
  paidPaise?: number;
  balanceDuePaise?: number;
  listStatus?: ListStatus;
  daysOverdue?: number | null;
}

/** GET /invoices/summary (backend plan B2). Not in this folder's backend yet: a 404 is expected. */
export interface InvoiceSummary {
  today: string;
  overdue: { amountPaise: number; count: number; oldestDaysLate: number | null };
  notDueYet: { amountPaise: number; count: number };
  drafts: { amountPaise: number; count: number };
  paidLast30Days: { amountPaise: number; count: number };
}

export interface InvoiceFilter {
  businessId?: string | undefined;
  customerId?: string | undefined;
  projectId?: string | undefined;
  /** ISO dates, compared with the invoice date. */
  fromDate?: string | undefined;
  toDate?: string | undefined;
  search?: string | undefined;
  tab: TabKey;
}

interface Named {
  id: string;
  name: string;
}

export const TAB_LABELS: ReadonlyArray<readonly [TabKey, string]> = [
  ["all", "All"],
  ["draft", "Drafts"],
  ["unpaid", "Unpaid"],
  ["overdue", "Overdue"],
  ["paid", "Paid"],
  ["cancelled", "Cancelled"],
];

/** The status the row shows. Falls back to the old `status` while the backend has no `listStatus`. */
export function effectiveStatus(row: InvoiceRow): ListStatus {
  if (row.listStatus) return row.listStatus;
  switch (row.status) {
    case "DRAFT":
      return "DRAFT";
    case "QUOTATION":
      return "QUOTATION";
    case "CANCELLED":
      return "CANCELLED";
    default:
      return "ISSUED";
  }
}

const isOpen = (s: ListStatus): boolean => s === "ISSUED" || s === "PARTLY_PAID";

/** Whole days between two ISO dates (first 10 characters, UTC), b minus a. */
export function dayDiff(a: string, b: string): number {
  const toDay = (iso: string): number => {
    const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
    return Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1) / 86_400_000;
  };
  return Math.round(toDay(b) - toDay(a));
}

/** Days past due: the row's own count when the backend sends one, else from the app's date. null = not overdue / unknown. */
export function overdueDays(row: InvoiceRow, today: string | undefined): number | null {
  if (row.daysOverdue !== undefined) return row.daysOverdue !== null && row.daysOverdue > 0 ? row.daysOverdue : null;
  if (!today || !row.dueDate || !isOpen(effectiveStatus(row))) return null;
  const late = dayDiff(row.dueDate, today);
  return late > 0 ? late : null;
}

export function matchesTab(row: InvoiceRow, tab: TabKey, today: string | undefined): boolean {
  const s = effectiveStatus(row);
  switch (tab) {
    case "all":
      return true;
    case "draft":
      return s === "DRAFT";
    case "unpaid":
      return isOpen(s);
    case "overdue":
      return isOpen(s) && overdueDays(row, today) !== null;
    case "paid":
      return s === "PAID";
    case "cancelled":
      return s === "CANCELLED";
  }
}

/** Every filter except the tab. Quotations are always removed. */
export function filterRows(
  rows: readonly InvoiceRow[],
  filter: InvoiceFilter,
  names: { customers: ReadonlyMap<string, string>; projects: ReadonlyMap<string, string> },
): InvoiceRow[] {
  const q = filter.search?.trim().toLowerCase() ?? "";
  return rows.filter((row) => {
    if (effectiveStatus(row) === "QUOTATION") return false;
    if (filter.customerId && row.customerId !== filter.customerId) return false;
    if (filter.projectId && row.projectId !== filter.projectId) return false;
    const date = row.invoiceDate.slice(0, 10);
    if (filter.fromDate && date < filter.fromDate) return false;
    if (filter.toDate && date > filter.toDate) return false;
    if (q) {
      const haystack = [row.number, names.customers.get(row.customerId), row.projectId ? names.projects.get(row.projectId) : undefined]
        .filter((x): x is string => typeof x === "string")
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function tabCounts(rows: readonly InvoiceRow[], today: string | undefined): Record<TabKey, number> {
  const counts: Record<TabKey, number> = { all: 0, draft: 0, unpaid: 0, overdue: 0, paid: 0, cancelled: 0 };
  for (const row of rows) for (const [key] of TAB_LABELS) if (matchesTab(row, key, today)) counts[key] += 1;
  return counts;
}

/**
 * The only money arithmetic in the browser: add up paise the backend gave.
 * Cancelled rows are skipped. null when any counted row has no figure (a partial sum would mislead).
 */
export function sumGiven(rows: readonly InvoiceRow[], pick: (row: InvoiceRow) => number | undefined): number | null {
  let sum = 0;
  for (const row of rows) {
    if (effectiveStatus(row) === "CANCELLED") continue;
    const value = pick(row);
    if (value === undefined || !Number.isSafeInteger(value)) return null;
    sum += value;
  }
  return sum;
}

export function useCustomerNames(companyId: string | null): Map<string, string> {
  const { data } = useQuery({
    queryKey: ["customers", companyId],
    queryFn: () => apiGet<Named[]>("/customers", { companyId: companyId ?? undefined }),
  });
  return useMemo(() => new Map((data ?? []).map((c) => [c.id, c.name])), [data]);
}

export function useProjectNames(companyId: string | null): Map<string, string> {
  const { data } = useQuery({
    queryKey: ["projects", companyId],
    queryFn: () => apiGet<Named[]>("/projects", { companyId: companyId ?? undefined }),
  });
  return useMemo(() => new Map((data ?? []).map((f) => [f.id, f.name])), [data]);
}

/** The app's own date (GET /settings/today), never the system clock. undefined while unknown or if the call fails. */
export function useAppToday(): string | undefined {
  const { data } = useQuery({
    queryKey: ["settings", "today"],
    queryFn: () => apiGet<{ today: string; source: string }>("/settings/today"),
  });
  return data?.today;
}

/** The raw list for a business (all businesses when undefined). Every other filter is applied in the browser. */
export function useInvoices(filter: Pick<InvoiceFilter, "businessId">) {
  return useQuery({
    queryKey: ["invoices", filter.businessId ?? null],
    queryFn: () => apiGet<InvoiceRow[]>("/invoices", { businessId: filter.businessId }),
  });
}

/** The four money tiles. Any failure (the route is missing until `mvp`) leaves `data` undefined and the tiles show "—". */
export function useInvoiceSummary(filter: Pick<InvoiceFilter, "businessId" | "customerId" | "projectId" | "fromDate" | "toDate">) {
  const { businessId, customerId, projectId, fromDate, toDate } = filter;
  return useQuery({
    queryKey: ["invoices", "summary", businessId ?? null, customerId ?? null, projectId ?? null, fromDate ?? null, toDate ?? null],
    // Only the five keys the backend's strict route accepts: never tab or search.
    queryFn: () => apiGet<InvoiceSummary>("/invoices/summary", { businessId, customerId, projectId, fromDate, toDate }),
    retry: false,
  });
}
