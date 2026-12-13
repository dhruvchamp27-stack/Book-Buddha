import { useQuery } from "@tanstack/react-query";
import { ApiError, apiGet, apiPost } from "../../lib/api.js";
import { messageOf } from "../customers/api.js";
import type { PostingFlags } from "../../lib/posting.js";

export { messageOf };

/** One line of a saved opening set, as the server stores it (amounts in paise). */
export interface OpeningLine {
  account: string;
  debitPaise: number;
  creditPaise: number;
}

/** GET /opening-balances: one set of typed account balances. */
export interface OpeningSet {
  id: string;
  businessId: string;
  asAt: string;
  reversedAt: string | null;
  lines: OpeningLine[];
  balancingLine: OpeningLine | null;
}

/** GET /opening-customer-balances: a customer who owed us on day one. */
export interface OpeningCustomerBalance {
  id: string;
  businessId: string;
  customerId: string;
  asAt: string;
  amountPaise: number;
  reversedAt: string | null;
  receivedPaise: number;
}

/** GET /opening-supplier-balances: a supplier we owed on day one. */
export interface OpeningSupplierBalance {
  id: string;
  businessId: string;
  supplierId: string;
  asAt: string;
  amountPaise: number;
  reversedAt: string | null;
  paidPaise: number;
}

/** GET /opening-customer-credits: a customer in credit (we owed them). */
export interface OpeningCustomerCredit {
  id: string;
  businessId: string;
  customerId: string;
  asAt: string;
  amountPaise: number;
  reversedAt: string | null;
  refundedPaise: number;
  appliedPaise: number;
  outstandingPaise: number;
}

/** GET /opening-supplier-credits: a supplier who owed us (in credit with them). */
export interface OpeningSupplierCredit {
  id: string;
  businessId: string;
  supplierId: string;
  asAt: string;
  amountPaise: number;
  reversedAt: string | null;
  receivedPaise: number;
  appliedPaise: number;
  outstandingPaise: number;
}

/** GET /accounts: the chart. `role` marks the control accounts (receivables, payables, inventory, customer credits). */
export interface ChartAccount {
  code: string;
  name: string;
  type: string;
  role: string | null;
  active: boolean;
}

/** Control accounts get their balance from the Customers, Suppliers and stock tabs; the plug is never typed. */
const CONTROL_ROLES: readonly string[] = ["RECEIVABLES", "PAYABLES", "INVENTORY", "CUSTOMER_CREDITS"];
export const PLUG_CODE = "OPENING_BALANCE_EQUITY";
/** Safety net by code: SUPPLIER_CREDITS has no role in the chart, so the role check alone misses it. */
const CONTROL_CODES: readonly string[] = ["SUPPLIER_CREDITS", "CUSTOMER_CREDITS", PLUG_CODE, "RECEIVABLES", "PAYABLES", "INVENTORY"];

/** What can be typed on the Accounts tab: assets, liabilities and equity, never a control account or the plug. */
export function isTypable(a: ChartAccount): boolean {
  return (
    a.active &&
    (a.type === "ASSET" || a.type === "LIABILITY" || a.type === "EQUITY") &&
    !CONTROL_CODES.includes(a.code) &&
    (a.role === null || !CONTROL_ROLES.includes(a.role))
  );
}

export const ROUTES = {
  sets: "/opening-balances",
  customerBalances: "/opening-customer-balances",
  supplierBalances: "/opening-supplier-balances",
  customerCredits: "/opening-customer-credits",
  supplierCredits: "/opening-supplier-credits",
} as const;
export type RouteKey = keyof typeof ROUTES;

/** Every opening list is keyed under "opening", so one invalidation refreshes them all. */
export const OPENING_KEY = "opening";

export function useOpeningList<T>(route: RouteKey, businessId: string | null) {
  return useQuery({
    queryKey: [OPENING_KEY, route, businessId],
    queryFn: () => apiGet<T[]>(ROUTES[route], { businessId: businessId ?? undefined }),
    enabled: businessId !== null,
  });
}

export function useChart(companyId: string | null) {
  return useQuery({
    queryKey: ["accounts", companyId],
    queryFn: () => apiGet<ChartAccount[]>("/accounts", { companyId: companyId ?? undefined }),
    enabled: companyId !== null,
  });
}

export function useToday() {
  return useQuery({
    queryKey: ["settings", "today"],
    queryFn: () => apiGet<{ today: string; source: string }>("/settings/today"),
  });
}

/** Flags that confirm what the server asked about. Sent only after it refused without them. */
export interface ConfirmFlags {
  confirmBackdatedMonth?: true;
  confirmOpeningOverlap?: true;
}

/** The server's "please confirm" answer, or null when the error is anything else. */
export function confirmationOf(e: unknown): { message: string; needs: string[] } | null {
  if (!(e instanceof ApiError) || e.code !== "CONFIRMATION_REQUIRED") return null;
  const raw = e.details?.["needs"];
  const needs = Array.isArray(raw) ? raw.filter((n): n is string => typeof n === "string") : [];
  return { message: e.message, needs };
}

/** Flags for every item the server named, or null when one of them cannot be confirmed from this screen. */
export function flagsFor(needs: readonly string[]): ConfirmFlags | null {
  if (needs.length === 0) return null;
  const flags: ConfirmFlags = {};
  for (const n of needs) {
    if (n === "BACKDATED_MONTH") flags.confirmBackdatedMonth = true;
    else if (n === "OPENING_OVERLAP") flags.confirmOpeningOverlap = true;
    else return null;
  }
  return flags;
}

export const saveSet = (body: Record<string, unknown>): Promise<unknown> => apiPost(ROUTES.sets, body);
export const saveRecord = (route: RouteKey, body: Record<string, unknown>): Promise<unknown> => apiPost(ROUTES[route], body);
export const reverseRecord = (route: RouteKey, id: string, body: Record<string, unknown>): Promise<unknown> =>
  apiPost(`${ROUTES[route]}/${encodeURIComponent(id)}/reverse`, body);

/** GET /inventory/movements: one stock movement. The server gives no business and no posting date. */
export interface StockMovement {
  id: string;
  itemId: string;
  sourceId: string | null;
  movementType: string;
  quantityDelta: number;
  unitCostPaise: number;
  occurredAt: string;
  projectId?: string | null;
}

/** Keyed under "opening", so the writer's one invalidation refreshes it with the other lists. */
export function useStockMovements() {
  return useQuery({
    queryKey: [OPENING_KEY, "stock-movements"],
    queryFn: () => apiGet<StockMovement[]>("/inventory/movements"),
  });
}

export const saveStockMovement = (body: Record<string, unknown>): Promise<unknown> => apiPost("/inventory/movements", body);
export const reverseStockMovement = (id: string, reason: string): Promise<unknown> =>
  apiPost(`/inventory/movements/${encodeURIComponent(id)}/reverse`, { reason });

/** Money against an opening balance: a customer paying us ("receive") or us paying a supplier ("pay"). */
export type MoneyDirection = "receive" | "pay";

/** POST /opening-customer-balances/:id/receipts (receivedOn) or /opening-supplier-balances/:id/settlements (paidOn). */
export function postOpeningMoney(
  direction: MoneyDirection,
  balanceId: string,
  body: { amountPaise: number; moneyAccount: string; paymentMode?: string; paymentReference?: string },
  date: string,
  flags: PostingFlags,
): Promise<unknown> {
  const id = encodeURIComponent(balanceId);
  return direction === "receive"
    ? apiPost(`${ROUTES.customerBalances}/${id}/receipts`, { ...body, receivedOn: date, ...flags })
    : apiPost(`${ROUTES.supplierBalances}/${id}/settlements`, { ...body, paidOn: date, ...flags });
}
