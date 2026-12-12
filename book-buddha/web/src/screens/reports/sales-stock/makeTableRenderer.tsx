import { useQuery } from "@tanstack/react-query";
import { useMemo, type ReactElement } from "react";
import { ApiError, apiGet } from "../../../lib/api.js";
import { ReportEmpty, ReportError, ReportSkeleton } from "../viewer/ReportTable.js";
import type { ReportParams, ReportRenderer, ReportRendererProps } from "../viewer/types.js";
import { isEmptyModel } from "./models.js";
import { TableReport, type Cell, type TableModel } from "./TableReport.js";

type Query = Record<string, string | undefined>;

const some = (v: string | null | undefined): string | undefined => (v === null || v === undefined || v === "" ? undefined : v);

/** Which control-bar values a route accepts. The server rejects any it does not know, so none are sent by default. */
export const noFilters = (): Query => ({});
export const asAtOnly = (p: ReportParams): Query => ({ asAtDate: some(p.asAtDate) });
export const projectPeriod = (p: ReportParams): Query => ({ projectId: some(p.projectId), fromDate: some(p.fromDate), toDate: some(p.toDate) });
export const businessProjectPeriod = (p: ReportParams): Query => ({ businessId: some(p.businessId), ...projectPeriod(p) });
/** Sales reports: + customer (salesReportQuery). */
export const salesPeriod = (p: ReportParams): Query => ({ ...businessProjectPeriod(p), customerId: some(p.customerId) });
/** Credit notes, returns and sales by item: + customer and item (creditNoteReportQuery). */
export const salesItemPeriod = (p: ReportParams): Query => ({ ...salesPeriod(p), itemId: some(p.itemId) });
/** Stock movements: item, project, customer, period; no business (stockMovementQuery). */
export const stockMovementPeriod = (p: ReportParams): Query => ({ itemId: some(p.itemId), ...projectPeriod(p), customerId: some(p.customerId) });
/** Item profitability: business, project, item, period (itemProfitabilityQuery). */
export const itemProfitPeriod = (p: ReportParams): Query => ({ ...businessProjectPeriod(p), itemId: some(p.itemId) });

/**
 * Turns the server's /reports/<key>/totals answer into the cells of the totals row (null = nothing usable came back).
 * The browser adds nothing up: these are the server's own sums.
 */
export type TotalsCells = (totals: Record<string, unknown>) => Cell[];

/** One renderer per report: fetch /reports/<key>, turn the answer into a table model, draw it. With `totalsCells`, also fetch /reports/<key>/totals (same query) for the totals row. */
export function makeTableRenderer(key: string, pickQuery: (p: ReportParams) => Query, toModel: (data: unknown) => TableModel, totalsCells?: TotalsCells): ReportRenderer {
  return function TableReportRenderer({ def, params }: ReportRendererProps): ReactElement {
    const query = pickQuery(params);
    const q = useQuery({
      queryKey: ["reports", key, query],
      queryFn: () => apiGet<unknown>(`/reports/${key}`, query),
    });
    // Keyed under "reports" so the toolbar Refresh refetches it with the rows.
    const totalsQ = useQuery({
      queryKey: ["reports", key, "totals", query],
      queryFn: () => apiGet<Record<string, unknown>>(`/reports/${key}/totals`, query),
      enabled: totalsCells !== undefined,
    });
    const totalsData = totalsQ.data;
    const model = useMemo(() => {
      if (q.data === undefined) return undefined;
      const base = toModel(q.data);
      const first = base.sections[0];
      if (totalsCells === undefined || totalsData === undefined || typeof totalsData !== "object" || totalsData === null || first === undefined || first.totals !== undefined) return base;
      return { ...base, sections: [{ ...first, totals: totalsCells(totalsData) }, ...base.sections.slice(1)] };
    }, [q.data, totalsData]);

    if (q.isPending) return <ReportSkeleton />;
    if (q.isError || model === undefined) {
      const message = q.error instanceof ApiError ? q.error.message : "The report could not be loaded.";
      return <ReportError message={message} onRetry={() => void q.refetch()} />;
    }
    // A "now" report (current stock) has no period, so it must not say "Nothing in this period".
    if (isEmptyModel(model)) return <ReportEmpty {...(def.control === "now" ? { text: key === "low-stock" ? "No items are running low." : "No stock to show." } : {})} />;
    return <TableReport model={model} />;
  };
}
