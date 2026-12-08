import type { ReactElement } from "react";
import { formatRupees } from "../../lib/format.js";

/**
 * An amount in rupees from integer paise. Negatives show in brackets, "(1,250.00)", with the word "Credit" when `credit` is set;
 * screen readers get the meaning as words. Alignment is the caller's job.
 */
export function MoneyText({
  paise,
  credit = false,
  withSign = false,
  className,
}: {
  paise: number | null | undefined;
  credit?: boolean;
  withSign?: boolean;
  className?: string;
}): ReactElement {
  const cls = `tabular-nums ${className ?? ""}`.trim();
  if (paise === null || paise === undefined || !Number.isSafeInteger(paise)) {
    return (
      <span className={cls}>
        <span aria-hidden="true">—</span>
        <span className="sr-only">none</span>
      </span>
    );
  }
  const negative = paise < 0;
  const digits = formatRupees(Math.abs(paise));
  const prefix = withSign ? "₹ " : "";
  if (!negative) return <span className={cls}>{prefix}{digits}</span>;
  return (
    <span className={cls}>
      <span aria-hidden="true">
        {prefix}({digits}){credit ? " Credit" : ""}
      </span>
      <span className="sr-only">{credit ? `${prefix}${digits} credit` : `minus ${prefix}${digits}`}</span>
    </span>
  );
}
