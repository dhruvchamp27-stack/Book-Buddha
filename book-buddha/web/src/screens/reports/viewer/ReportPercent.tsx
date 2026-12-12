import type { ReactElement } from "react";
import { emptyCellText } from "./customize/format.js";
import { useReportFormat } from "./customize/ReportFormatContext.js";

/**
 * Integer basis points (100 = 1 %) as text: 3890 -> "38.90 %". Pure text: the server did the arithmetic.
 * null/undefined (the server had no base to divide by) is left to the caller.
 */
export function formatBasisPoints(bp: number): string {
  const size = Math.abs(bp);
  const whole = Math.trunc(size / 100);
  const frac = String(size % 100).padStart(2, "0");
  return `${bp < 0 ? "-" : ""}${whole.toLocaleString("en-IN")}.${frac} %`;
}

/** One % cell in a statement: the figure, or the empty-cell mark when the server sent none. */
export function ReportPercent({ bp, className }: { bp: number | null | undefined; className?: string }): ReactElement {
  const { format } = useReportFormat();
  const cls = `tabular-nums ${className ?? ""}`.trim();
  if (bp === null || bp === undefined || !Number.isSafeInteger(bp)) {
    return (
      <span className={cls}>
        <span aria-hidden="true">{emptyCellText(format)}</span>
        <span className="sr-only">none</span>
      </span>
    );
  }
  return <span className={cls}>{formatBasisPoints(bp)}</span>;
}
