import { useQuery } from "@tanstack/react-query";
import { apiDelete, apiGet, apiPatch, apiPost } from "../../lib/api.js";
import { messageOf, STATUS_LABELS, type StatusFilter } from "../customers/api.js";

export { messageOf, STATUS_LABELS };
export type { StatusFilter };

/** The unit a new item starts with. The server requires a unit; it can be changed on the form. */
export const DEFAULT_UNIT = "each";

/** One item, as GET /items sends it. Company-level. */
export interface ItemRow {
  id: string;
  companyId: string;
  name: string;
  unit: string;
  trackStock: boolean;
  description: string | null;
  sellingPricePaise: number | null;
  costPricePaise: number | null;
  mrpPaise: number | null;
  reorderThreshold: number | null;
  defaultTaxRateBasisPoints: number | null;
  barcode: string | null;
  active: boolean;
  /** How often a magazine comes out; null = not a periodical. */
  issueFrequency?: IssueFrequency | null;
  /** The price in force today, from the dated price list (server-made). */
  currentPricePaise?: number | null;
}

export type IssueFrequency = "WEEKLY" | "FORTNIGHTLY" | "MONTHLY" | "QUARTERLY";
export const FREQUENCY_OPTIONS: ReadonlyArray<readonly [IssueFrequency | "", string]> = [
  ["", "None"],
  ["WEEKLY", "Weekly"],
  ["FORTNIGHTLY", "Fortnightly"],
  ["MONTHLY", "Monthly"],
  ["QUARTERLY", "Quarterly"],
];

/** One dated price of an item, as GET /items/:id/prices sends it (newest first). */
export interface ItemPrice {
  id: string;
  pricePaise: number;
  effectiveFrom: string;
}

export const itemPricesKey = (itemId: string) => ["item-prices", itemId] as const;

export function useItemPrices(itemId: string) {
  return useQuery({
    queryKey: itemPricesKey(itemId),
    queryFn: () => apiGet<ItemPrice[]>(`/items/${encodeURIComponent(itemId)}/prices`),
  });
}

export const addItemPrice = (itemId: string, body: { pricePaise: number; effectiveFrom: string }): Promise<{ id: string; frozenChallans: number }> =>
  apiPost(`/items/${encodeURIComponent(itemId)}/prices`, body);

export const removeItemPrice = (itemId: string, priceId: string): Promise<unknown> =>
  apiDelete(`/items/${encodeURIComponent(itemId)}/prices/${encodeURIComponent(priceId)}`);

/** Today's date as the app keeps it (ISO). */
export function useToday() {
  return useQuery({
    queryKey: ["settings", "today"],
    queryFn: () => apiGet<{ today: string; source: string }>("/settings/today"),
  });
}

/** One row of GET /inventory/stock: tracked items only, every company. */
export interface StockRow {
  itemId: string;
  itemName: string;
  unit: string;
  quantity: number;
  valuePaise: number;
}

/** One row of GET /reports/low-stock: tracked items at or below their reorder level. */
export interface LowStockRow {
  itemId: string;
  itemName: string;
  unit: string;
  quantity: number;
  reorderThreshold: number;
}

/** A warning the server sends back after a save. The item IS saved. */
export interface ItemWarning {
  code: string;
  message: string;
}

export type TrackedFilter = "all" | "tracked" | "untracked";
export const TRACKED_LABELS: ReadonlyArray<readonly [TrackedFilter, string]> = [
  ["all", "All items"],
  ["tracked", "Tracked"],
  ["untracked", "Not tracked"],
];

export const ITEM_QUERY_KEYS = [["items"], ["inventory-stock"], ["low-stock"]] as const;

/** Every item of the company, active and inactive; the screen filters it. */
export function useItems(companyId: string | null) {
  return useQuery({
    queryKey: ["items", companyId],
    queryFn: () => apiGet<ItemRow[]>("/items", { companyId: companyId ?? undefined }),
    enabled: companyId !== null,
  });
}

export function useStock() {
  return useQuery({ queryKey: ["inventory-stock"], queryFn: () => apiGet<StockRow[]>("/inventory/stock") });
}

export function useLowStock() {
  return useQuery({ queryKey: ["low-stock"], queryFn: () => apiGet<LowStockRow[]>("/reports/low-stock") });
}

/** Case-insensitive substring over name and barcode. */
export function matchesSearch(row: ItemRow, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (q === "") return true;
  return [row.name, row.barcode].some((value) => value !== null && value.toLowerCase().includes(q));
}

export function matchesStatus(row: ItemRow, status: StatusFilter): boolean {
  return status === "all" || (status === "active" ? row.active : !row.active);
}

export function matchesTracked(row: ItemRow, tracked: TrackedFilter): boolean {
  return tracked === "all" || (tracked === "tracked" ? row.trackStock : !row.trackStock);
}

/** Name A to Z, ignoring capitals. */
export function sortByName(rows: readonly ItemRow[], direction: "asc" | "desc"): ItemRow[] {
  const sign = direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => sign * a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

/** Items already in the list with the same name (any capitals). `exceptId` leaves out the item being edited. */
export function findSameName(rows: readonly ItemRow[], name: string, exceptId?: string): ItemRow[] {
  const n = name.trim().toLowerCase();
  if (n === "") return [];
  return rows.filter((r) => r.id !== exceptId && r.name.trim().toLowerCase() === n);
}

export const setItemActive = (id: string, active: boolean): Promise<unknown> =>
  apiPost(`/items/${encodeURIComponent(id)}/active`, { active });

export interface SaveResult {
  warnings?: ItemWarning[];
}

export const createItem = (body: Record<string, unknown>): Promise<SaveResult & { id: string }> =>
  apiPost<SaveResult & { id: string }>("/items", body);

export const patchItem = (id: string, patch: Record<string, unknown>): Promise<SaveResult | undefined> =>
  apiPatch<SaveResult | undefined>(`/items/${encodeURIComponent(id)}`, patch);

/** Other items that already carry this barcode (the server normalises it the same way it does on save). */
export function findBarcodeDuplicates(companyId: string, barcode: string, excludeItemId?: string): Promise<ItemRow[]> {
  return apiGet<ItemRow[]>("/items/duplicates", { companyId, barcode, excludeItemId });
}
