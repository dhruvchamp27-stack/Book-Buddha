import { useQuery } from "@tanstack/react-query";
import { ApiError, apiDelete, apiGet, apiPatch, apiPost } from "../../../lib/api.js";
import { choicesToSearch, coerceChoices, type ReportChoices } from "./choices.js";

/** A customised report kept on the server (slice 9.8c): a name, the base report it customises, and the choices. */
export interface SavedReport {
  id: string;
  name: string;
  /** The BASE report key ("profit-and-loss"), even when it was saved from a preset. */
  reportKey: string;
  choices: ReportChoices;
  createdAt: string;
  updatedAt: string;
}

interface SavedReportRaw extends Omit<SavedReport, "choices"> {
  choices: unknown;
}

export const savedReportsKey = (companyId: string | null): readonly unknown[] => ["saved-reports", companyId];

export function useSavedReports(companyId: string | null) {
  return useQuery({
    queryKey: savedReportsKey(companyId),
    queryFn: async (): Promise<SavedReport[]> => {
      const data = await apiGet<{ reports: SavedReportRaw[] }>("/saved-reports", { companyId: companyId ?? undefined });
      return data.reports.map((r) => ({ ...r, choices: coerceChoices(r.choices) }));
    },
    enabled: companyId !== null,
  });
}

export function createSavedReport(input: { companyId: string; name: string; reportKey: string; choices: ReportChoices }): Promise<SavedReportRaw> {
  return apiPost<SavedReportRaw>("/saved-reports", input);
}

export function updateSavedReport(id: string, patch: { name?: string; choices?: ReportChoices }): Promise<SavedReportRaw> {
  return apiPatch<SavedReportRaw>(`/saved-reports/${encodeURIComponent(id)}`, patch);
}

export function deleteSavedReport(id: string): Promise<void> {
  return apiDelete<void>(`/saved-reports/${encodeURIComponent(id)}`);
}

/** Where a saved report opens: its base report, with the saved id and every choice in the page address. */
export function savedReportPath(r: Pick<SavedReport, "id" | "reportKey" | "choices">): string {
  return `/reports/${r.reportKey}?${choicesToSearch({ ...r.choices, saved: r.id }).toString()}`;
}

/** What to tell the person when a save fails: the server's own words for a duplicate name, plain words otherwise. Never raw. */
export function saveErrorText(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 409) return e.message;
    if (e.status === 400) return "That name was not accepted. Use 1 to 80 characters.";
    if (e.status === 404) return "That saved report no longer exists.";
  }
  return "The report could not be saved. Try again.";
}
