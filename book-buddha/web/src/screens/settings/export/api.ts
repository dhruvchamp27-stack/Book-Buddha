import { useQuery } from "@tanstack/react-query";
import { ApiError, apiGet } from "../../../lib/api.js";
import { authHeaders } from "../../../session.js";

/**
 * Settings > Export: the contract with GET /exports/:dataset and /exports/:dataset/pdf-check (src/api/export-routes.ts).
 * Which filters a dataset accepts mirrors REPORT_PARAMS in src/import-export/exports.ts: the server refuses any other.
 */

export type ExportFormat = "csv" | "xlsx" | "pdf" | "json";
export type ExportFilter = "projectId" | "customerId" | "itemId" | "fromDate" | "toDate" | "asAtDate" | "basis";

export type ExportGroup = "Lists" | "Records" | "Reports";

export interface DatasetInfo {
  id: string;
  name: string;
  hint: string;
  group: ExportGroup;
  /** Reports can also be a PDF. */
  report: boolean;
  /** The filters the server accepts for this dataset (beyond company and business). */
  filters: ExportFilter[];
  /** The server accepts a business for this one. Stock ageing and inventory valuation are company-wide only. */
  takesBusiness: boolean;
  /** Filters that must be filled before the file can be made. */
  required?: ExportFilter[];
}

const list = (id: string, name: string, hint: string, group: ExportGroup = "Lists"): DatasetInfo => ({ id, name, hint, group, report: false, filters: [], takesBusiness: true });

export const DATASETS: readonly DatasetInfo[] = [
  list("customers", "Customers", "Every customer and their details."),
  list("suppliers", "Suppliers", "Every supplier and their details."),
  list("items", "Items", "Everything you sell or stock."),
  list("invoices", "Sales invoices", "Every invoice you have made.", "Records"),
  list("credit-notes", "Credit notes", "Credits given to customers.", "Records"),
  list("payments", "Payments received", "Money customers paid you.", "Records"),
  list("purchase-bills", "Purchase bills", "Bills from your suppliers.", "Records"),
  list("supplier-payments", "Payments to suppliers", "Money you paid your suppliers.", "Records"),
  list("stock-movements", "Stock movements", "Every change in stock, in and out.", "Records"),
  list("journal-entries", "Journal entries", "Every posting in your books, line by line.", "Records"),
  { id: "trial-balance", name: "Trial balance", hint: "Each account's debit and credit totals.", group: "Reports", report: true, filters: ["projectId", "asAtDate"], takesBusiness: true },
  { id: "profit-and-loss", name: "Profit and loss", hint: "What you earned and spent over a period.", group: "Reports", report: true, filters: ["projectId", "fromDate", "toDate", "basis"], takesBusiness: true },
  { id: "balance-sheet", name: "Balance sheet", hint: "What you own and owe on a day.", group: "Reports", report: true, filters: ["asAtDate"], takesBusiness: true },
  { id: "customer-statement", name: "Customer statement", hint: "One customer's invoices and payments.", group: "Reports", report: true, filters: ["customerId", "projectId"], takesBusiness: true, required: ["customerId"] },
  { id: "customer-balance-detail", name: "Customer balances, in detail", hint: "What each customer owes, invoice by invoice.", group: "Reports", report: true, filters: ["customerId", "projectId", "asAtDate"], takesBusiness: true },
  { id: "collections", name: "Collections", hint: "Who owes you, and how late they are.", group: "Reports", report: true, filters: ["customerId", "projectId", "asAtDate"], takesBusiness: true },
  { id: "stock-ageing", name: "Stock ageing", hint: "How long your stock has been sitting.", group: "Reports", report: true, filters: ["asAtDate"], takesBusiness: false },
  { id: "inventory-valuation-detail", name: "Inventory valuation, in detail", hint: "What your stock is worth, lot by lot.", group: "Reports", report: true, filters: ["asAtDate"], takesBusiness: false },
  { id: "item-profitability", name: "Item profitability", hint: "What you earn on each item.", group: "Reports", report: true, filters: ["projectId", "itemId", "fromDate", "toDate"], takesBusiness: true },
];

export function datasetInfo(id: string): DatasetInfo {
  const found = DATASETS.find((d) => d.id === id);
  if (found === undefined) throw new Error(`Unknown export ${id}`);
  return found;
}

export const FORMAT_WORDS: Record<ExportFormat, string> = { csv: "CSV", xlsx: "Excel", pdf: "PDF", json: "JSON" };
const EXTENSION: Record<ExportFormat, string> = { csv: "csv", xlsx: "xlsx", pdf: "pdf", json: "json" };

export type FilterValues = Partial<Record<ExportFilter, string>>;

/**
 * The query the server gets: only the filters this dataset accepts, only the ones filled in.
 * A business is sent only where the server takes one.
 */
export function buildExportQuery(
  dataset: DatasetInfo,
  scope: { companyId: string | null; businessId: string | null },
  filters: FilterValues,
  format?: ExportFormat,
): Record<string, string | undefined> {
  const query: Record<string, string | undefined> = {};
  if (format !== undefined) query["format"] = format;
  if (scope.companyId !== null) query["companyId"] = scope.companyId;
  if (dataset.takesBusiness && scope.businessId !== null) query["businessId"] = scope.businessId;
  for (const key of dataset.filters) {
    const value = filters[key];
    if (value !== undefined && value !== "") query[key] = value;
  }
  return query;
}

export function queryString(query: Record<string, string | undefined>): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v !== undefined) params.set(k, v);
  return params.toString();
}

/** GET /exports/:dataset/pdf-check */
export interface PdfCheck {
  ok: boolean;
  count: number;
  samples: Array<{ column: string; row: number; text: string; characters: string[] }>;
}

export function checkPdf(dataset: string, query: Record<string, string | undefined>): Promise<PdfCheck> {
  return apiGet<PdfCheck>(`/exports/${encodeURIComponent(dataset)}/pdf-check`, query);
}

function fileNameFrom(response: Response, fallback: string): string {
  const header = response.headers.get("content-disposition") ?? "";
  const match = /filename="?([^";]+)"?/i.exec(header);
  return match?.[1] ?? fallback;
}

/** Fetch the file with the session's sign-in and hand it to the browser as a download. Returns the file name. */
export async function downloadExport(dataset: string, format: ExportFormat, query: Record<string, string | undefined>): Promise<string> {
  let response: Response;
  try {
    response = await fetch(`/api/exports/${encodeURIComponent(dataset)}?${queryString({ ...query, format })}`, { headers: authHeaders() });
  } catch {
    throw new ApiError(0, "Can't reach Book Buddha. Is it running?");
  }
  if (!response.ok) {
    let message = "The file could not be made. Try again.";
    try {
      const data = (await response.json()) as { message?: unknown; error?: unknown };
      if (typeof data.message === "string" && data.message !== "") message = data.message;
      else if (typeof data.error === "string" && data.error !== "") message = data.error;
    } catch {
      // not JSON: keep the generic message
    }
    throw new ApiError(response.status, message);
  }
  const name = fileNameFrom(response, `${dataset}.${EXTENSION[format]}`);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return name;
}

/** Light lookups for the filter pickers: id and name only. */
export interface Named {
  id: string;
  name: string;
}

export function useNamed(kind: "customers" | "items" | "projects", companyId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ["settings-export", kind, companyId],
    queryFn: () => apiGet<Named[]>(`/${kind}`, { companyId: companyId ?? undefined }),
    enabled: enabled && companyId !== null,
  });
}

export function useServerToday() {
  return useQuery({
    queryKey: ["settings", "today"],
    queryFn: () => apiGet<{ today: string; source: string }>("/settings/today"),
  });
}
