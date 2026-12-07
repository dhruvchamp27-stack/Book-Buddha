import { useQuery } from "@tanstack/react-query";
import { apiGet, apiPatch, apiPost } from "../../lib/api.js";
import { CUSTOMER_CLASSIFICATIONS, messageOf, STATUS_LABELS, type StatusFilter } from "../customers/api.js";

export { CUSTOMER_CLASSIFICATIONS, messageOf, STATUS_LABELS };
export type { StatusFilter };

/** One supplier, as GET /suppliers sends it. Company-level (not tied to a business). */
export interface SupplierRow {
  id: string;
  companyId: string;
  name: string;
  email: string | null;
  phone: string | null;
  phone2: string | null;
  classification: string | null;
  gstin: string | null;
  website: string | null;
  billingAddress: string | null;
  shippingAddress: string | null;
  internalNotes: string | null;
  active: boolean;
}

/** The whole company list, active and inactive; the screen filters it. */
export function useSuppliers(companyId: string | null) {
  return useQuery({
    queryKey: ["suppliers", companyId],
    queryFn: () => apiGet<SupplierRow[]>("/suppliers", { companyId: companyId ?? undefined }),
    enabled: companyId !== null,
  });
}

/** Case-insensitive substring over name, both phones, email and GSTIN. */
export function matchesSearch(row: SupplierRow, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (q === "") return true;
  return [row.name, row.phone, row.phone2, row.email, row.gstin].some(
    (value) => value !== null && value.toLowerCase().includes(q),
  );
}

export function matchesStatus(row: SupplierRow, status: StatusFilter): boolean {
  return status === "all" || (status === "active" ? row.active : !row.active);
}

/** Name A to Z, ignoring capitals. */
export function sortByName(rows: readonly SupplierRow[], direction: "asc" | "desc"): SupplierRow[] {
  const sign = direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => sign * a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

/** Suppliers already in the list with the same name (any capitals) or the same GSTIN. There is no server duplicate check for suppliers. */
export function findLikelyDuplicates(rows: readonly SupplierRow[], name: string, gstin: string): SupplierRow[] {
  const n = name.trim().toLowerCase();
  const g = gstin.trim().toLowerCase();
  return rows.filter(
    (r) => (n !== "" && r.name.trim().toLowerCase() === n) || (g !== "" && (r.gstin ?? "").trim().toLowerCase() === g),
  );
}

export const setSupplierActive = (id: string, active: boolean): Promise<unknown> =>
  apiPost(`/suppliers/${encodeURIComponent(id)}/active`, { active });

export const patchSupplier = (id: string, patch: Record<string, string | null>): Promise<unknown> =>
  apiPatch(`/suppliers/${encodeURIComponent(id)}`, patch);

export const createSupplier = (body: Record<string, string>): Promise<{ id: string }> =>
  apiPost<{ id: string }>("/suppliers", body);
