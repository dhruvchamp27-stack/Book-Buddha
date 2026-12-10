import type { ReactElement } from "react";
import { MoneyText } from "@/components/ui/money-text";
import { formatDateShort } from "../../../lib/date-entry.js";
import { formatRupees } from "../../../lib/format.js";
import { typeWord, type RecLine } from "./api.js";

/**
 * Column widths (px), table-fixed. Content area = window - 240 sidebar - 2 x 32 padding = 719 at 1024, 959 at 1280.
 *   Workspace: Date 72 + Money out 108 + Money in 108 + Tick 56 = 344 fixed. Description takes the rest (no width on its <col>):
 *     1024: 719 - 344 = 375   1280: 959 - 344 = 615.
 *   Report (no tick column, but a 120 "What happened" column on the changed-after-finishing table only):
 *     Date 72 + Money out 108 + Money in 108 = 288. Description: 1024: 719 - 288 = 431; 1280: 959 - 288 = 671.
 *     With the 120 column: 1024: 311; 1280: 551.
 * The table is never wider than its box, so there is no sideways scroll.
 */
export const W = { date: 72, money: 108, tick: 56, change: 120 } as const;

export const ROW = "h-9";
export const TH = "px-ds-3 py-ds-2 text-left text-small font-semibold text-text-muted";

export const rupeesLabel = (paise: number): string => `₹${formatRupees(paise)}`;

/** The one amount of a line, as words for screen readers: "₹10,000.00". */
export const lineAmount = (l: RecLine): number => (l.outPaise > 0 ? l.outPaise : l.inPaise);

/** Date, type and words of a line on one row; a cancelled-by-reversal line is shown muted. */
export function LineCells({ line }: { line: RecLine }): ReactElement {
  const muted = line.isReversal ? "text-text-muted" : "";
  const type = line.isReversal ? `${typeWord(line.sourceType)} (reversal)` : typeWord(line.sourceType);
  return (
    <>
      <td className={`px-ds-3 text-small tabular-nums whitespace-nowrap ${muted}`}>{formatDateShort(line.entryDate)}</td>
      <td className={`truncate px-ds-3 text-body ${muted}`} title={`${type}: ${line.description}`}>
        <span className="text-text-muted">{type}</span>
        <span aria-hidden="true"> · </span>
        <span className="sr-only">: </span>
        {line.description}
      </td>
      <td className={`px-ds-3 text-right text-body ${muted}`}>{line.outPaise > 0 ? <MoneyText paise={line.outPaise} /> : null}</td>
      <td className={`px-ds-3 text-right text-body ${muted}`}>{line.inPaise > 0 ? <MoneyText paise={line.inPaise} /> : null}</td>
    </>
  );
}

/** A read-only list of lines (the report). `extra` adds a last column (what changed after finishing). */
export function LinesTable(props: {
  caption: string;
  lines: readonly RecLine[];
  empty: string;
  extra?: { header: string; cell: (l: RecLine) => string };
}): ReactElement {
  if (props.lines.length === 0) return <p className="px-ds-4 py-ds-4 text-body text-text-muted">{props.empty}</p>;
  return (
    <table className="w-full table-fixed border-collapse">
      <caption className="sr-only">{props.caption}</caption>
      <colgroup>
        <col style={{ width: W.date }} />
        <col />
        <col style={{ width: W.money }} />
        <col style={{ width: W.money }} />
        {props.extra !== undefined && <col style={{ width: W.change }} />}
      </colgroup>
      <thead className="bg-surface-sunken">
        <tr>
          <th scope="col" className={TH}>Date</th>
          <th scope="col" className={TH}>What it was</th>
          <th scope="col" className={`${TH} text-right`}>Money out</th>
          <th scope="col" className={`${TH} text-right`}>Money in</th>
          {props.extra !== undefined && <th scope="col" className={TH}>{props.extra.header}</th>}
        </tr>
      </thead>
      <tbody>
        {props.lines.map((l) => (
          <tr key={l.journalLineId} className={`${ROW} border-t border-border`}>
            <LineCells line={l} />
            {props.extra !== undefined && <td className="truncate px-ds-3 text-small text-text-muted">{props.extra.cell(l)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
