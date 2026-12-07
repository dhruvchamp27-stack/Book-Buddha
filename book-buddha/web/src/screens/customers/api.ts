import { useQuery } from "@tanstack/react-query";
import { ApiError, apiGet, apiPost } from "../../lib/api.js";
import { authHeaders, endSession } from "../../session.js";

/** One customer, as GET /customers sends it. Company-level (not tied to a business). */
export interface CustomerRow {
  id: string;
  companyId: string;
  name: string;
  email: string | null;
  phone: string | null;
  customerNumber: string | null;
  classification: string | null;
  gstin: string | null;
  website: string | null;
  phone2: string | null;
  billingAddress: string | null;
  shippingAddress: string | null;
  internalNotes: string | null;
  numberingCategory: string | null;
  active: boolean;
}

/** The server's own lists (repository.ts CUSTOMER_CLASSIFICATIONS / CUSTOMER_NUMBERING_CATEGORIES). */
export const CUSTOMER_CLASSIFICATIONS = [
  "Individual",
  "Business",
  "Company",
  "Partnership",
  "Trust",
  "Charity",
  "Government",
  "Other",
] as const;
export const CUSTOMER_NUMBERING_CATEGORIES = ["SCH", "LIB", "CLG", "RET", "GEN"] as const;

export type StatusFilter = "active" | "inactive" | "all";
export const STATUS_LABELS: ReadonlyArray<readonly [StatusFilter, string]> = [
  ["active", "Active"],
  ["inactive", "Inactive"],
  ["all", "All"],
];

/** The whole company list. Same key as the invoice screens' name lookup, so one load serves both. */
export function useCustomers(companyId: string | null) {
  return useQuery({
    queryKey: ["customers", companyId],
    queryFn: () => apiGet<CustomerRow[]>("/customers", { companyId: companyId ?? undefined }),
    enabled: companyId !== null,
  });
}

/** Case-insensitive substring over name, number, both phones, email and GSTIN. */
export function matchesSearch(row: CustomerRow, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (q === "") return true;
  return [row.name, row.customerNumber, row.phone, row.phone2, row.email, row.gstin].some(
    (value) => value !== null && value.toLowerCase().includes(q),
  );
}

export function matchesStatus(row: CustomerRow, status: StatusFilter): boolean {
  return status === "all" || (status === "active" ? row.active : !row.active);
}

/** Name A to Z, ignoring capitals. */
export function sortByName(rows: readonly CustomerRow[], direction: "asc" | "desc"): CustomerRow[] {
  const sign = direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => sign * a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

/** lib/api.ts only has GET and POST; PATCH and DELETE go through here with the same sign-in and error rules. */
async function send<T>(method: "PATCH" | "DELETE", path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { ...authHeaders() };
  const init: RequestInit = { method, headers };
  if (body !== undefined) {
    headers["content-type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  let response: Response;
  try {
    response = await fetch(`/api${path}`, init);
  } catch {
    throw new ApiError(0, "Can't reach Book Buddha. Is it running?");
  }
  if (response.status === 401) {
    endSession();
    throw new ApiError(401, "Your session has ended. Please sign in again.");
  }
  if (!response.ok) {
    let message = "Something went wrong. Try again.";
    try {
      const data = (await response.json()) as { message?: unknown; error?: unknown };
      if (typeof data.message === "string" && data.message !== "") message = data.message;
      else if (typeof data.error === "string" && data.error !== "") message = data.error;
    } catch {
      // not JSON: keep the generic message
    }
    throw new ApiError(response.status, message);
  }
  try {
    return (await response.json()) as T;
  } catch {
    return undefined as T;
  }
}

export const setCustomerActive = (id: string, active: boolean): Promise<unknown> =>
  apiPost(`/customers/${encodeURIComponent(id)}/active`, { active });

export const deleteCustomer = (id: string): Promise<unknown> => send("DELETE", `/customers/${encodeURIComponent(id)}`);

export const patchCustomer = (id: string, patch: Record<string, string | null>): Promise<unknown> =>
  send("PATCH", `/customers/${encodeURIComponent(id)}`, patch);

export const createCustomer = (body: Record<string, string>): Promise<{ id: string }> =>
  apiPost<{ id: string }>("/customers", body);

export function findDuplicates(companyId: string, fields: Record<string, string>): Promise<CustomerRow[]> {
  return apiGet<CustomerRow[]>("/customers/duplicates", { companyId, ...fields });
}

export function messageOf(e: unknown): string {
  return e instanceof Error && e.message !== "" ? e.message : "Something went wrong. Try again.";
}
