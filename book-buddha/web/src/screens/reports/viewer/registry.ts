import type { ReportRenderer } from "./types.js";

const renderers = new Map<string, ReportRenderer>();

/**
 * How a report slice plugs into the viewer shell: call this once, at module load, with the catalogue key
 * and a component that reads its data and draws the body (e.g. with <ReportTable>). The shell supplies
 * the control bar, header, toolbar, export and footer; it never needs editing.
 */
export function registerReportRenderer(key: string, renderer: ReportRenderer): void {
  renderers.set(key, renderer);
}

export function getReportRenderer(key: string): ReportRenderer | undefined {
  return renderers.get(key);
}

const columnsRenderers = new Map<string, ReportRenderer>();

/** The multi-column drawing of a statement (9.8b): used instead of the plain renderer when columns, compare, % or filters are on. */
export function registerColumnsRenderer(key: string, renderer: ReportRenderer): void {
  columnsRenderers.set(key, renderer);
}

export function getColumnsRenderer(key: string): ReportRenderer | undefined {
  return columnsRenderers.get(key);
}
