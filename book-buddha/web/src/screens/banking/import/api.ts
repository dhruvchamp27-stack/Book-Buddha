import { useMutation, useQuery } from "@tanstack/react-query";
import { apiGet, apiPost } from "../../../lib/api.js";

/** The statement fields the server reads (STATEMENT_FIELDS in src/banking/statement-import.ts). */
export type StatementField = "date" | "description" | "amount" | "direction" | "withdrawal" | "deposit" | "reference" | "balance";
/** { field: the file's own heading for that column }. */
export type ColumnMap = Partial<Record<StatementField, string>>;
export type DateFormat = "YYYY-MM-DD" | "DD/MM/YYYY" | "DD-MM-YYYY";

/** The file as it travels: its name and its bytes as base64 text in the JSON body (the server takes no multipart). */
export interface StatementFile {
  fileName: string;
  contentBase64: string;
}

/** POST /bank-statements/inspect */
export interface Inspection {
  format: "CSV" | "JSON" | "XLSX";
  encoding: string;
  delimiter: string | null;
  headers: string[];
  rowCount: number;
  sampleRows: Array<{ rowNumber: number; cells: string[] }>;
  suggestedMap: ColumnMap;
}

export interface StatementOutcome {
  rowNumber: number;
  status: "ADDED" | "DUPLICATE" | "FAILED";
  message?: string;
  txnDate?: string;
  /** Statement sign: money in is positive, money out is negative. */
  amountPaise?: number;
  description?: string;
}

/** POST /bank-statements/preview and /commit: the same reply; the preview is rolled back. */
export interface StatementRun {
  mode: "PREVIEW" | "COMMIT";
  rowsInFile: number;
  added: number;
  duplicates: number;
  failed: number;
  outcomes: StatementOutcome[];
  totalInPaise: number;
  totalOutPaise: number;
  order: "OLDEST_FIRST" | "NEWEST_FIRST" | "UNKNOWN";
  balanceBreaks: number[];
  importId: string | null;
}

/** GET /bank-statements/imports -> { imports: [...] } */
export interface PastImport {
  id: string;
  fileName: string;
  rowsInFile: number;
  linesAdded: number;
  linesSkipped: number;
  importedAt: string;
}

export interface RunBody extends StatementFile {
  companyId: string;
  accountCode: string;
  businessId?: string;
  columnMap: Record<string, string>;
  dateFormat: DateFormat;
}

/** The biggest file we send: the server's body limit is 20 MB and base64 adds a third. */
export const MAX_FILE_BYTES = 14 * 1024 * 1024;

export function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("This file could not be read."));
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      resolve(text.slice(text.indexOf(",") + 1));
    };
    reader.readAsDataURL(file);
  });
}

export const importsKey = (companyId: string | null, accountCode: string) => ["bank-statement-imports", companyId, accountCode] as const;

export function useInspect() {
  return useMutation({ mutationFn: (file: StatementFile) => apiPost<Inspection>("/bank-statements/inspect", file) });
}

/** Nothing is saved by a preview. */
export function usePreview() {
  return useMutation({ mutationFn: (body: RunBody) => apiPost<StatementRun>("/bank-statements/preview", body) });
}

/** The only call that saves. */
export function useCommit() {
  return useMutation({ mutationFn: (body: RunBody) => apiPost<StatementRun>("/bank-statements/commit", body) });
}

export function usePastImports(companyId: string | null, accountCode: string) {
  return useQuery({
    queryKey: importsKey(companyId, accountCode),
    queryFn: () => apiGet<{ imports: PastImport[] }>("/bank-statements/imports", { companyId: companyId ?? undefined, accountCode }),
    select: (d) => (Array.isArray(d?.imports) ? d.imports : []),
    enabled: companyId !== null,
  });
}
