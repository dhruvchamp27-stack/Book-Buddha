import { useQuery } from "@tanstack/react-query";
import { apiGet, apiPost } from "../../../lib/api.js";

/**
 * Settings > Import: the contract with /imports/* (src/api/import-routes.ts). Counts only; the browser never works out money.
 */

export type DateFormat = "YYYY-MM-DD" | "DD/MM/YYYY" | "DD-MM-YYYY";
export const DATE_FORMATS: ReadonlyArray<{ value: DateFormat; label: string }> = [
  { value: "DD/MM/YYYY", label: "Day/Month/Year, like 25/12/2026" },
  { value: "DD-MM-YYYY", label: "Day-Month-Year, like 25-12-2026" },
  { value: "YYYY-MM-DD", label: "Year-Month-Day, like 2026-12-25" },
];

export interface ImportFieldInfo {
  key: string;
  label: string;
  required: boolean;
  synonyms: string[];
}
export interface ImportKindInfo {
  kind: string;
  /** COMPANY kinds are read for the whole company; BUSINESS kinds need one business. */
  scope: "COMPANY" | "BUSINESS";
  groupBy?: string;
  fields: ImportFieldInfo[];
}

/** POST /imports/inspect */
export interface InspectResult {
  kind: string;
  format: string;
  encoding: string;
  delimiter: string | null;
  headers: string[];
  rowCount: number;
  sampleRows: Array<Record<string, string>>;
  /** { fieldKey: headerName } */
  suggestedColumnMap: Record<string, string>;
}

export interface ImportOutcome {
  rowNumbers: number[];
  reference: string;
  status: "CREATED" | "UPDATED" | "SKIPPED" | "FAILED";
  message?: string;
  backdated?: boolean;
}

/** POST /imports/preview and /imports/commit */
export interface ImportRunResult {
  mode: "PREVIEW" | "COMMIT";
  kind: string;
  totalRows: number;
  units: number;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  backdatedRows: number;
  outcomes: ImportOutcome[];
  /** Rows dated in a month already reported. */
  backdated: number;
}

/** GET /imports/last */
export interface LastImport {
  kind: string;
  committedAt: string;
  fileName: string;
  created: number;
  skipped: number;
  failed: number;
}

export interface ImportRunBody {
  kind: string;
  fileName: string;
  contentBase64: string;
  columnMap: Record<string, string>;
  companyId: string;
  businessId?: string;
  dateFormat: DateFormat;
  confirmBackdatedMonth?: true;
}

/** Plain names for the server's kinds. A kind this list does not know is shown as the server named it. */
export const KIND_NAMES: Record<string, { name: string; hint: string }> = {
  customers: { name: "Customers", hint: "Your list of customers." },
  suppliers: { name: "Suppliers", hint: "Your list of suppliers." },
  items: { name: "Items", hint: "Things you sell or stock, with prices." },
  invoices: { name: "Sales invoices", hint: "Invoices you already sent. They are posted to your books." },
  "credit-notes": { name: "Credit notes", hint: "Credits given to customers." },
  payments: { name: "Payments received", hint: "Money customers paid you." },
  "purchase-bills": { name: "Purchase bills", hint: "Bills from your suppliers." },
  expenses: { name: "Expenses", hint: "Things you paid for, like rent or travel." },
  "supplier-payments": { name: "Payments to suppliers", hint: "Money you paid your suppliers." },
  "opening-balances": { name: "Opening balances (accounts)", hint: "What each account held on the day you start." },
  "opening-customer-balances": { name: "Opening balances (customers)", hint: "What each customer owed you on the day you start." },
  "opening-supplier-balances": { name: "Opening balances (suppliers)", hint: "What you owed each supplier on the day you start." },
};

export function kindName(kind: string): string {
  return KIND_NAMES[kind]?.name ?? kind;
}

export const importKeys = {
  kinds: ["imports", "kinds"] as const,
  last: (companyId: string | null) => ["imports", "last", companyId] as const,
};

export function useImportKinds() {
  return useQuery({
    queryKey: importKeys.kinds,
    queryFn: async () => (await apiGet<{ kinds: ImportKindInfo[] }>("/imports/kinds")).kinds,
  });
}

export function useLastImports(companyId: string | null) {
  return useQuery({
    queryKey: importKeys.last(companyId),
    queryFn: async () => (await apiGet<{ imports: LastImport[] }>("/imports/last", { companyId: companyId ?? undefined })).imports,
    enabled: companyId !== null,
  });
}

export function inspectImport(body: { kind: string; fileName: string; contentBase64: string }): Promise<InspectResult> {
  return apiPost<InspectResult>("/imports/inspect", body);
}

export function runImport(mode: "preview" | "commit", body: ImportRunBody): Promise<ImportRunResult> {
  return apiPost<ImportRunResult>(`/imports/${mode}`, body);
}

/** What the server accepts: CSV and Excel, up to 20 MB (the body limit; base64 adds a third, so the file itself is about 14 MB). */
export const MAX_IMPORT_FILE_BYTES = 14 * 1024 * 1024;
export const IMPORT_ACCEPT = ".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** A plain refusal decided in the browser; null when the file looks fine. */
export function checkImportFile(file: { name: string; size: number }): string | null {
  if (!/\.(csv|xlsx)$/i.test(file.name)) return "This file type can't be imported. Use a CSV or Excel (.xlsx) file.";
  if (file.size === 0) return "This file is empty.";
  if (file.size > MAX_IMPORT_FILE_BYTES) return "This file is too big. Keep it under 14 MB.";
  return null;
}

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
