import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPatch, apiPost } from "../../lib/api.js";

/**
 * Phase 8 Projects — the contract between the screens and the server (written first, S48).
 * Every money figure is the server's, in integer paise; the browser never adds, subtracts or divides money.
 */

/** QBO's four values (P8-Q2). Completed and Canceled leave the pickers on new documents; both can be reopened. */
export type ProjectStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "CANCELED";
export const PROJECT_STATUSES: readonly ProjectStatus[] = ["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "CANCELED"];
export const STATUS_WORDS: Record<ProjectStatus, string> = {
  NOT_STARTED: "Not started",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  CANCELED: "Canceled",
};

/** GET /projects (list) and GET /projects/:id (one). */
export interface ProjectRecord {
  id: string;
  companyId: string;
  customerId: string;
  name: string;
  startsAt: string | null;
  endsAt: string | null;
  status: ProjectStatus;
  notes: string | null;
  /** Kept for older screens: true while NOT_STARTED or IN_PROGRESS (the project can take new documents). */
  active: boolean;
}

/** POST /projects. Status defaults to IN_PROGRESS on the server. */
export interface NewProjectBody {
  companyId: string;
  customerId: string;
  name: string;
  startsAt?: string;
  endsAt?: string;
  status?: ProjectStatus;
  notes?: string;
}

/** PATCH /projects/:id. `null` clears a date or the notes. */
export interface ProjectPatchBody {
  name?: string;
  customerId?: string;
  startsAt?: string | null;
  endsAt?: string | null;
  status?: ProjectStatus;
  notes?: string | null;
}

export type Basis = "ACCRUAL" | "CASH";

/** One row of GET /projects/summary: the project's P&L in one line, worked out by the server's P&L code. */
export interface ProjectSummaryRow {
  projectId: string;
  incomePaise: number;
  costsPaise: number;
  profitPaise: number;
  /** profit ÷ income in basis points (2792 = 27.92 %), rounded by the server; null when income is 0. */
  marginBasisPoints: number | null;
}

/** GET /reports/profit-and-loss?projectId=&basis= — the ordinary P&L with the project filter. */
export interface ReportAccountRow {
  account: string;
  debitPaise: number;
  creditPaise: number;
  balancePaise: number;
}
export interface ProfitAndLossReport {
  income: ReportAccountRow[];
  expenses: ReportAccountRow[];
  totalIncomePaise: number;
  totalExpensesPaise: number;
  netProfitPaise: number;
  basis: Basis;
  grossSalesPaise: number;
  gstOnSalesPaise: number;
}

export const projectKeys = {
  all: ["projects"] as const,
  list: (companyId: string | null) => ["projects", companyId] as const,
  one: (id: string) => ["projects", "one", id] as const,
  summary: (companyId: string | null, basis: Basis) => ["projects", "summary", companyId, basis] as const,
  pnl: (id: string, basis: Basis) => ["projects", "pnl", id, basis] as const,
};

export function useProjectList(companyId: string | null) {
  return useQuery({
    queryKey: projectKeys.list(companyId),
    queryFn: () => apiGet<ProjectRecord[]>("/projects", { companyId: companyId ?? undefined }),
    enabled: companyId !== null,
  });
}

export function useProject(id: string) {
  return useQuery({
    queryKey: projectKeys.one(id),
    queryFn: () => apiGet<ProjectRecord>(`/projects/${encodeURIComponent(id)}`),
  });
}

/** GET /projects/summary?companyId=&basis=[&projectId=] — one call for the whole list (or one project). */
export function useProjectSummary(companyId: string | null, basis: Basis = "ACCRUAL") {
  return useQuery({
    queryKey: projectKeys.summary(companyId, basis),
    queryFn: () => apiGet<ProjectSummaryRow[]>("/projects/summary", { companyId: companyId ?? undefined, basis }),
    enabled: companyId !== null,
  });
}

export function useProjectProfitAndLoss(projectId: string, basis: Basis) {
  return useQuery({
    queryKey: projectKeys.pnl(projectId, basis),
    queryFn: () => apiGet<ProfitAndLossReport>("/reports/profit-and-loss", { projectId, basis }),
  });
}

export function useCreateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: NewProjectBody) => apiPost<{ id: string }>("/projects", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: projectKeys.all }),
  });
}

export function useUpdateProject(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: ProjectPatchBody) => apiPatch<{ ok: true }>(`/projects/${encodeURIComponent(id)}`, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: projectKeys.all }),
  });
}

/** Margin in words, from the server's basis points ("27.9 %"); a dash when there is no income. Display only. */
export function marginWords(bp: number | null): string {
  if (bp === null) return "—";
  return `${(bp / 100).toFixed(1)} %`;
}
