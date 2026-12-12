import { useQuery } from "@tanstack/react-query";
import { useMemo, type ReactElement } from "react";
import { ApiError, apiGet } from "../../../lib/api.js";
import { ReportEmpty, ReportError, ReportSkeleton } from "../viewer/ReportTable.js";
import type { ReportParams, ReportRenderer, ReportRendererProps } from "../viewer/types.js";
import { isEmptyModel } from "./models.js";
import { TableReport, type TableModel } from "./TableReport.js";

type Query = Record<string, string | undefined>;

const some = (v: string | null | undefined): string | undefined => (v === null || v === undefined || v === "" ? undefined : v);

/** Which control-bar values a route accepts. The server rejects any it does not know, so none are sent by default. */
export const noFilters = (): Query => ({});
export const asAtOnly = (p: ReportParams): Query => ({ asAtDate: some(p.asAtDate) });
export const projectPeriod = (p: ReportParams): Query => ({ projectId: some(p.projectId), fromDate: some(p.fromDate), toDate: some(p.toDate) });
export const businessProjectPeriod = (p: ReportParams): Query => ({ businessId: some(p.businessId), ...projectPeriod(p) });

/** One renderer per report: fetch /reports/<key>, turn the answer into a table model, draw it. */
export function makeTableRenderer(key: string, pickQuery: (p: ReportParams) => Query, toModel: (data: unknown) => TableModel): ReportRenderer {
  return function TableReportRenderer({ params }: ReportRendererProps): ReactElement {
    const query = pickQuery(params);
    const q = useQuery({
      queryKey: ["reports", key, query],
      queryFn: () => apiGet<unknown>(`/reports/${key}`, query),
    });
    const model = useMemo(() => (q.data === undefined ? undefined : toModel(q.data)), [q.data]);

    if (q.isPending) return <ReportSkeleton />;
    if (q.isError || model === undefined) {
      const message = q.error instanceof ApiError ? q.error.message : "The report could not be loaded.";
      return <ReportError message={message} onRetry={() => void q.refetch()} />;
    }
    if (isEmptyModel(model)) return <ReportEmpty />;
    return <TableReport model={model} />;
  };
}
