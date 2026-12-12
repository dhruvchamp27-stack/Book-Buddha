import type { ReactElement } from "react";
import { emptyCellText, formatReportMoney } from "./format.js";
import { useReportFormat } from "./ReportFormatContext.js";

/**
 * One money cell in a report: the same words as MoneyText, but shaped by the viewer's Customize choices.
 * Screen readers get the meaning as words whatever the visual style is.
 */
export function ReportMoney({
  paise,
  credit = false,
  withSign = false,
  zeroAsEmpty = false,
  className,
}: {
  paise: number | null | undefined;
  credit?: boolean;
  withSign?: boolean;
  /** Treat 0 as "nothing here" (shown as the empty-cell dash or blank). */
  zeroAsEmpty?: boolean;
  className?: string;
}): ReactElement {
  const { format } = useReportFormat();
  const cls = `tabular-nums ${className ?? ""}`.trim();
  if (paise === null || paise === undefined || !Number.isSafeInteger(paise) || (zeroAsEmpty && paise === 0)) {
    return (
      <span className={cls}>
        <span aria-hidden="true">{emptyCellText(format)}</span>
        <span className="sr-only">none</span>
      </span>
    );
  }
  const text = formatReportMoney(paise, format, { withSign });
  const plain = formatReportMoney(Math.abs(paise), { ...format, negativeStyle: "minus" }, { withSign });
  const negative = paise < 0 && text !== plain;
  const red = negative && format.negativeRed ? " text-danger" : "";
  if (!negative) return <span className={`${cls}${red}`}>{text}</span>;
  return (
    <span className={`${cls}${red}`}>
      <span aria-hidden="true">
        {text}
        {credit ? " Credit" : ""}
      </span>
      <span className="sr-only">{credit ? `${plain} credit` : `minus ${plain}`}</span>
    </span>
  );
}
