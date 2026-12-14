import { DEFAULT_FORMAT, type ReportFormat } from "./customize/format.js";
import { PRESETS, type PresetId } from "./periods.js";
import { SUBSCRIPTION_STATUSES, type Basis, type SubscriptionStatus } from "./types.js";

/**
 * Everything that makes a customised statement (slice 9.8b): the columns, the comparison, the % columns, the
 * filters, the period and the display format. It travels in the page address (`choicesToSearch` /
 * `searchToChoices`), so a hub preset, a saved report or a server PDF can all name the same thing.
 * Unknown or invalid values in an address are ignored, never thrown.
 */
export const COLUMNS_BY_VALUES = ["total", "month", "quarter", "year", "business", "project"] as const;
export type ColumnsBy = (typeof COLUMNS_BY_VALUES)[number];
export const COMPARE_VALUES = ["none", "previous-period", "previous-year", "ytd", "previous-ytd"] as const;
export type CompareTo = (typeof COMPARE_VALUES)[number];
export const PERCENT_VALUES = ["none", "row", "column", "income"] as const;
export type PercentMode = (typeof PERCENT_VALUES)[number];

/** The columns options as the viewer holds them (every field set). */
export interface ColumnsOptions {
  columnsBy: ColumnsBy;
  compare: CompareTo;
  percent: PercentMode;
  account: string[];
  accountType: string[];
}

export const PLAIN_COLUMNS: ColumnsOptions = { columnsBy: "total", compare: "none", percent: "none", account: [], accountType: [] };

export interface ReportChoices {
  columnsBy?: ColumnsBy;
  compare?: CompareTo;
  percent?: PercentMode;
  account?: string[];
  accountType?: string[];
  /** The period preset ("this-fy"), as in the Period list. */
  preset?: PresetId;
  fromDate?: string;
  toDate?: string;
  asAtDate?: string;
  businessId?: string;
  projectId?: string;
  /** Who/what a list report is about (sales, stock, party reports). */
  customerId?: string;
  supplierId?: string;
  itemId?: string;
  basis?: Basis;
  /** Subscription reconciliation: Open, Settled or All. */
  status?: SubscriptionStatus;
  format?: Partial<ReportFormat>;
  /**
   * The id of the saved report this page was opened from (9.8c). It is only a page-address key: it is never
   * sent to a report or export route, and a saved report's own choices never contain it.
   */
  saved?: string;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const oneOf = <T extends string>(values: readonly T[], v: string | null): T | undefined => (v !== null && (values as readonly string[]).includes(v) ? (v as T) : undefined);

const FORMAT_ENUMS: Record<string, readonly string[]> = {
  showRows: ["active", "all", "non-zero"],
  negativeStyle: ["minus", "brackets", "trailing"],
  decimals: ["two", "whole"],
  headerOrder: ["company-first", "title-first"],
  headerAlign: ["left", "center", "right"],
  footerAlign: ["left", "center", "right"],
  emptyCells: ["dash", "blank"],
  gridlines: ["none", "light", "full"],
};

/** Keeps only the format fields that exist and have the right kind of value. */
export function sanitizeFormat(raw: unknown): Partial<ReportFormat> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!(key in DEFAULT_FORMAT)) continue;
    const fallback = (DEFAULT_FORMAT as unknown as Record<string, unknown>)[key];
    if (key === "sectionTitles") {
      if (typeof value === "object" && value !== null && !Array.isArray(value)) {
        out[key] = Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([, v]) => typeof v === "string"));
      }
    } else if (typeof fallback === "boolean") {
      if (typeof value === "boolean") out[key] = value;
    } else if (typeof value === "string" && (FORMAT_ENUMS[key]?.includes(value) ?? false)) {
      out[key] = value;
    }
  }
  return out as Partial<ReportFormat>;
}

const cleanList = (values: readonly string[]): string[] => [...new Set(values.map((v) => v.trim()).filter((v) => v !== ""))];

/** Page-address keys: columnsBy, compare, percent, account (repeated), accountType (repeated), preset, fromDate, toDate, asAtDate, businessId, projectId, customerId, supplierId, itemId, basis, format (JSON). */
export function choicesToSearch(choices: ReportChoices): URLSearchParams {
  const s = new URLSearchParams();
  const put = (key: string, value: string | undefined): void => {
    if (value !== undefined && value !== "") s.set(key, value);
  };
  put("saved", choices.saved);
  put("preset", choices.preset);
  put("fromDate", choices.fromDate);
  put("toDate", choices.toDate);
  put("asAtDate", choices.asAtDate);
  put("businessId", choices.businessId);
  put("projectId", choices.projectId);
  put("customerId", choices.customerId);
  put("supplierId", choices.supplierId);
  put("itemId", choices.itemId);
  put("basis", choices.basis);
  put("status", choices.status);
  put("columnsBy", choices.columnsBy);
  put("compare", choices.compare);
  put("percent", choices.percent);
  for (const a of cleanList(choices.account ?? [])) s.append("account", a);
  for (const t of cleanList(choices.accountType ?? [])) s.append("accountType", t);
  if (choices.format !== undefined && Object.keys(choices.format).length > 0) s.set("format", JSON.stringify(choices.format));
  return s;
}

export function searchToChoices(search: URLSearchParams | string): ReportChoices {
  const s = typeof search === "string" ? new URLSearchParams(search) : search;
  const out: ReportChoices = {};
  const date = (key: string): string | undefined => {
    const v = s.get(key);
    return v !== null && ISO_DATE.test(v) ? v : undefined;
  };
  const id = (key: string): string | undefined => {
    const v = s.get(key)?.trim();
    return v === undefined || v === "" ? undefined : v;
  };
  const saved = id("saved");
  if (saved !== undefined) out.saved = saved;
  const preset = oneOf(
    PRESETS.map((p) => p.id),
    s.get("preset"),
  );
  if (preset !== undefined) out.preset = preset;
  const fromDate = date("fromDate");
  if (fromDate !== undefined) out.fromDate = fromDate;
  const toDate = date("toDate");
  if (toDate !== undefined) out.toDate = toDate;
  const asAtDate = date("asAtDate");
  if (asAtDate !== undefined) out.asAtDate = asAtDate;
  const businessId = id("businessId");
  if (businessId !== undefined) out.businessId = businessId;
  const projectId = id("projectId");
  if (projectId !== undefined) out.projectId = projectId;
  for (const key of ["customerId", "supplierId", "itemId"] as const) {
    const v = id(key);
    if (v !== undefined) out[key] = v;
  }
  const basis = oneOf<Basis>(["CASH", "ACCRUAL"], s.get("basis"));
  if (basis !== undefined) out.basis = basis;
  const status = oneOf<SubscriptionStatus>(SUBSCRIPTION_STATUSES, s.get("status"));
  if (status !== undefined) out.status = status;
  const columnsBy = oneOf(COLUMNS_BY_VALUES, s.get("columnsBy"));
  if (columnsBy !== undefined) out.columnsBy = columnsBy;
  const compare = oneOf(COMPARE_VALUES, s.get("compare"));
  if (compare !== undefined) out.compare = compare;
  const percent = oneOf(PERCENT_VALUES, s.get("percent"));
  if (percent !== undefined) out.percent = percent;
  const account = cleanList(s.getAll("account"));
  if (account.length > 0) out.account = account;
  const accountType = cleanList(s.getAll("accountType").map((t) => t.toUpperCase()));
  if (accountType.length > 0) out.accountType = accountType;
  const rawFormat = s.get("format");
  if (rawFormat !== null) {
    try {
      const format = sanitizeFormat(JSON.parse(rawFormat));
      if (Object.keys(format).length > 0) out.format = format;
    } catch {
      // not JSON: ignored
    }
  }
  return out;
}

/**
 * Choices read back from the server (a saved report's JSON): anything of the wrong kind is dropped, and the
 * `saved` key never survives (it belongs to the page address only).
 */
export function coerceChoices(raw: unknown): ReportChoices {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {};
  const r = raw as Record<string, unknown>;
  const s = new URLSearchParams();
  for (const key of ["preset", "fromDate", "toDate", "asAtDate", "businessId", "projectId", "customerId", "supplierId", "itemId", "basis", "status", "columnsBy", "compare", "percent"]) {
    const v = r[key];
    if (typeof v === "string") s.set(key, v);
  }
  for (const key of ["account", "accountType"]) {
    const v = r[key];
    if (Array.isArray(v)) for (const item of v) if (typeof item === "string") s.append(key, item);
  }
  if (typeof r["format"] === "object" && r["format"] !== null) s.set("format", JSON.stringify(r["format"]));
  return searchToChoices(s);
}
