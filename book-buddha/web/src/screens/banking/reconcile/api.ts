import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPatch, apiPost } from "../../../lib/api.js";
import { parseRupees } from "../../../lib/format.js";

export type RecStatus = "IN_PROGRESS" | "FINISHED" | "UNDONE";

/** One reconciliation header (GET /reconciliations is a BARE ARRAY of these, newest first). */
export interface RecHeader {
  id: string;
  companyId: string;
  accountCode: string;
  statementEndDate: string;
  statementEndingBalancePaise: number;
  beginningBalancePaise: number;
  status: RecStatus;
  startedAt: string;
  finishedAt: string | null;
  undoneAt: string | null;
  undoReason: string | null;
}

/** One book line on offer. `inPaise` = money in (debit), `outPaise` = money out (credit). */
export interface RecLine {
  journalLineId: number;
  journalEntryId: string;
  entryDate: string;
  description: string;
  businessId: string;
  sourceType: string;
  sourceId: string;
  isReversal: boolean;
  inPaise: number;
  outPaise: number;
  ticked: boolean;
}

/** GET /:id, POST /:id/ticks, PATCH /:id, finish, undo and start all answer with this. Every figure is the server's. */
export interface RecDetail {
  header: RecHeader;
  candidates: RecLine[];
  clearedInPaise: number;
  clearedOutPaise: number;
  clearedBalancePaise: number;
  differencePaise: number;
}

export interface ChangedLine extends RecLine {
  change: "ADDED" | "CANCELLED";
}

export interface RecReport {
  header: RecHeader;
  beginningBalancePaise: number;
  clearedInPaise: number;
  clearedOutPaise: number;
  endingBalancePaise: number;
  clearedLines: RecLine[];
  unclearedLines: RecLine[];
  changedAfterFinishing: ChangedLine[];
}

/** Same key and stored shape (the bare array) as `useLastReconciled` on the account cards, so a change here refreshes them. */
export function useRecList(companyId: string | null, code: string) {
  return useQuery({
    queryKey: ["reconciliations", companyId, code],
    queryFn: () => apiGet<RecHeader[]>("/reconciliations", { companyId: companyId ?? undefined, accountCode: code }),
    select: (d): RecHeader[] => (Array.isArray(d) ? d : []),
    enabled: companyId !== null && code !== "",
  });
}

export function useRecDetail(id: string) {
  return useQuery({
    queryKey: ["reconciliation", id],
    queryFn: () => apiGet<RecDetail>(`/reconciliations/${encodeURIComponent(id)}`),
    enabled: id !== "",
  });
}

export function useRecReport(id: string) {
  return useQuery({
    queryKey: ["reconciliation-report", id],
    queryFn: () => apiGet<RecReport>(`/reconciliations/${encodeURIComponent(id)}/report`),
    enabled: id !== "",
    retry: false,
  });
}

const url = (id: string): string => `/reconciliations/${encodeURIComponent(id)}`;

export const startRec = (body: { companyId: string; accountCode: string; statementEndDate: string; statementEndingBalancePaise: number }) =>
  apiPost<RecDetail>("/reconciliations", body);
export const tickRec = (id: string, journalLineIds: number[], ticked: boolean) =>
  apiPost<RecDetail>(`${url(id)}/ticks`, { journalLineIds, ticked });
export const editRec = (id: string, body: { statementEndDate?: string; statementEndingBalancePaise?: number }) =>
  apiPatch<RecDetail>(url(id), body);
export const finishRec = (id: string) => apiPost<RecDetail>(`${url(id)}/finish`, {});
export const undoRec = (id: string, reason: string) => apiPost<RecDetail>(`${url(id)}/undo`, { reason });
export const discardRec = (id: string) => apiPost<{ discarded: boolean }>(`${url(id)}/discard`, {});

/** After finish, undo, discard or start: the account cards, the register and this account's list all refresh. */
export function useRefreshAfterRec(companyId: string | null, code: string): () => Promise<void> {
  const qc = useQueryClient();
  return async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["reconciliations", companyId, code] }),
      qc.invalidateQueries({ queryKey: ["bank-accounts", companyId] }),
      qc.invalidateQueries({ queryKey: ["bank-register"] }),
      qc.invalidateQueries({ queryKey: ["reconciliation"] }),
      qc.invalidateQueries({ queryKey: ["reconciliation-report"] }),
    ]);
  };
}

export const errorText = (e: unknown): string => (e instanceof Error && e.message !== "" ? e.message : "Something went wrong. Try again.");

/**
 * A typed statement balance -> paise. Unlike other amount boxes this one may be negative (an overdraft):
 * a leading minus, or brackets as the screen shows them, make it negative. Blank or malformed gives null.
 */
export function parseSignedRupees(text: string): number | null {
  let t = text.trim().replace(/^₹\s*/, "");
  let negative = false;
  if (/^\(.*\)$/.test(t)) {
    negative = true;
    t = t.slice(1, -1).trim();
  } else if (/^[-−]/.test(t)) {
    negative = true;
    t = t.slice(1).trim().replace(/^₹\s*/, "");
  }
  const paise = parseRupees(t);
  if (paise === null) return null;
  return negative && paise !== 0 ? -paise : paise;
}

/** "SUPPLIER_PAYMENT" -> "Supplier payment". */
export function typeWord(sourceType: string): string {
  const s = sourceType.replace(/_/g, " ").toLowerCase().trim();
  return s === "" ? "Entry" : s.charAt(0).toUpperCase() + s.slice(1);
}
