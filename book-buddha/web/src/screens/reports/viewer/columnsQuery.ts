import type { ReportDef } from "../catalogue.js";
import { PLAIN_COLUMNS, type ColumnsOptions } from "./choices.js";
import type { ReportParams } from "./types.js";

/** True when any option makes the statement something other than the plain report. Only the options the statement takes count. */
export function isColumnsView(def: Pick<ReportDef, "columnsOptions">, columns: ColumnsOptions | undefined): boolean {
  if (def.columnsOptions === undefined || columns === undefined) return false;
  if (columns.columnsBy !== "total" || columns.compare !== "none") return true;
  return def.columnsOptions === "pnl" && (columns.percent !== "none" || columns.account.length > 0 || columns.accountType.length > 0);
}

/** The export dataset for the columns view ("profit-and-loss" -> "profit-and-loss-columns"). */
export function columnsDataset(def: Pick<ReportDef, "exportDataset">): string | null {
  return def.exportDataset === null ? null : `${def.exportDataset}-columns`;
}

export interface ColumnsParts {
  /** Single-value keys (only the ones that differ from the server's own defaults for the options). */
  scalars: Record<string, string>;
  account: string[];
  accountType: string[];
}

/**
 * The query the /columns routes (and the *-columns exports) take. Both are strict: a key they do not know is
 * refused, so only the keys each statement takes are put in. Business and project columns show every one, so the
 * matching filter is left out (the server refuses the pair).
 */
export function buildColumnsParts(def: Pick<ReportDef, "columnsOptions" | "filters" | "control">, params: ReportParams): ColumnsParts {
  const c = params.columns ?? PLAIN_COLUMNS;
  const kind = def.columnsOptions;
  const scalars: Record<string, string> = {};
  if (kind === undefined) return { scalars, account: [], accountType: [] };
  if (def.filters.business && params.businessId !== null && c.columnsBy !== "business") scalars["businessId"] = params.businessId;
  // The Balance Sheet columns route takes no project; the Trial Balance and Profit and Loss do.
  if (def.filters.project && params.projectId !== null && c.columnsBy !== "project") scalars["projectId"] = params.projectId;
  if (kind === "asAt") {
    if (params.asAtDate !== "") scalars["asAtDate"] = params.asAtDate;
  } else {
    if (params.fromDate !== "") scalars["fromDate"] = params.fromDate;
    if (params.toDate !== "") scalars["toDate"] = params.toDate;
    scalars["basis"] = params.basis;
    if (c.percent !== "none") scalars["percent"] = c.percent;
  }
  if (c.columnsBy !== "total") scalars["columnsBy"] = c.columnsBy;
  if (c.compare !== "none") scalars["compare"] = c.compare;
  return {
    scalars,
    account: kind === "pnl" ? c.account : [],
    accountType: kind === "pnl" ? c.accountType : [],
  };
}

/** The GET path with its query, lists repeated (`account=A&account=B`). */
export function columnsApiPath(path: string, parts: ColumnsParts): string {
  const s = new URLSearchParams(parts.scalars);
  for (const a of parts.account) s.append("account", a);
  for (const t of parts.accountType) s.append("accountType", t);
  const qs = s.toString();
  return qs === "" ? path : `${path}?${qs}`;
}

/** The same choices as an export query: the export takes lists as one comma-joined value. */
export function columnsExportQuery(parts: ColumnsParts): Record<string, string | undefined> {
  const q: Record<string, string | undefined> = { ...parts.scalars };
  if (parts.account.length > 0) q["account"] = parts.account.join(",");
  if (parts.accountType.length > 0) q["accountType"] = parts.accountType.join(",");
  return q;
}
