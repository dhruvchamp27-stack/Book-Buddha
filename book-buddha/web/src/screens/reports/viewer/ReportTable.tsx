import { ChevronDown, ChevronRight } from "lucide-react";
import { useEffect, useState, type ReactElement } from "react";
import { ReportMoney } from "./customize/ReportMoney.js";
import { useRegisterSections, useReportFormat } from "./customize/ReportFormatContext.js";
import type { ExpandSignal } from "./types.js";

export interface ReportTableRow {
  /** Account code: shown as the account's NAME (from accountNames); also what a figure click reports. */
  code?: string;
  /** Used when there is no code, or the code has no name yet. */
  label?: string;
  /** Integer paise straight from the server. */
  paise: number | null;
}

export interface ReportSection {
  id: string;
  /** Header row text, e.g. "Income". */
  title: string;
  rows: ReportTableRow[];
  /** "Total for Income". Omit for a section with no total. */
  totalLabel?: string;
  /** The server's total for this section; never computed here. */
  totalPaise?: number | null;
  /** A big bottom-line row such as Net profit: no header, no rows. */
  emphasis?: "result";
}

export interface ReportTableProps {
  sections: ReportSection[];
  accountNames: ReadonlyMap<string, string> | undefined;
  /** Drop rows whose figure is 0 (display only). */
  hideZero?: boolean;
  expandSignal?: ExpandSignal;
  /** When given, each account figure is a link-styled button that calls this with the account code. */
  onFigureClick?: (accountCode: string) => void;
}

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

/** Sections with a header, account rows, "Total for ..." rows and collapsible groups. Shows server figures only. */
export function ReportTable({ sections, accountNames, hideZero = false, expandSignal, onFigureClick }: ReportTableProps): ReactElement {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const { hideRow, sectionTitle } = useReportFormat();
  useRegisterSections(sections.map((s) => ({ id: s.id, title: s.title })));

  useEffect(() => {
    if (expandSignal === undefined || expandSignal.n === 0) return;
    setClosed(expandSignal.mode === "collapse" ? new Set(sections.filter((s) => s.rows.length > 0).map((s) => s.id)) : new Set());
    // Only a new click should re-apply; the sections change on every refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expandSignal?.n]);

  const toggle = (id: string): void =>
    setClosed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <table className="w-full border-collapse text-body">
      <tbody>
        {sections.map((section) => {
          const title = sectionTitle(section.id, section.title);
          // "Total for Income" follows a renamed Income; a result row (Net profit) shows the new name itself.
          const totalLabel =
            title === section.title
              ? (section.totalLabel ?? (section.emphasis === "result" ? section.title : `Total for ${section.title}`))
              : section.emphasis === "result"
                ? title
                : section.totalLabel === undefined || section.totalLabel === `Total for ${section.title}`
                  ? `Total for ${title}`
                  : section.totalLabel;
          if (section.emphasis === "result") {
            return (
              <tr key={section.id} className="border-t-2 border-border-strong">
                <th scope="row" className="py-ds-2 pr-ds-4 text-left text-body-strong">
                  {totalLabel}
                </th>
                <td className="py-ds-2 text-right text-body-strong">
                  <ReportMoney paise={section.totalPaise} withSign />
                </td>
              </tr>
            );
          }
          const rows = section.rows.filter((r) => !(hideZero && r.paise === 0) && !hideRow(r.code, r.paise === 0));
          const collapsible = section.rows.length > 0;
          const isClosed = collapsible && closed.has(section.id);
          return (
            <SectionRows
              key={section.id}
              section={section}
              title={title}
              totalLabel={totalLabel}
              rows={rows}
              isClosed={isClosed}
              collapsible={collapsible}
              onToggle={() => toggle(section.id)}
              accountNames={accountNames}
              onFigureClick={onFigureClick}
            />
          );
        })}
      </tbody>
    </table>
  );
}

function SectionRows(props: {
  section: ReportSection;
  title: string;
  totalLabel: string;
  rows: ReportTableRow[];
  isClosed: boolean;
  collapsible: boolean;
  onToggle: () => void;
  accountNames: ReadonlyMap<string, string> | undefined;
  onFigureClick: ((code: string) => void) | undefined;
}): ReactElement {
  const { section, title, totalLabel, rows, isClosed, collapsible, onToggle, accountNames, onFigureClick } = props;
  const hasTotal = section.totalPaise !== undefined;
  return (
    <>
      <tr>
        <th scope="row" colSpan={isClosed && hasTotal ? 1 : 2} className="pt-ds-4 pb-ds-1 text-left text-body-strong">
          {collapsible ? (
            <button
              type="button"
              aria-expanded={!isClosed}
              onClick={onToggle}
              className={`inline-flex items-center gap-ds-1 rounded-sm bg-transparent p-0 text-body-strong text-text ${FOCUS}`}
            >
              {isClosed ? <ChevronRight size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
              {title}
            </button>
          ) : (
            title
          )}
        </th>
        {isClosed && hasTotal && (
          <td className="pt-ds-4 pb-ds-1 text-right text-body-strong">
            <ReportMoney paise={section.totalPaise} withSign />
          </td>
        )}
      </tr>
      {!isClosed &&
        rows.map((row, i) => {
          const name = row.code !== undefined ? (accountNames?.get(row.code) ?? row.code) : (row.label ?? "");
          return (
            <tr key={`${row.code ?? row.label ?? ""}-${i}`}>
              <td className="py-ds-1 pr-ds-4 pl-ds-6">{name}</td>
              <td className="py-ds-1 text-right">
                {onFigureClick !== undefined && row.code !== undefined ? (
                  <button
                    type="button"
                    aria-label={`See the entries behind ${name}`}
                    onClick={() => onFigureClick(row.code as string)}
                    className={`rounded-sm bg-transparent p-0 text-primary hover:underline ${FOCUS}`}
                  >
                    <ReportMoney paise={row.paise} />
                  </button>
                ) : (
                  <ReportMoney paise={row.paise} />
                )}
              </td>
            </tr>
          );
        })}
      {!isClosed && hasTotal && (
        <tr className="border-t border-border">
          <th scope="row" className="py-ds-1 pr-ds-4 text-left text-body-strong">
            {totalLabel}
          </th>
          <td className="py-ds-1 text-right text-body-strong">
            <ReportMoney paise={section.totalPaise} withSign />
          </td>
        </tr>
      )}
    </>
  );
}

export function ReportSkeleton(): ReactElement {
  return (
    <div role="status" aria-label="Loading the report" className="flex flex-col gap-ds-3">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="h-5 animate-pulse rounded-sm bg-surface-sunken" style={{ width: `${90 - i * 8}%` }} />
      ))}
    </div>
  );
}

export function ReportEmpty({ text = "Nothing in this period" }: { text?: string }): ReactElement {
  return <p className="m-0 py-ds-8 text-center text-body text-text-muted">{text}</p>;
}

export function ReportError({ message, onRetry }: { message: string; onRetry: () => void }): ReactElement {
  return (
    <div role="alert" className="flex flex-col items-center gap-ds-3 py-ds-8 text-center">
      <p className="m-0 text-body">{message}</p>
      <button type="button" onClick={onRetry} className={`rounded-md border border-border bg-surface px-ds-3 py-ds-2 text-body hover:bg-hover-tint ${FOCUS}`}>
        Retry
      </button>
    </div>
  );
}
