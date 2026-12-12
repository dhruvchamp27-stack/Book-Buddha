import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiGet } from "../../lib/api.js";

/** GET /dashboard (slice 11.0). Every section is built on its own: one can fail while the others are fine. */
export type Section<T> = ({ ok: true } & T) | { ok: false; error: string };

export type ProfitPeriod = "this-month" | "last-month" | "this-fy";

export interface DashboardReceivables { owedPaise: number; overduePaise: number; overdueCount: number; oldestDaysLate: number | null }
export interface DashboardPayables { owePaise: number; overduePaise: number; overdueCount: number; dueSoonPaise: number; dueSoonCount: number }
export interface DashboardCash { totalPaise: number; accounts: Array<{ code: string; name: string; balancePaise: number }> }
export interface DashboardProfit { period: ProfitPeriod; fromDate: string; toDate: string; incomePaise: number; expensesPaise: number; netPaise: number }
export interface DashboardAttention {
  overdueInvoices: { count: number; oldestDaysLate: number | null };
  billsDue: { overdueCount: number; dueSoonCount: number };
  bankToReview: Array<{ accountCode: string; name: string; count: number }>;
  draftInvoices: { count: number };
  recurringDueSoon: { count: number };
  lowStock: { count: number };
}
export interface Dashboard {
  today: string;
  isFresh: boolean;
  receivables: Section<DashboardReceivables>;
  payables: Section<DashboardPayables>;
  cash: Section<DashboardCash>;
  profit: Section<DashboardProfit>;
  attention: Section<DashboardAttention>;
}

/** One request for the whole page. Changing the period keeps the old figures on screen until the new ones arrive. */
export function useDashboard(businessId: string | null, profitPeriod: ProfitPeriod) {
  return useQuery({
    queryKey: ["dashboard", businessId, profitPeriod],
    queryFn: () => apiGet<Dashboard>("/dashboard", { businessId: businessId ?? undefined, profitPeriod }),
    placeholderData: keepPreviousData,
  });
}
