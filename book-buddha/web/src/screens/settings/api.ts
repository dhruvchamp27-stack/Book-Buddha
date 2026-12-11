import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost, apiPut, apiPatch } from "../../lib/api.js";

/** The words of a server refusal (or a plain fallback), for showing under a form. */
export function messageOf(e: unknown): string {
  return e instanceof Error && e.message !== "" ? e.message : "Something went wrong. Try again.";
}

// ---------------------------------------------------------------------------
// Today (GET / PUT /settings/today)
// ---------------------------------------------------------------------------

/** `source` "set" = a date you chose is in force; "system" = the computer's own date. */
export interface TodaySetting {
  today: string;
  source: "system" | "set";
}

/** Same query key the top bar and every document form read, so one change reaches them all. */
export const TODAY_KEY = ["settings", "today"] as const;

export function useTodaySetting() {
  return useQuery({ queryKey: TODAY_KEY, queryFn: () => apiGet<TodaySetting>("/settings/today") });
}

/** `today: null` goes back to the computer's date. A reason is needed when the date moves earlier. */
export function useSaveToday() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { today: string | null; reason?: string }) => apiPut<TodaySetting>("/settings/today", body),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: TODAY_KEY });
    },
  });
}

// ---------------------------------------------------------------------------
// Sign-in security
// ---------------------------------------------------------------------------

export function useChangePassword() {
  return useMutation({
    mutationFn: (body: { currentPassword: string; newPassword: string }) => apiPost<{ ok: true }>("/auth/change-password", body),
  });
}

export function useNewRecoveryCode() {
  return useMutation({
    mutationFn: (body: { currentPassword: string }) => apiPost<{ recoveryCode: string }>("/auth/recovery-code", body),
  });
}

// ---------------------------------------------------------------------------
// Chart of accounts
// ---------------------------------------------------------------------------

export type AccountType = "ASSET" | "LIABILITY" | "EQUITY" | "INCOME" | "EXPENSE";
export type CashFlowSection = "OPERATING" | "INVESTING" | "FINANCING";

/** GET /accounts row. `system` = built in, shared by every company. The server does not send the cash-flow section yet. */
export interface ChartAccountRow {
  code: string;
  companyId: string | null;
  name: string;
  type: AccountType;
  role: string | null;
  parentCode: string | null;
  active: boolean;
  system: boolean;
  /** Optional: only present if the server starts sending it. null = worked out automatically. */
  cashFlowSection?: CashFlowSection | null;
}

export function useChartAccounts(companyId: string | null) {
  return useQuery({
    queryKey: ["settings", "accounts", companyId],
    queryFn: () => apiGet<ChartAccountRow[]>("/accounts", { companyId: companyId ?? undefined, includeInactive: "true" }),
    enabled: companyId !== null,
  });
}

function useAccountWrite<V>(fn: (v: V) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["settings", "accounts"] });
      await client.invalidateQueries({ queryKey: ["accounts"] });
    },
  });
}

export function useCreateAccount() {
  return useAccountWrite((body: { companyId: string; code: string; name: string; type: AccountType; parentCode?: string }) =>
    apiPost<{ code: string }>("/accounts", body));
}

export function useRenameAccount() {
  return useAccountWrite((v: { code: string; name: string }) => apiPatch(`/accounts/${encodeURIComponent(v.code)}`, { name: v.name }));
}

export function useSetAccountActive() {
  return useAccountWrite((v: { code: string; active: boolean }) =>
    apiPost(`/accounts/${encodeURIComponent(v.code)}/active`, { active: v.active }));
}

export function useSetCashFlowSection() {
  return useMutation({
    mutationFn: (v: { code: string; section: CashFlowSection | null }) =>
      apiPut<{ code: string; cashFlowSection: CashFlowSection | null }>(
        `/chart-accounts/${encodeURIComponent(v.code)}/cash-flow-section`,
        { section: v.section },
      ),
  });
}

// ---------------------------------------------------------------------------
// Financial years
// ---------------------------------------------------------------------------

export interface FinancialYearRow {
  id: string;
  businessId: string;
  startsOn: string;
  endsOn: string;
  status: "OPEN" | "LOCKED";
  lockedAt: string | null;
}

export function useFinancialYears(businessId: string | null) {
  return useQuery({
    queryKey: ["settings", "financial-years", businessId],
    queryFn: () => apiGet<FinancialYearRow[]>("/financial-years", { businessId: businessId ?? undefined }),
    enabled: businessId !== null,
  });
}

function useYearWrite<V>(fn: (v: V) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["settings", "financial-years"] });
      await client.invalidateQueries({ queryKey: ["financial-years"] });
    },
  });
}

export function useCreateFinancialYear() {
  return useYearWrite((body: { businessId: string; startsOn: string; endsOn: string }) =>
    apiPost<{ id: string }>("/financial-years", body));
}

export function useLockFinancialYear() {
  return useYearWrite((v: { id: string; locked: boolean; reason?: string }) =>
    apiPost(`/financial-years/${encodeURIComponent(v.id)}/lock`, v.reason === undefined ? { locked: v.locked } : { locked: v.locked, reason: v.reason }));
}
